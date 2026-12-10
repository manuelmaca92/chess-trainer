import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { TrainingSummary } from '../../domain/training/Training';
import type { Clock, PuzzleCatalog, RandomSource, TrainingRepository } from '../ports/TrainingPorts';
import { NO_FOCUS, RatingWindowSelection, type PuzzleSelectionStrategy, type TrainingFocusSource } from './PuzzleSelection';
import {
  DEFAULT_TRAINING_SETTINGS,
  GetTrainingSummary,
  PickNextPuzzle,
  RecordPuzzleResult,
  StartTraining,
  type RatingChange,
  type TrainingSettings,
} from './TrainingUseCases';
import { WeaknessWeighting } from './WeaknessWeighting';

const NO_FOCUS_SOURCE: TrainingFocusSource = { load: () => Promise.resolve(NO_FOCUS) };

/** Facade: lo que la interfaz necesita del entrenamiento, sin conocer cada caso de uso. */
export interface Training {
  summary(): Promise<TrainingSummary | undefined>;
  start(startingRating: number): Promise<void>;
  nextPuzzle(): Promise<Puzzle | undefined>;
  record(puzzle: Puzzle, solved: boolean): Promise<RatingChange>;
}

export interface TrainingDependencies {
  readonly catalog: PuzzleCatalog;
  readonly repository: TrainingRepository;
  readonly clock: Clock;
  readonly random: RandomSource;
  readonly settings?: TrainingSettings;
  readonly selection?: PuzzleSelectionStrategy;
  /** Lo que conviene entrenar según tus partidas; sin él, solo cuentan tus puzzles. */
  readonly focus?: TrainingFocusSource;
}

export function createTraining(dependencies: TrainingDependencies): Training {
  const { catalog, repository, clock, random } = dependencies;
  const settings = dependencies.settings ?? DEFAULT_TRAINING_SETTINGS;
  const selection = dependencies.selection ?? new RatingWindowSelection(random, undefined, new WeaknessWeighting());
  const summary = new GetTrainingSummary(repository);
  const start = new StartTraining(repository, clock, settings);
  const next = new PickNextPuzzle(catalog, repository, selection, dependencies.focus ?? NO_FOCUS_SOURCE);
  const record = new RecordPuzzleResult(repository, clock, settings);
  return {
    summary: () => summary.execute(),
    start: (startingRating) => start.execute(startingRating),
    nextPuzzle: () => next.execute(),
    record: (puzzle, solved) => record.execute(puzzle, solved),
  };
}
