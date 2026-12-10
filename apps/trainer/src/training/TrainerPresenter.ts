import { PuzzleRun, type ChessPosition, type ChessPositionFactory, type Puzzle, type Training, type UciMove } from '@chess-trainer/core';
import type { BoardView } from '../board/BoardView';
import { boardStateOf } from '../board/boardState';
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

/**
 * Presenter de la pantalla de puzzles: coordina el entrenamiento (rating, selección, historial),
 * la resolución de cada puzzle y lo que muestran la vista y el tablero. Como en Chess.com, un
 * puzzle fallado se puede reintentar al momento: solo el primer intento cuenta para el rating.
 */
export class TrainerPresenter {
  private run: PuzzleRun | undefined;
  /** Los reintentos no se guardan: el puzzle fallado vuelve a salir más adelante para repasarlo. */
  private retrying = false;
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
    view.onRetry(() => void this.runner.run(() => this.retry()));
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
    this.retrying = false;
    if (puzzle === undefined) {
      this.run = undefined;
      view.showStatus({ kind: 'exhausted' });
      return;
    }
    await this.present(puzzle);
  }

  /** Vuelve a plantear el puzzle fallado desde el principio. */
  private async retry(): Promise<void> {
    if (this.run?.status !== 'failed') return;
    this.retrying = true;
    await this.present(this.run.puzzle);
  }

  private async present(puzzle: Puzzle): Promise<void> {
    const { positions, view, board, pause } = this.dependencies;
    const run = PuzzleRun.start(puzzle, positions);
    this.run = run;
    board.render(boardStateOf(run.initialPosition, run.solverColor, { interactive: false }));
    await pause(TIMINGS.setup);
    this.showPlayable(run, run.setupMove);
    view.showStatus({ kind: 'your-turn', color: run.solverColor, retry: this.retrying });
  }

  private async handleMove(move: UciMove): Promise<void> {
    const run = this.run;
    if (run?.status !== 'playing') return;
    const before = run.position;
    const verdict = run.play(move);
    this.dependencies.board.render(boardStateOf(before.play(move), run.solverColor, { lastMove: move, interactive: false }));
    switch (verdict.kind) {
      case 'correct':
        return this.answer(run, verdict.reply);
      case 'solved':
        return this.finish(run, true);
      case 'failed':
        return this.fail(run, before);
    }
  }

  private async answer(run: PuzzleRun, reply: UciMove): Promise<void> {
    this.dependencies.view.showStatus({ kind: 'correct' });
    await this.dependencies.pause(TIMINGS.reply);
    this.showPlayable(run, reply);
  }

  /** Muestra un momento la jugada equivocada y vuelve a la posición donde había que encontrar la buena. */
  private async fail(run: PuzzleRun, before: ChessPosition): Promise<void> {
    await this.dependencies.pause(TIMINGS.wrongMove);
    this.dependencies.board.render(boardStateOf(before, run.solverColor, { interactive: false }));
    await this.finish(run, false);
  }

  private async finish(run: PuzzleRun, solved: boolean): Promise<void> {
    const { training, view } = this.dependencies;
    if (this.retrying) {
      view.showStatus({ kind: 'retry-finished', solved, puzzle: run.puzzle });
      return;
    }
    const change = await training.record(run.puzzle, solved);
    const summary = await training.summary();
    if (summary !== undefined) view.showSummary(summary);
    view.showStatus({ kind: 'finished', solved, change, puzzle: run.puzzle });
  }

  /** Pedir la solución sin haber fallado cuenta como fallo, igual que en Lichess. */
  private async showSolution(): Promise<void> {
    const run = this.run;
    if (run === undefined || run.status === 'solved') return;
    const gaveUp = run.status === 'playing';
    const moves = run.revealSolution();
    if (gaveUp) await this.finish(run, false);
    let position = run.position;
    for (const move of moves) {
      await this.dependencies.pause(TIMINGS.solutionStep);
      position = position.play(move);
      this.dependencies.board.render(boardStateOf(position, run.solverColor, { lastMove: move, interactive: false }));
    }
    this.dependencies.view.showStatus({ kind: 'solution', puzzle: run.puzzle });
  }

  private showPlayable(run: PuzzleRun, lastMove: UciMove): void {
    this.dependencies.board.render(boardStateOf(run.position, run.solverColor, { lastMove, interactive: true }));
  }
}
