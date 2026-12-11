import type { ChessPosition } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import { lastOf } from '../shared/collections';
import type { BookLine, LinePly } from './RepertoireBook';

/**
 * Qué hacer con cada jugada tuya: enseñarla (nueva), preguntarla porque toca repasarla, jugarla sola
 * (aún no toca), preguntarla aunque no toque (examen) o pedirla de memoria (repaso inmediato).
 */
export type DrillMode = 'learn' | 'review' | 'known' | 'check' | 'recall';

/**
 * Cómo te fue con cada jugada. `learned`, `remembered` y `forgotten` mueven su repetición espaciada;
 * `recalled` solo dice que la jugaste de memoria cuando no tocaba repasarla.
 */
export type DrillGrade = 'learned' | 'remembered' | 'forgotten' | 'recalled';

export interface DrillOutcome {
  readonly key: string;
  readonly grade: DrillGrade;
}

/** Cómo se pregunta una jugada. `retry` es repetir la correcta, con flecha, después de fallarla. */
export type AskMode = Exclude<DrillMode, 'known'> | 'retry';

/** Lo que pasa a continuación en la línea. */
export type DrillStep =
  | { readonly kind: 'opponent'; readonly move: UciMove }
  | { readonly kind: 'known'; readonly move: UciMove }
  | { readonly kind: 'ask'; readonly mode: AskMode; readonly expected: UciMove }
  /** El repaso inmediato terminó con fallos: hay que volver a jugar la línea desde el principio. */
  | { readonly kind: 'again'; readonly mistakes: number }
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
/** Los modos que piden una jugada sin flecha: hay que sacarla de memoria. */
const FROM_MEMORY: ReadonlySet<DrillMode> = new Set(['review', 'check', 'recall']);
const CORRECT: DrillAnswer = { kind: 'correct' };
const GRADE_WHEN_RIGHT: Readonly<Record<Exclude<AskMode, 'retry'>, DrillGrade>> = {
  learn: 'learned',
  review: 'remembered',
  check: 'recalled',
  recall: 'recalled',
};

/**
 * La práctica de una línea, jugada a jugada (máquina de estados, como PuzzleRun en los puzzles).
 * La app juega las jugadas del rival y las tuyas que no hace falta preguntar; las demás te las pide.
 * Una jugada fallada queda como olvidada y hay que repetirla bien, con flecha, para seguir. Si viste
 * alguna jugada con flecha, la línea se repite enseguida de memoria (`recall`) hasta salir sin fallos.
 */
export class LineDrill {
  private index = 0;
  private retrying = false;
  /** Si se vio alguna jugada con flecha: una nueva o la corrección de un fallo. */
  private hinted = false;
  private mistakes = 0;
  private readonly grades = new Map<string, DrillGrade>();

  private constructor(
    readonly line: BookLine,
    private readonly modeOf: (key: string) => DrillMode,
    /** El repaso inmediato: se repite desde el principio hasta jugar la línea entera sin fallos. */
    readonly isRecall: boolean,
  ) {}

  static start(line: BookLine, modeOf: (key: string) => DrillMode): LineDrill {
    return new LineDrill(line, modeOf, false);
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
    if (ply === undefined) return this.isRecall && this.mistakes > 0 ? { kind: 'again', mistakes: this.mistakes } : DONE;
    if (!ply.byUser) return { kind: 'opponent', move: ply.move };
    if (this.retrying) return { kind: 'ask', mode: 'retry', expected: ply.move };
    const mode = this.modeOf(ply.key);
    return mode === 'known' ? { kind: 'known', move: ply.move } : { kind: 'ask', mode, expected: ply.move };
  }

  get outcomes(): readonly DrillOutcome[] {
    return [...this.grades].map(([key, grade]) => ({ key, grade }));
  }

  /**
   * Si la línea pide alguna jugada de memoria (un repaso, un examen o el repaso inmediato): entonces, hasta
   * terminarla, no se dan pistas como la evaluación del motor o las marcas de las jugadas dudosas.
   */
  get testsMemory(): boolean {
    return this.isRecall || this.line.plies.some((ply) => ply.byUser && FROM_MEMORY.has(this.modeOf(ply.key)));
  }

  /** Al terminar: si viste jugadas con flecha, toca repetir la línea de memoria para darla por aprendida. */
  get needsRecall(): boolean {
    return !this.isRecall && this.hinted;
  }

  /** El repaso inmediato de esta línea: todas tus jugadas, sin flechas, hasta una vuelta sin fallos. */
  recall(): LineDrill {
    return new LineDrill(this.line, () => 'recall', true);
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
    if (step.mode !== 'retry') this.grades.set(ply.key, GRADE_WHEN_RIGHT[step.mode]);
    if (step.mode === 'learn') this.hinted = true;
    this.retrying = false;
    this.index++;
    return CORRECT;
  }

  /** Después de un repaso inmediato con fallos, vuelve al principio de la línea. */
  again(): void {
    const step = this.step;
    if (step.kind !== 'again') throw new DrillStepError('volver a empezar', step.kind);
    this.index = 0;
    this.mistakes = 0;
  }

  /**
   * Al aprender una jugada nueva, equivocarse no es olvidarla: solo hay que jugar la marcada. En el
   * repaso inmediato tampoco: el fallo obliga a repetir la línea, pero no cambia sus repasos.
   */
  private mistake(step: AskStep, ply: LinePly): DrillAnswer {
    const wrong: DrillAnswer = { kind: 'wrong', expected: step.expected };
    if (step.mode === 'learn' || step.mode === 'retry') return wrong;
    this.retrying = true;
    this.hinted = true;
    this.mistakes++;
    if (step.mode === 'recall') this.grades.delete(ply.key);
    else this.grades.set(ply.key, 'forgotten');
    return wrong;
  }

  private currentPly(): LinePly {
    const ply = this.line.plies[this.index];
    if (ply === undefined) throw new DrillStepError('tu jugada', 'done');
    return ply;
  }
}
