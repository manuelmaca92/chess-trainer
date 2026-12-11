// Dominio: ajedrez
export type { Color } from './domain/chess/Color';
export { oppositeColor } from './domain/chess/Color';
export { sideToMoveOf, type Fen } from './domain/chess/Fen';
export { DEFAULT_GAME_PHASE_LIMITS, GAME_PHASES, gamePhaseOf, type GamePhase, type GamePhaseLimits } from './domain/chess/GamePhase';
export type { UciMove } from './domain/chess/UciMove';
export { InvalidUciMoveError, destinationSquare, isUciMove, originSquare, promotionLetter, toUciMove } from './domain/chess/UciMove';
export type { ChessPosition, ChessPositionFactory, MoveDetails, PieceKind } from './domain/chess/ChessPosition';
export { IllegalMoveError } from './domain/chess/ChessPosition';
export type { GameRecord } from './domain/chess/GameRecord';
export { materialBalance, materialOf, nonPawnMaterial, pieceValue } from './domain/chess/material';

// Dominio: motor
export { AnalysisLimit } from './domain/engine/AnalysisLimit';
export type { AnalysisRequest, ChessEngine, EngineAnalysis, EngineLine, SearchWatcher } from './domain/engine/ChessEngine';
export { Score, type ScoreRecord } from './domain/engine/Score';
export {
  DEFAULT_JUDGEMENT_THRESHOLDS,
  MOVE_JUDGEMENTS,
  isAtLeast,
  judgementOf,
  winChancesLost,
} from './domain/engine/MoveJudgement';

// Dominio: puzzles
export type { Puzzle, PuzzleKind, PuzzleSource } from './domain/puzzle/Puzzle';
export type { MistakeCandidate, PuzzleDraft, PuzzleSolution } from './domain/puzzle/PuzzleDraft';
export { solverColorOf, solverMoveDetailsOf, solverMovesOf } from './domain/puzzle/PuzzleDraft';
export { THEMES, mateInTheme, type Theme } from './domain/puzzle/Theme';
export { MistakeDetector, type DetectedMistake, type MistakeThresholds } from './domain/puzzle/MistakeDetector';
export { DecisiveAdvantagePolicy, ForcedMatePolicy, type SolverMovePolicy } from './domain/puzzle/SolverMovePolicy';
export {
  ConvertsAdvantageSpecification,
  NotTrivialRecaptureSpecification,
  firstUnsatisfied,
  type PuzzleSpecification,
} from './domain/puzzle/PuzzleSpecification';
export {
  DEFAULT_DIFFICULTY_WEIGHTS,
  HeuristicDifficultyEstimator,
  type DifficultyEstimator,
  type DifficultyWeights,
} from './domain/puzzle/DifficultyEstimator';
export { PuzzleFactory } from './domain/puzzle/PuzzleFactory';
export { CompositeThemeDetector, type ThemeDetector } from './domain/puzzle/themes/ThemeDetector';
export { createDefaultThemeDetector } from './domain/puzzle/themes/defaultThemeDetector';

// Dominio: rating y entrenamiento
export {
  DEFAULT_GLICKO2_SETTINGS,
  Glicko2Calculator,
  type Glicko2Rating,
  type Glicko2Settings,
  type RatedOpponent,
  type RatedResult,
} from './domain/rating/Glicko2';
export {
  InvalidPuzzleError,
  PuzzleFinishedError,
  PuzzleRun,
  type MoveVerdict,
  type PuzzleRunStatus,
} from './domain/training/PuzzleRun';
export { summarizeTraining, type PuzzleAttempt, type TrainingProfile, type TrainingSummary } from './domain/training/Training';

// Dominio: aperturas (fase 3)
export * from './domain/openings/index';

// Dominio: tus partidas (fase 4)
export * from './domain/games/index';

// Dominio: utilidades compartidas
export { failure, success, type Result } from './domain/shared/Result';
export { createStableId } from './domain/shared/stableId';

// Aplicación: puertos
export type { GameSource } from './application/ports/GameSource';
export type { PuzzleSink } from './application/ports/PuzzleSink';
export type { GenerationObserver, GenerationSummary } from './application/ports/GenerationObserver';
export {
  NEVER_CANCELLED,
  OperationCancelledError,
  throwIfCancelled,
  type CancellationToken,
} from './application/ports/CancellationToken';

export type { Clock } from './application/ports/Clock';
export type { EngineLauncher } from './application/ports/EnginePorts';
export type { PuzzleCatalog, RandomSource, TrainingRepository } from './application/ports/TrainingPorts';
export {
  PlayerNotFoundError,
  type AnalysisObserver,
  type GameAccount,
  type GameArchive,
  type GameRepository,
  type RecentGamesRequest,
} from './application/ports/GamesPorts';
export type {
  LibraryEntry,
  OpeningAnalysisSource,
  OpeningCatalogSource,
  ParsedRepertoire,
  RepertoireLibrary,
  RepertoireParser,
  RepertoireRepository,
  ReviewRepository,
} from './application/ports/OpeningsPorts';

// Aplicación: entrenamiento (fase 2)
export {
  NO_FOCUS,
  RatingWindowSelection,
  UNIFORM_WEIGHTING,
  type PuzzleSelectionStrategy,
  type PuzzleWeighting,
  type SelectionContext,
  type TrainingFocus,
  type TrainingFocusSource,
} from './application/training/PuzzleSelection';
export { DEFAULT_WEAKNESS_WEIGHTS, WeaknessWeighting, type WeaknessWeights } from './application/training/WeaknessWeighting';
export { CompositePuzzleCatalog } from './application/training/CompositePuzzleCatalog';
export {
  DEFAULT_TRAINING_SETTINGS,
  GetTrainingSummary,
  PickNextPuzzle,
  RecordPuzzleResult,
  StartTraining,
  TrainingNotStartedError,
  type RatingChange,
  type TrainingSettings,
} from './application/training/TrainingUseCases';
export { createTraining, type Training, type TrainingDependencies } from './application/training/createTraining';

// Aplicación: aperturas (fase 3)
export { DueFirstLineSelection, type LineSelectionContext, type LineSelectionStrategy } from './application/openings/LineSelection';
export { RepertoireBooks, RepertoireNotFoundError } from './application/openings/RepertoireBooks';
export { CatalogAnalysis } from './application/openings/CatalogAnalysis';
export { CatalogOpenings, OpeningNotFoundError } from './application/openings/CatalogOpenings';
export {
  AnalyzeOpeningCatalog,
  DEFAULT_CATALOG_ANALYSIS_SETTINGS,
  type CatalogAnalysisObserver,
  type CatalogAnalysisProgress,
  type CatalogAnalysisRequest,
  type CatalogAnalysisSettings,
} from './application/openings/AnalyzeOpeningCatalog';
export {
  AddFromLibrary,
  DEFAULT_OPENINGS_SETTINGS,
  EmptyRepertoireError,
  ImportRepertoire,
  ListRepertoires,
  RemoveRepertoire,
  RepertoireSaver,
  type ImportOptions,
  type ImportResult,
  type OpeningsContext,
  type OpeningsSettings,
} from './application/openings/OpeningsUseCases';
export {
  ChooseNextLine,
  LineNotFoundError,
  ListLines,
  RecordLineResults,
  StartLineExam,
  type LineAssignment,
  type LineOverview,
  type LineRecord,
  type NextLineOptions,
  type RepertoireLines,
} from './application/openings/LinePractice';
export { createOpeningsTrainer, type OpeningsDependencies, type OpeningsTrainer } from './application/openings/createOpeningsTrainer';

// Aplicación: tus partidas (fase 4)
export * from './application/games/index';

// Aplicación: catálogos de puzzles de otras fuentes
export {
  DEFAULT_SAMPLE_SETTINGS,
  PuzzleSampler,
  type PuzzleCandidate,
  type SampleSettings,
} from './application/puzzle-catalog/PuzzleSampler';

// Aplicación: análisis con el motor
export { GameEvaluator, type EvaluatedPosition } from './application/analysis/GameEvaluator';
export {
  DEFAULT_LIVE_EVALUATION_SETTINGS,
  LiveEvaluation,
  type LiveEvaluationSettings,
  type LiveScore,
  type LiveScoreListener,
} from './application/analysis/LiveEvaluation';

// Aplicación: generación de puzzles
export {
  DEFAULT_GENERATOR_SETTINGS,
  type GeneratorSettings,
  type ScanSettings,
  type SolveSettings,
} from './application/puzzle-generation/GeneratorSettings';
export { ScanGameForMistakes } from './application/puzzle-generation/ScanGameForMistakes';
export {
  BuildPuzzleSolution,
  type SolutionRejection,
  type SolverMovePolicies,
} from './application/puzzle-generation/BuildPuzzleSolution';
export {
  GeneratePuzzles,
  type MistakeScanner,
  type PuzzleGenerationServices,
  type SolutionBuilder,
} from './application/puzzle-generation/GeneratePuzzles';
export type { GenerationLimits, GenerationRequest } from './application/puzzle-generation/GenerationRun';
export { createPuzzleCrafter, createPuzzleGenerator } from './application/puzzle-generation/createPuzzleGenerator';
export { PuzzleCrafter, type PuzzleCraftingServices } from './application/puzzle-generation/PuzzleCrafter';

// Aplicación: prueba de rendimiento (fase 0)
export { BENCHMARK_POSITIONS, type BenchmarkPosition } from './application/benchmark/BenchmarkPositions';
export {
  DEFAULT_BENCHMARK_SETTINGS,
  RunEngineBenchmark,
  type BenchmarkMeasurement,
  type BenchmarkReport,
  type BenchmarkSettings,
  type MeasurementListener,
  type WorkloadEstimate,
} from './application/benchmark/RunEngineBenchmark';
