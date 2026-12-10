import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { DrillOutcome } from '../../domain/openings/LineDrill';
import type { RepertoireSummary } from '../../domain/openings/RepertoireProgress';
import { IntervalLadderScheduler, type ReviewScheduler } from '../../domain/openings/SpacedRepetition';
import type { Clock } from '../ports/Clock';
import type {
  LibraryEntry,
  RepertoireLibrary,
  RepertoireParser,
  RepertoireRepository,
  ReviewRepository,
} from '../ports/OpeningsPorts';
import { DueFirstLineSelection, type LineSelectionStrategy } from './LineSelection';
import { RepertoireBooks } from './RepertoireBooks';
import {
  AddFromLibrary,
  ChooseNextLine,
  DEFAULT_OPENINGS_SETTINGS,
  ImportRepertoire,
  ListRepertoires,
  RecordLineResults,
  RemoveRepertoire,
  type ImportOptions,
  type ImportResult,
  type LineAssignment,
  type NextLineOptions,
  type OpeningsSettings,
} from './OpeningsUseCases';

/** Facade: lo que la interfaz necesita del entrenador de aperturas. */
export interface OpeningsTrainer {
  list(): Promise<readonly RepertoireSummary[]>;
  library(): Promise<readonly LibraryEntry[]>;
  addFromLibrary(entryId: string): Promise<ImportResult>;
  importPgn(text: string, options: ImportOptions): Promise<ImportResult>;
  remove(id: string): Promise<void>;
  nextLine(id: string, options?: NextLineOptions): Promise<LineAssignment>;
  record(id: string, outcomes: readonly DrillOutcome[]): Promise<RepertoireSummary>;
}

export interface OpeningsDependencies {
  readonly repertoires: RepertoireRepository;
  readonly reviews: ReviewRepository;
  readonly parser: RepertoireParser;
  readonly library: RepertoireLibrary;
  readonly positions: ChessPositionFactory;
  readonly clock: Clock;
  readonly settings?: OpeningsSettings;
  readonly scheduler?: ReviewScheduler;
  readonly selection?: LineSelectionStrategy;
}

export function createOpeningsTrainer(dependencies: OpeningsDependencies): OpeningsTrainer {
  const { repertoires, reviews, parser, library, positions, clock } = dependencies;
  const context = { repertoires, reviews, clock, books: new RepertoireBooks(repertoires, positions) };
  const importer = new ImportRepertoire(context, parser);
  const fromLibrary = new AddFromLibrary(library, importer);
  const list = new ListRepertoires(context);
  const remove = new RemoveRepertoire(context);
  const next = new ChooseNextLine(context, dependencies.selection ?? new DueFirstLineSelection(), dependencies.settings ?? DEFAULT_OPENINGS_SETTINGS);
  const record = new RecordLineResults(context, dependencies.scheduler ?? new IntervalLadderScheduler());
  return {
    list: () => list.execute(),
    library: () => library.list(),
    addFromLibrary: (entryId) => fromLibrary.execute(entryId),
    importPgn: (text, options) => importer.execute(text, options),
    remove: (id) => remove.execute(id),
    nextLine: (id, options) => next.execute(id, options),
    record: (id, outcomes) => record.execute(id, outcomes),
  };
}
