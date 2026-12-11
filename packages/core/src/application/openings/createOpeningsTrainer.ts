import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { Color } from '../../domain/chess/Color';
import type { DrillOutcome } from '../../domain/openings/LineDrill';
import type { OpeningCatalog } from '../../domain/openings/OpeningCatalog';
import type { RepertoireSummary } from '../../domain/openings/RepertoireProgress';
import { IntervalLadderScheduler, type ReviewScheduler } from '../../domain/openings/SpacedRepetition';
import type { Clock } from '../ports/Clock';
import type {
  LibraryEntry,
  OpeningAnalysisSource,
  OpeningCatalogSource,
  RepertoireLibrary,
  RepertoireParser,
  RepertoireRepository,
  ReviewRepository,
} from '../ports/OpeningsPorts';
import { CatalogAnalysis } from './CatalogAnalysis';
import { CatalogOpenings } from './CatalogOpenings';
import {
  ChooseNextLine,
  ListLines,
  RecordLineResults,
  StartLineExam,
  type LineAssignment,
  type LineRecord,
  type NextLineOptions,
  type RepertoireLines,
} from './LinePractice';
import { DueFirstLineSelection, type LineSelectionStrategy } from './LineSelection';
import { RepertoireBooks } from './RepertoireBooks';
import {
  AddFromLibrary,
  DEFAULT_OPENINGS_SETTINGS,
  ImportRepertoire,
  ListRepertoires,
  RemoveRepertoire,
  RepertoireSaver,
  type ImportOptions,
  type ImportResult,
  type OpeningsSettings,
} from './OpeningsUseCases';

/** Facade: lo que la interfaz necesita del entrenador de aperturas. */
export interface OpeningsTrainer {
  list(): Promise<readonly RepertoireSummary[]>;
  library(): Promise<readonly LibraryEntry[]>;
  addFromLibrary(entryId: string): Promise<ImportResult>;
  /** Todas las aperturas con nombre que existen, con sus variantes. */
  catalog(): Promise<OpeningCatalog>;
  /** Aprender una apertura del catálogo (con todas sus subvariantes) con el color elegido. */
  addOpening(name: string, color: Color): Promise<ImportResult>;
  importPgn(text: string, options: ImportOptions): Promise<ImportResult>;
  remove(id: string): Promise<void>;
  nextLine(id: string, options?: NextLineOptions): Promise<LineAssignment>;
  /** Las líneas de un repertorio con el nivel de cada una. */
  lines(id: string): Promise<RepertoireLines>;
  /** Examinarte de una línea concreta: todas tus jugadas, sin flechas. */
  exam(id: string, lineIndex: number): Promise<LineAssignment>;
  record(id: string, lineIndex: number, outcomes: readonly DrillOutcome[]): Promise<LineRecord>;
}

export interface OpeningsDependencies {
  readonly repertoires: RepertoireRepository;
  readonly reviews: ReviewRepository;
  readonly parser: RepertoireParser;
  readonly library: RepertoireLibrary;
  readonly catalog: OpeningCatalogSource;
  /** El análisis de Stockfish del catálogo. Sin él, las aperturas funcionan sin evaluaciones ni castigos. */
  readonly analysis?: OpeningAnalysisSource;
  readonly positions: ChessPositionFactory;
  readonly clock: Clock;
  readonly settings?: OpeningsSettings;
  readonly scheduler?: ReviewScheduler;
  readonly selection?: LineSelectionStrategy;
}

export function createOpeningsTrainer(dependencies: OpeningsDependencies): OpeningsTrainer {
  const { repertoires, reviews, parser, library, positions, clock } = dependencies;
  const analysis = new CatalogAnalysis(dependencies.analysis);
  const context = { repertoires, reviews, clock, analysis, books: new RepertoireBooks(repertoires, positions, analysis) };
  const saver = new RepertoireSaver(context);
  const importer = new ImportRepertoire(saver, parser);
  const openings = new CatalogOpenings(dependencies.catalog, saver);
  const fromLibrary = new AddFromLibrary(library, importer);
  const list = new ListRepertoires(context);
  const remove = new RemoveRepertoire(context);
  const next = new ChooseNextLine(context, dependencies.selection ?? new DueFirstLineSelection(), dependencies.settings ?? DEFAULT_OPENINGS_SETTINGS);
  const record = new RecordLineResults(context, dependencies.scheduler ?? new IntervalLadderScheduler());
  const lines = new ListLines(context);
  const exam = new StartLineExam(context);
  return {
    list: () => list.execute(),
    library: () => library.list(),
    addFromLibrary: (entryId) => fromLibrary.execute(entryId),
    catalog: () => openings.catalog(),
    addOpening: (name, color) => openings.add(name, color),
    importPgn: (text, options) => importer.execute(text, options),
    remove: (id) => remove.execute(id),
    nextLine: (id, options) => next.execute(id, options),
    lines: (id) => lines.execute(id),
    exam: (id, lineIndex) => exam.execute(id, lineIndex),
    record: (id, lineIndex, outcomes) => record.execute(id, lineIndex, outcomes),
  };
}
