import type {
  ChessPosition,
  Color,
  DrillOutcome,
  DrillStep,
  LineDrill,
  NextLineOptions,
  OpeningsTrainer,
  UciMove,
} from '@chess-trainer/core';
import type { BoardView } from '../board/BoardView';
import { boardStateOf, type BoardStateOptions } from '../board/boardState';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import { moveListOf } from './moveList';
import type { LineDrillView } from './OpeningsPorts';

export interface LineDrillDependencies {
  readonly trainer: OpeningsTrainer;
  readonly view: LineDrillView;
  readonly board: BoardView;
  /** Espera inyectable: en las pruebas no hace falta esperar las animaciones. */
  readonly pause: (milliseconds: number) => Promise<void>;
  /** Se llama al volver a la lista de repertorios. */
  readonly onClose: () => void;
}

/** Pausas (en milisegundos) para que se vean las jugadas que hace la app. */
export const DRILL_TIMINGS = { opponent: 550, known: 350, wrongMove: 1000 } as const;

type AskStep = Extract<DrillStep, { kind: 'ask' }>;

/**
 * Presenter de la práctica de una línea: pide la siguiente línea al entrenador, juega lo que le
 * toca a la app, enseña o pregunta tus jugadas y, al terminar, registra cómo te fue.
 */
export class LineDrillPresenter {
  private repertoireId: string | undefined;
  private drill: LineDrill | undefined;
  private orientation: Color = 'white';
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: LineDrillDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showStatus({ kind: 'error', message });
    });
  }

  start(): void {
    const { view, board } = this.dependencies;
    view.onBack(() => {
      this.close();
    });
    view.onNextLine(() => void this.runner.run(() => this.nextLine()));
    view.onLearnMore(() => void this.runner.run(() => this.nextLine({ extraNew: true })));
    board.onMove((move) => void this.runner.run(() => this.handleMove(move)));
  }

  open(repertoireId: string): Promise<void> {
    this.repertoireId = repertoireId;
    this.drill = undefined;
    this.dependencies.view.open();
    return this.runner.run(() => this.nextLine());
  }

  private close(): void {
    this.drill = undefined;
    this.dependencies.onClose();
  }

  private async nextLine(options?: NextLineOptions): Promise<void> {
    const { trainer, view } = this.dependencies;
    view.showStatus({ kind: 'loading' });
    const assignment = await trainer.nextLine(this.requireRepertoire(), options);
    view.showSummary(assignment.summary);
    this.orientation = assignment.summary.color;
    if (assignment.kind === 'idle') {
      this.drill = undefined;
      view.showStatus({ kind: 'idle', nextDueAt: assignment.summary.nextDueAt, newLimitReached: assignment.newLimitReached });
      return;
    }
    this.drill = assignment.drill;
    this.render(assignment.drill, { interactive: false });
    await this.playAppMoves(assignment.drill);
  }

  /** La app juega lo que le toca hasta que sea tu turno o se acabe la línea. */
  private async playAppMoves(drill: LineDrill): Promise<void> {
    for (let step = drill.step; step.kind === 'opponent' || step.kind === 'known'; step = drill.step) {
      await this.dependencies.pause(DRILL_TIMINGS[step.kind]);
      if (this.drill !== drill) return;
      this.render(drill, { lastMove: drill.advance(), interactive: false });
    }
    const step = drill.step;
    if (step.kind === 'ask') this.ask(drill, step);
    else await this.finish(drill);
  }

  /** Las jugadas nuevas y las que acabas de fallar se marcan con una flecha; las de repaso, no. */
  private ask(drill: LineDrill, step: AskStep): void {
    const hint = step.mode === 'review' ? undefined : step.expected;
    this.render(drill, { lastMove: drill.playedMoves.at(-1), interactive: true, hint });
    const move = drill.position.describe(step.expected).san;
    this.dependencies.view.showStatus(step.mode === 'review' ? { kind: 'review' } : { kind: step.mode, move });
  }

  private async handleMove(move: UciMove): Promise<void> {
    const drill = this.drill;
    if (drill?.step.kind !== 'ask') return;
    const before = drill.position;
    if (drill.answer(move).kind === 'wrong') {
      await this.showMistake(drill, before, move);
      return;
    }
    this.render(drill, { lastMove: move, interactive: false });
    this.dependencies.view.showStatus({ kind: 'correct' });
    await this.playAppMoves(drill);
  }

  /** Enseña un momento la jugada equivocada y vuelve a pedir la correcta, ahora con flecha. */
  private async showMistake(drill: LineDrill, before: ChessPosition, move: UciMove): Promise<void> {
    const { board, view, pause } = this.dependencies;
    board.render(boardStateOf(before.play(move), this.orientation, { lastMove: move, interactive: false }));
    view.showStatus({ kind: 'wrong', move: before.describe(move).san });
    await pause(DRILL_TIMINGS.wrongMove);
    const step = drill.step;
    if (this.drill === drill && step.kind === 'ask') this.ask(drill, step);
  }

  private async finish(drill: LineDrill): Promise<void> {
    const { trainer, view } = this.dependencies;
    const summary = await trainer.record(this.requireRepertoire(), drill.outcomes);
    view.showSummary(summary);
    view.showStatus({ kind: 'line-done', ...countGrades(drill.outcomes) });
  }

  private render(drill: LineDrill, options: BoardStateOptions): void {
    this.dependencies.board.render(boardStateOf(drill.position, this.orientation, options));
    this.dependencies.view.showMoves(moveListOf(drill.line.plies.slice(0, drill.playedMoves.length)));
  }

  private requireRepertoire(): string {
    if (this.repertoireId === undefined) throw new Error('No hay ningún repertorio abierto');
    return this.repertoireId;
  }
}

function countGrades(outcomes: readonly DrillOutcome[]): { learned: number; remembered: number; forgotten: number } {
  const count = (grade: DrillOutcome['grade']): number => outcomes.filter((outcome) => outcome.grade === grade).length;
  return { learned: count('learned'), remembered: count('remembered'), forgotten: count('forgotten') };
}
