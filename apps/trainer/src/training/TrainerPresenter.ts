import { PuzzleRun, type ChessPosition, type ChessPositionFactory, type Puzzle, type RatingChange, type Training, type UciMove } from '@chess-trainer/core';
import type { BoardView } from '../board/BoardView';
import { boardStateOf } from '../board/boardState';
import { PositionHistory, type HistoryStep } from '../board/PositionHistory';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import { STARTING_LEVELS } from './startingLevels';
import type { TrainerView } from './TrainerPorts';

export interface TrainerDependencies {
  readonly training: Training;
  readonly positions: ChessPositionFactory;
  readonly view: TrainerView;
  readonly board: BoardView;
  /** Espera inyectable: en las pruebas no hace falta esperar las animaciones. */
  readonly pause: (milliseconds: number) => Promise<void>;
}

/** Pausas (en milisegundos) para que se vean las jugadas que hace la app. */
export const TIMINGS = { setup: 700, reply: 450, wrongMove: 650, solutionStep: 800 } as const;

/** El puzzle en pantalla y las posiciones por las que pasó, para recorrerlas con las flechas. */
interface ActivePuzzle {
  readonly run: PuzzleRun;
  readonly history: PositionHistory;
}

/**
 * Presenter de la pantalla de puzzles: coordina el entrenamiento (rating, selección, historial),
 * la resolución de cada puzzle y lo que muestran la vista y el tablero. Como en Lichess, una jugada
 * equivocada no termina el puzzle: el tablero vuelve a la posición y se sigue buscando. Solo el
 * primer error cuenta para el rating. Las flechas recorren las jugadas; se juega en la última.
 */
export class TrainerPresenter {
  private active: ActivePuzzle | undefined;
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: TrainerDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showStatus({ kind: 'error', message });
    });
  }

  async start(): Promise<void> {
    const { view, board } = this.dependencies;
    view.onLevelChosen((rating) => void this.runner.run(() => this.begin(rating)));
    view.onNext(() => void this.runner.run(() => this.presentNextPuzzle()));
    view.onShowSolution(() => void this.runner.run(() => this.showSolution()));
    view.onNavigate((step) => void this.runner.run(() => this.navigate(step)));
    board.onMove((move) => void this.runner.run(() => this.handleMove(move)));
    await this.runner.run(() => this.resume());
  }

  private async resume(): Promise<void> {
    const { training, view } = this.dependencies;
    const summary = await training.summary();
    if (summary === undefined) {
      view.showOnboarding(STARTING_LEVELS);
      return;
    }
    view.showSummary(summary);
    await this.presentNextPuzzle();
  }

  private async begin(startingRating: number): Promise<void> {
    await this.dependencies.training.start(startingRating);
    await this.resume();
  }

  private async presentNextPuzzle(): Promise<void> {
    const { training, view } = this.dependencies;
    view.showStatus({ kind: 'loading' });
    const puzzle = await training.nextPuzzle();
    if (puzzle === undefined) {
      this.active = undefined;
      view.showNavigation(undefined);
      view.showStatus({ kind: 'exhausted' });
      return;
    }
    await this.present(puzzle);
  }

  private async present(puzzle: Puzzle): Promise<void> {
    const { positions, view, pause } = this.dependencies;
    const run = PuzzleRun.start(puzzle, positions);
    const active = { run, history: new PositionHistory(run.initialPosition) };
    this.active = active;
    this.showBoard(active, false);
    await pause(TIMINGS.setup);
    active.history.push(run.setupMove, run.position);
    this.showBoard(active);
    view.showStatus({ kind: 'your-turn', color: run.solverColor });
  }

  private async handleMove(move: UciMove): Promise<void> {
    const active = this.active;
    if (active?.run.status !== 'playing' || !active.history.atEnd) return;
    const before = active.run.position;
    const verdict = active.run.play(move);
    switch (verdict.kind) {
      case 'correct':
        return this.answer(active, move, before.play(move), verdict.reply);
      case 'solved':
        return this.solve(active, move);
      case 'wrong':
        return this.reject(active, move, before, verdict.firstMistake);
    }
  }

  private async answer({ run, history }: ActivePuzzle, move: UciMove, afterMove: ChessPosition, reply: UciMove): Promise<void> {
    history.push(move, afterMove);
    this.showBoard({ run, history }, false);
    this.dependencies.view.showStatus({ kind: 'correct' });
    await this.dependencies.pause(TIMINGS.reply);
    history.push(reply, run.position);
    this.showBoard({ run, history });
  }

  private async solve(active: ActivePuzzle, move: UciMove): Promise<void> {
    active.history.push(move, active.run.position);
    this.showBoard(active);
    const change = active.run.failed ? undefined : await this.record(active.run.puzzle, true);
    this.dependencies.view.showStatus({ kind: 'solved', change, puzzle: active.run.puzzle });
  }

  /** Muestra un momento la jugada equivocada y vuelve a la posición, lista para probar otra. */
  private async reject(active: ActivePuzzle, move: UciMove, before: ChessPosition, firstMistake: boolean): Promise<void> {
    const { board, view, pause } = this.dependencies;
    board.render(boardStateOf(before.play(move), active.run.solverColor, { lastMove: move, interactive: false }));
    const change = firstMistake ? await this.record(active.run.puzzle, false) : undefined;
    view.showStatus({ kind: 'wrong', change });
    await pause(TIMINGS.wrongMove);
    this.showBoard(active);
  }

  /** Pedir la solución sin haber fallado cuenta como fallo, igual que en Lichess. */
  private async showSolution(): Promise<void> {
    const active = this.active;
    if (active?.run.status !== 'playing') return;
    const { run, history } = active;
    const change = run.failed ? undefined : await this.record(run.puzzle, false);
    let position = run.position;
    const moves = run.revealSolution();
    this.dependencies.view.showStatus({ kind: 'solution', change, puzzle: run.puzzle });
    history.go('last');
    this.showBoard(active);
    for (const move of moves) {
      await this.dependencies.pause(TIMINGS.solutionStep);
      position = position.play(move);
      history.push(move, position);
      this.showBoard(active);
    }
  }

  private navigate(step: HistoryStep): Promise<void> {
    const active = this.active;
    if (active?.history.go(step) === true) this.showBoard(active);
    return Promise.resolve();
  }

  private async record(puzzle: Puzzle, solved: boolean): Promise<RatingChange> {
    const { training, view } = this.dependencies;
    const change = await training.record(puzzle, solved);
    const summary = await training.summary();
    if (summary !== undefined) view.showSummary(summary);
    return change;
  }

  /** Dibuja la posición que se está viendo; solo se puede jugar en la última y mientras el puzzle sigue. */
  private showBoard({ run, history }: ActivePuzzle, playable = true): void {
    const { position, lastMove } = history.current;
    const interactive = playable && run.status === 'playing' && history.atEnd;
    this.dependencies.board.render(boardStateOf(position, run.solverColor, { lastMove, interactive }));
    this.dependencies.view.showNavigation(history.navigation);
  }
}
