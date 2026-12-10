import type { ChessPosition } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import { lastOf } from '../shared/collections';
import type { BookLine, LinePly } from './RepertoireBook';

/** Qué hacer con cada jugada tuya: enseñarla (nueva), preguntarla (toca repasar) o jugarla sola (aún no toca). */
export type DrillMode = 'learn' | 'review' | 'known';

export type DrillGrade = 'learned' | 'remembered' | 'forgotten';

export interface DrillOutcome {
  readonly key: string;
  readonly grade: DrillGrade;
}

/** Lo que pasa a continuación en la línea. `retry` es repetir la jugada correcta después de fallarla. */
export type DrillStep =
  | { readonly kind: 'opponent'; readonly move: UciMove }
  | { readonly kind: 'known'; readonly move: UciMove }
  | { readonly kind: 'ask'; readonly mode: 'learn' | 'review' | 'retry'; readonly expected: UciMove }
  | { readonly kind: 'done' };

export type DrillAnswer = { readonly kind: 'correct' } | { readonly kind: 'wrong'; readonly expected: UciMove };

type AskStep = Extract<DrillStep, { kind: 'ask' }>;

export class DrillStepError extends Error {
  constructor(expected: string, actual: DrillStep['kind']) {
    super(`Ahora no toca ${expected}: el paso actual es "${actual}"`);
    this.name = 'DrillStepError';
  }
}

const DONE: DrillStep = { kind: 'done' };
const CORRECT: DrillAnswer = { kind: 'correct' };

/**
 * La práctica de una línea, jugada a jugada (máquina de estados, como PuzzleRun en los puzzles).
 * La app juega las jugadas del rival y las tuyas que aún no toca repasar; las demás te las pregunta.
 * Una jugada fallada queda como olvidada y hay que repetirla bien para seguir.
 */
export class LineDrill {
  private index = 0;
  private retrying = false;
  private readonly grades = new Map<string, DrillGrade>();

  private constructor(
    readonly line: BookLine,
    private readonly modeOf: (key: string) => DrillMode,
  ) {}

  static start(line: BookLine, modeOf: (key: string) => DrillMode): LineDrill {
    return new LineDrill(line, modeOf);
  }

  /** La posición en la que se hará la siguiente jugada (o la final, si la línea terminó). */
  get position(): ChessPosition {
    const ply = this.line.plies[this.index];
    if (ply !== undefined) return ply.before;
    const last = lastOf(this.line.plies);
    return last.before.play(last.move);
  }

  get playedMoves(): readonly UciMove[] {
    return this.line.plies.slice(0, this.index).map((ply) => ply.move);
  }

  get step(): DrillStep {
    const ply = this.line.plies[this.index];
    if (ply === undefined) return DONE;
    if (!ply.byUser) return { kind: 'opponent', move: ply.move };
    if (this.retrying) return { kind: 'ask', mode: 'retry', expected: ply.move };
    const mode = this.modeOf(ply.key);
    return mode === 'known' ? { kind: 'known', move: ply.move } : { kind: 'ask', mode, expected: ply.move };
  }

  get outcomes(): readonly DrillOutcome[] {
    return [...this.grades].map(([key, grade]) => ({ key, grade }));
  }

  /** Juega la jugada que le toca a la app (del rival, o tuya ya sabida) y la devuelve. */
  advance(): UciMove {
    const step = this.step;
    if (step.kind !== 'opponent' && step.kind !== 'known') throw new DrillStepError('que juegue la app', step.kind);
    this.index++;
    return step.move;
  }

  answer(move: UciMove): DrillAnswer {
    const step = this.step;
    if (step.kind !== 'ask') throw new DrillStepError('tu jugada', step.kind);
    const ply = this.currentPly();
    if (move !== step.expected) return this.mistake(step, ply);
    if (step.mode !== 'retry') this.grades.set(ply.key, step.mode === 'learn' ? 'learned' : 'remembered');
    this.retrying = false;
    this.index++;
    return CORRECT;
  }

  /** Al aprender una jugada nueva, equivocarse no es olvidarla: solo hay que jugar la marcada. */
  private mistake(step: AskStep, ply: LinePly): DrillAnswer {
    if (step.mode !== 'learn') {
      this.grades.set(ply.key, 'forgotten');
      this.retrying = true;
    }
    return { kind: 'wrong', expected: step.expected };
  }

  private currentPly(): LinePly {
    const ply = this.line.plies[this.index];
    if (ply === undefined) throw new DrillStepError('tu jugada', 'done');
    return ply;
  }
}
