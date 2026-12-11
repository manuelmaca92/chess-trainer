import type { ChessPosition, Color, DrillStep, LineAssignment, LineDrill, NextLineOptions, OpeningsTrainer, UciMove } from '@chess-trainer/core';
import type { BoardView } from '../board/BoardView';
import { boardStateOf, type BoardStateOptions } from '../board/boardState';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import { DrillHints } from './DrillHints';
import { EvaluationFeed } from './EvaluationFeed';
import { lineResultOf } from './lineResult';
import type { DrillSessionKind, DrillStatus, LineDrillView, LiveEvaluator } from './OpeningsPorts';

export interface LineDrillDependencies {
  readonly trainer: OpeningsTrainer;
  readonly view: LineDrillView;
  readonly board: BoardView;
  /** Espera inyectable: en las pruebas no hace falta esperar las animaciones. */
  readonly pause: (milliseconds: number) => Promise<void>;
  /** Se llama al salir: de la práctica se vuelve a los repertorios; de un examen, a las líneas. */
  readonly onClose: (repertoireId: string, session: DrillSessionKind) => void;
  /** El motor del celular, para la barra en las posiciones que el análisis previo no cubre. */
  readonly evaluator?: LiveEvaluator;
}

/** Pausas (en milisegundos) para que se vean las jugadas de la app y se lean los avisos. */
export const DRILL_TIMINGS = { opponent: 550, known: 350, wrongMove: 1000, recallStart: 1800, recallAgain: 1500 } as const;

type AskStep = Extract<DrillStep, { kind: 'ask' }>;

/** Las jugadas nuevas y las que acabas de fallar llevan flecha; lo que se pregunta de memoria, no. */
const WITH_ARROW: ReadonlySet<AskStep['mode']> = new Set(['learn', 'retry']);

/**
 * Presenter de la práctica de una línea: pide la línea al entrenador (la siguiente que toca o la del
 * examen), juega lo que le toca a la app, enseña o pregunta tus jugadas y registra cómo te fue. Si
 * viste alguna jugada con flecha, te pide enseguida la línea entera de memoria hasta que salga limpia.
 */
export class LineDrillPresenter {
  private repertoireId: string | undefined;
  private session: DrillSessionKind = 'practice';
  /** La pasada por la línea y lo que se juega ahora (ella misma o su repaso inmediato). */
  private pass: LineDrill | undefined;
  private drill: LineDrill | undefined;
  private recallRounds = 0;
  private orientation: Color = 'white';
  /** La evaluación y las marcas de Stockfish para la línea que se juega. */
  private hints: DrillHints | undefined;
  private readonly evaluation: EvaluationFeed;
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: LineDrillDependencies) {
    this.evaluation = new EvaluationFeed(dependencies.view, dependencies.evaluator);
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showStatus({ kind: 'error', message });
    });
  }

  start(): void {
    const { view, board } = this.dependencies;
    view.onBack(() => {
      this.close();
    });
    view.onNextLine(() => {
      if (this.session === 'exam') this.close();
      else void this.runner.run(() => this.nextLine());
    });
    view.onLearnMore(() => void this.runner.run(() => this.nextLine({ extraNew: true })));
    board.onMove((move) => void this.runner.run(() => this.handleMove(move)));
  }

  /** Practicar lo que toque del repertorio: lo nuevo se enseña y lo pendiente se repasa. */
  open(repertoireId: string): Promise<void> {
    return this.begin(repertoireId, 'practice', () => this.dependencies.trainer.nextLine(repertoireId));
  }

  /** Examinarte de una línea concreta: todas tus jugadas, sin flechas. */
  exam(repertoireId: string, lineIndex: number): Promise<void> {
    return this.begin(repertoireId, 'exam', () => this.dependencies.trainer.exam(repertoireId, lineIndex));
  }

  private begin(repertoireId: string, session: DrillSessionKind, load: () => Promise<LineAssignment>): Promise<void> {
    this.repertoireId = repertoireId;
    this.session = session;
    this.stop();
    this.dependencies.view.open(session);
    return this.runner.run(() => this.assign(load));
  }

  private close(): void {
    this.stop();
    if (this.repertoireId !== undefined) this.dependencies.onClose(this.repertoireId, this.session);
  }

  private stop(): void {
    this.pass = undefined;
    this.drill = undefined;
    this.evaluation.show(undefined);
  }

  private nextLine(options?: NextLineOptions): Promise<void> {
    return this.assign(() => this.dependencies.trainer.nextLine(this.requireRepertoire(), options));
  }

  private async assign(load: () => Promise<LineAssignment>): Promise<void> {
    const { view } = this.dependencies;
    view.showStatus({ kind: 'loading' });
    const assignment = await load();
    view.showSummary(assignment.summary);
    this.orientation = assignment.summary.color;
    if (assignment.kind === 'idle') {
      this.stop();
      view.showStatus({ kind: 'idle', nextDueAt: assignment.summary.nextDueAt, newLimitReached: assignment.newLimitReached });
      return;
    }
    this.pass = assignment.drill;
    this.hints = new DrillHints(assignment.insight, assignment.summary.color);
    this.recallRounds = 0;
    await this.play(assignment.drill);
  }

  /** Empieza (o vuelve a empezar) a jugar una línea desde su posición actual. */
  private async play(drill: LineDrill): Promise<void> {
    this.drill = drill;
    this.render(drill, { interactive: false });
    await this.playAppMoves(drill);
  }

  /** La app juega lo que le toca hasta que sea tu turno o se acabe la vuelta. */
  private async playAppMoves(drill: LineDrill): Promise<void> {
    for (let step = drill.step; step.kind === 'opponent' || step.kind === 'known'; step = drill.step) {
      await this.dependencies.pause(DRILL_TIMINGS[step.kind]);
      if (this.drill !== drill) return;
      this.render(drill, { lastMove: drill.advance(), interactive: false });
    }
    const step = drill.step;
    if (step.kind === 'ask') this.ask(drill, step);
    else if (step.kind === 'again') await this.recallAgain(drill, step.mistakes);
    else await this.finish(drill);
  }

  private ask(drill: LineDrill, step: AskStep): void {
    const hint = WITH_ARROW.has(step.mode) ? step.expected : undefined;
    this.render(drill, { lastMove: drill.playedMoves.at(-1), interactive: true, hint });
    this.dependencies.view.showStatus(askStatusOf(step, drill, this.hints));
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

  /** Registra la vuelta; si viste flechas toca el repaso inmediato y, si no, la línea está terminada. */
  private async finish(drill: LineDrill): Promise<void> {
    const { trainer, view } = this.dependencies;
    const { summary, level } = await trainer.record(this.requireRepertoire(), drill.line.index, drill.outcomes);
    if (this.drill !== drill) return;
    view.showSummary(summary);
    if (drill.needsRecall) {
      await this.startRecall(drill);
      return;
    }
    this.showHints(drill, true);
    const evaluation = this.hints?.finalEvaluation();
    const result = lineResultOf({ pass: this.pass ?? drill, level, recallRounds: this.recallRounds, exam: this.session === 'exam', evaluation });
    view.showStatus({ kind: 'line-done', result });
  }

  private async startRecall(pass: LineDrill): Promise<void> {
    this.dependencies.view.showStatus({ kind: 'recall-start' });
    await this.dependencies.pause(DRILL_TIMINGS.recallStart);
    if (this.drill !== pass) return;
    this.recallRounds = 1;
    await this.play(pass.recall());
  }

  private async recallAgain(drill: LineDrill, mistakes: number): Promise<void> {
    this.dependencies.view.showStatus({ kind: 'recall-again', mistakes });
    await this.dependencies.pause(DRILL_TIMINGS.recallAgain);
    if (this.drill !== drill) return;
    drill.again();
    this.recallRounds++;
    await this.play(drill);
  }

  private render(drill: LineDrill, options: BoardStateOptions): void {
    this.dependencies.board.render(boardStateOf(drill.position, this.orientation, options));
    this.showHints(drill, false);
  }

  /** Las jugadas y la barra de evaluación; con marcas y barra solo si no se está preguntando de memoria. */
  private showHints(drill: LineDrill, finished: boolean): void {
    const { view } = this.dependencies;
    view.showMoves(this.hints?.moves(drill, finished) ?? '');
    this.evaluation.show(this.hints?.spot(drill, finished));
  }

  private requireRepertoire(): string {
    if (this.repertoireId === undefined) throw new Error('No hay ningún repertorio abierto');
    return this.repertoireId;
  }
}

function askStatusOf(step: AskStep, drill: LineDrill, hints: DrillHints | undefined): DrillStatus {
  const move = drill.position.describe(step.expected).san;
  if (step.mode === 'learn') return { kind: 'learn', move, ...hints?.learnNotes(drill) };
  if (step.mode === 'retry') return { kind: 'retry', move };
  return step.mode === 'recall' ? { kind: 'recall' } : { kind: 'review' };
}
