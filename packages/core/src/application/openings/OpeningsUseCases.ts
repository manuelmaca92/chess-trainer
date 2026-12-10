import type { Color } from '../../domain/chess/Color';
import { LineDrill, type DrillGrade, type DrillOutcome } from '../../domain/openings/LineDrill';
import { repertoireIdOf, type Repertoire } from '../../domain/openings/Repertoire';
import { drillModeOf, summarizeRepertoire, type RepertoireSummary } from '../../domain/openings/RepertoireProgress';
import type { ReviewSchedule, ReviewScheduler } from '../../domain/openings/SpacedRepetition';
import type { Clock } from '../ports/Clock';
import type { RepertoireLibrary, RepertoireParser, RepertoireRepository, ReviewRepository } from '../ports/OpeningsPorts';
import type { LineSelectionStrategy } from './LineSelection';
import { RepertoireNotFoundError, introducedInLastDay, progressOf, type RepertoireBooks } from './RepertoireBooks';

export interface OpeningsSettings {
  /** Límite blando de jugadas nuevas por día: aprender demasiadas a la vez hace que se olviden. */
  readonly newMovesPerDay: number;
}

export const DEFAULT_OPENINGS_SETTINGS: OpeningsSettings = { newMovesPerDay: 15 };

/** Lo que comparten los casos de uso de aperturas. */
export interface OpeningsContext {
  readonly repertoires: RepertoireRepository;
  readonly reviews: ReviewRepository;
  readonly books: RepertoireBooks;
  readonly clock: Clock;
}

export interface ImportOptions {
  readonly name?: string;
  readonly color: Color;
}

export interface ImportResult {
  readonly summary: RepertoireSummary;
  readonly skippedChapters: number;
}

export interface NextLineOptions {
  /** Aprender jugadas nuevas aunque ya se haya llegado al límite del día. */
  readonly extraNew?: boolean;
}

export type LineAssignment =
  | { readonly kind: 'drill'; readonly drill: LineDrill; readonly summary: RepertoireSummary }
  | { readonly kind: 'idle'; readonly summary: RepertoireSummary; readonly newLimitReached: boolean };

const COLOR_NAMES: Readonly<Record<Color, string>> = { white: 'blancas', black: 'negras' };
const DEFAULT_NAME = 'Repertorio sin nombre';

export class EmptyRepertoireError extends Error {
  constructor(color: Color) {
    super(`El PGN no tiene jugadas de las ${COLOR_NAMES[color]}: revisa el color elegido.`);
    this.name = 'EmptyRepertoireError';
  }
}

/** Lee un PGN, lo valida y lo guarda. Importar el mismo contenido otra vez conserva el progreso. */
export class ImportRepertoire {
  constructor(
    private readonly context: OpeningsContext,
    private readonly parser: RepertoireParser,
  ) {}

  async execute(text: string, options: ImportOptions): Promise<ImportResult> {
    const { repertoires, reviews, books, clock } = this.context;
    const parsed = this.parser.parse(text);
    const name = firstNonBlank(options.name, parsed.suggestedName) ?? DEFAULT_NAME;
    const draft = { name, color: options.color, startFen: parsed.startFen, lines: parsed.lines };
    const repertoire: Repertoire = { ...draft, id: repertoireIdOf(draft), createdAt: clock.now().toISOString() };
    const book = books.compile(repertoire);
    if (book.cards.size === 0) throw new EmptyRepertoireError(options.color);
    await repertoires.save(repertoire);
    books.remember(book);
    const summary = summarizeRepertoire(book, await progressOf(reviews, repertoire.id), clock.now());
    return { summary, skippedChapters: parsed.skippedChapters };
  }
}

function firstNonBlank(...candidates: readonly (string | undefined)[]): string | undefined {
  return candidates.map((candidate) => candidate?.trim()).find((candidate) => candidate !== undefined && candidate !== '');
}

export class AddFromLibrary {
  constructor(
    private readonly library: RepertoireLibrary,
    private readonly importer: ImportRepertoire,
  ) {}

  async execute(entryId: string): Promise<ImportResult> {
    const entry = (await this.library.list()).find((candidate) => candidate.id === entryId);
    if (entry === undefined) throw new RepertoireNotFoundError(entryId);
    const pgn = await this.library.pgnOf(entry.id);
    return this.importer.execute(pgn, { name: entry.name, color: entry.color });
  }
}

export class ListRepertoires {
  constructor(private readonly context: OpeningsContext) {}

  async execute(): Promise<RepertoireSummary[]> {
    const { repertoires, reviews, books, clock } = this.context;
    const now = clock.now();
    const all = await repertoires.list();
    return Promise.all(all.map(async (repertoire) => summarizeRepertoire(books.bookOf(repertoire), await progressOf(reviews, repertoire.id), now)));
  }
}

export class RemoveRepertoire {
  constructor(private readonly context: OpeningsContext) {}

  async execute(id: string): Promise<void> {
    await this.context.repertoires.remove(id);
    this.context.books.forget(id);
  }
}

/** Elige la siguiente línea y prepara su práctica con el modo de cada jugada según su repaso. */
export class ChooseNextLine {
  constructor(
    private readonly context: OpeningsContext,
    private readonly selection: LineSelectionStrategy,
    private readonly settings: OpeningsSettings,
  ) {}

  async execute(id: string, options: NextLineOptions = {}): Promise<LineAssignment> {
    const { reviews, books, clock } = this.context;
    const [book, progress] = await Promise.all([books.get(id), progressOf(reviews, id)]);
    const now = clock.now();
    const limitReached = introducedInLastDay(progress, now) >= this.settings.newMovesPerDay;
    const line = this.selection.choose({ book, progress, now, allowNew: options.extraNew === true || !limitReached });
    const summary = summarizeRepertoire(book, progress, now);
    if (line === undefined) return { kind: 'idle', summary, newLimitReached: limitReached && summary.fresh > 0 };
    const drill = LineDrill.start(line, (key) => drillModeOf(progress.get(key), now));
    return { kind: 'drill', drill, summary };
  }
}

/** Reprograma cada jugada practicada según cómo te fue con ella. */
export class RecordLineResults {
  constructor(
    private readonly context: OpeningsContext,
    private readonly scheduler: ReviewScheduler,
  ) {}

  async execute(id: string, outcomes: readonly DrillOutcome[]): Promise<RepertoireSummary> {
    const { reviews, books, clock } = this.context;
    const [book, progress] = await Promise.all([books.get(id), progressOf(reviews, id)]);
    const now = clock.now();
    const entries = outcomes.map(({ key, grade }) => ({ repertoireId: id, key, schedule: this.next(progress.get(key), grade, now) }));
    await reviews.saveProgress(entries);
    for (const entry of entries) progress.set(entry.key, entry.schedule);
    return summarizeRepertoire(book, progress, now);
  }

  private next(current: ReviewSchedule | undefined, grade: DrillGrade, now: Date): ReviewSchedule {
    if (current === undefined || grade === 'learned') return this.scheduler.introduce(now);
    return this.scheduler.review(current, grade, now);
  }
}
