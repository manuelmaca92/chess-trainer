import { LineDrill, type DrillGrade, type DrillOutcome } from '../../domain/openings/LineDrill';
import { lineInsightOf, type LineInsight } from '../../domain/openings/LineInsight';
import { lineLevel, reportLine, type LineReport, type MasteryLevel } from '../../domain/openings/LineMastery';
import type { BookLine, RepertoireBook } from '../../domain/openings/RepertoireBook';
import { drillModeOf, examModeOf, summarizeRepertoire, type RepertoireSummary } from '../../domain/openings/RepertoireProgress';
import type { ReviewSchedule, ReviewScheduler } from '../../domain/openings/SpacedRepetition';
import type { LineSelectionStrategy } from './LineSelection';
import type { OpeningsContext, OpeningsSettings } from './OpeningsUseCases';
import { introducedInLastDay, progressOf } from './RepertoireBooks';

export interface NextLineOptions {
  /** Aprender jugadas nuevas aunque ya se haya llegado al límite del día. */
  readonly extraNew?: boolean;
}

export type LineAssignment =
  | {
      readonly kind: 'drill';
      readonly drill: LineDrill;
      readonly summary: RepertoireSummary;
      /** Lo que dice Stockfish de la línea: la evaluación de cada posición y las jugadas dudosas. */
      readonly insight: LineInsight;
    }
  | { readonly kind: 'idle'; readonly summary: RepertoireSummary; readonly newLimitReached: boolean };

/** Lo que queda después de registrar una práctica: el repertorio al día y el nivel de la línea practicada. */
export interface LineRecord {
  readonly summary: RepertoireSummary;
  readonly level: MasteryLevel;
}

/** Una línea con lo bien que la sabes y lo que dice Stockfish de ella. */
export interface LineOverview extends LineReport {
  readonly insight: LineInsight;
}

/** Las líneas de un repertorio, cada una con lo bien que la sabes. */
export interface RepertoireLines {
  readonly summary: RepertoireSummary;
  readonly lines: readonly LineOverview[];
}

export class LineNotFoundError extends Error {
  constructor(
    readonly repertoireId: string,
    readonly lineIndex: number,
  ) {
    super(`El repertorio ${repertoireId} no tiene la línea ${lineIndex}`);
    this.name = 'LineNotFoundError';
  }
}

function lineOf(book: RepertoireBook, index: number): BookLine {
  const line = book.lines.find((candidate) => candidate.index === index);
  if (line === undefined) throw new LineNotFoundError(book.repertoire.id, index);
  return line;
}

/** Elige la siguiente línea y prepara su práctica con el modo de cada jugada según su repaso. */
export class ChooseNextLine {
  constructor(
    private readonly context: OpeningsContext,
    private readonly selection: LineSelectionStrategy,
    private readonly settings: OpeningsSettings,
  ) {}

  async execute(id: string, options: NextLineOptions = {}): Promise<LineAssignment> {
    const { reviews, books, analysis, clock } = this.context;
    const [book, progress, insights] = await Promise.all([books.get(id), progressOf(reviews, id), analysis.get()]);
    const now = clock.now();
    const limitReached = introducedInLastDay(progress, now) >= this.settings.newMovesPerDay;
    const line = this.selection.choose({ book, progress, now, allowNew: options.extraNew === true || !limitReached });
    const summary = summarizeRepertoire(book, progress, now);
    if (line === undefined) return { kind: 'idle', summary, newLimitReached: limitReached && summary.fresh > 0 };
    const drill = LineDrill.start(line, (key) => drillModeOf(progress.get(key), now));
    return { kind: 'drill', drill, summary, insight: lineInsightOf(line, insights) };
  }
}

/**
 * El examen de una línea que eliges tú: te pide todas tus jugadas, sin flechas, aunque no toque
 * repasarlas. Las que sí tocan cuentan como repaso; un fallo en cualquiera la manda a repasar pronto.
 * Si la línea tiene jugadas que aún no has visto, esas se enseñan con flecha.
 */
export class StartLineExam {
  constructor(private readonly context: OpeningsContext) {}

  async execute(id: string, lineIndex: number): Promise<LineAssignment> {
    const { reviews, books, analysis, clock } = this.context;
    const [book, progress, insights] = await Promise.all([books.get(id), progressOf(reviews, id), analysis.get()]);
    const now = clock.now();
    const line = lineOf(book, lineIndex);
    const drill = LineDrill.start(line, (key) => examModeOf(progress.get(key), now));
    return { kind: 'drill', drill, summary: summarizeRepertoire(book, progress, now), insight: lineInsightOf(line, insights) };
  }
}

export class ListLines {
  constructor(private readonly context: OpeningsContext) {}

  async execute(id: string): Promise<RepertoireLines> {
    const { reviews, books, analysis, clock } = this.context;
    const [book, progress, insights] = await Promise.all([books.get(id), progressOf(reviews, id), analysis.get()]);
    const now = clock.now();
    const lines = book.lines.map((line) => ({ ...reportLine(line, progress, now), insight: lineInsightOf(line, insights) }));
    return { summary: summarizeRepertoire(book, progress, now), lines };
  }
}

/** Reprograma cada jugada practicada según cómo te fue con ella y dice cómo quedó la línea. */
export class RecordLineResults {
  constructor(
    private readonly context: OpeningsContext,
    private readonly scheduler: ReviewScheduler,
  ) {}

  async execute(id: string, lineIndex: number, outcomes: readonly DrillOutcome[]): Promise<LineRecord> {
    const { reviews, books, clock } = this.context;
    const [book, progress] = await Promise.all([books.get(id), progressOf(reviews, id)]);
    const now = clock.now();
    const entries = outcomes.flatMap(({ key, grade }) => {
      const schedule = this.next(progress.get(key), grade, now);
      return schedule === undefined ? [] : [{ repertoireId: id, key, schedule }];
    });
    await reviews.saveProgress(entries);
    for (const entry of entries) progress.set(entry.key, entry.schedule);
    return { summary: summarizeRepertoire(book, progress, now), level: lineLevel(lineOf(book, lineIndex), progress) };
  }

  /** La repetición espaciada la decide el algoritmo; si la jugaste de memoria lo apunta la práctica. */
  private next(current: ReviewSchedule | undefined, grade: DrillGrade, now: Date): ReviewSchedule | undefined {
    if (grade === 'recalled') return current === undefined ? undefined : { ...current, recalled: true };
    if (current === undefined || grade === 'learned') return { ...this.scheduler.introduce(now), recalled: false };
    return { ...this.scheduler.review(current, grade, now), recalled: grade === 'remembered' };
  }
}
