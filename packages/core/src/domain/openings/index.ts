/** Exportaciones del dominio de aperturas (fase 3). */
export { OpeningCatalog, choosingColorOf, parentNameOf, type NamedOpening, type OpeningGroup } from './OpeningCatalog';
export { OpeningAnalysis, catalogPositions, type AnalyzedPosition, type CatalogPosition } from './OpeningAnalysis';
export { DEFAULT_ENRICHMENT_SETTINGS, enrichRepertoire, type EnrichmentSettings } from './LineEnrichment';
export { lineInsightOf, type LineInsight } from './LineInsight';
export {
  STANDARD_START_FEN,
  positionKey,
  repertoireIdOf,
  type Repertoire,
  type RepertoireDraft,
  type RepertoireLine,
} from './Repertoire';
export {
  InvalidRepertoireError,
  RepertoireBook,
  userKeysOf,
  type BookLine,
  type LinePly,
  type RepertoireConflict,
} from './RepertoireBook';
export {
  DEFAULT_REVIEW_INTERVALS_HOURS,
  IntervalLadderScheduler,
  isDue,
  type CardProgress,
  type ReviewGrade,
  type ReviewSchedule,
  type ReviewScheduler,
} from './SpacedRepetition';
export {
  DrillStepError,
  LineDrill,
  type AskMode,
  type DrillAnswer,
  type DrillGrade,
  type DrillMode,
  type DrillOutcome,
  type DrillStep,
} from './LineDrill';
export {
  drillModeOf,
  examModeOf,
  summarizeRepertoire,
  type ProgressByKey,
  type RepertoireSummary,
} from './RepertoireProgress';
export {
  DEFAULT_MASTERY_THRESHOLDS,
  MASTERY_LEVELS,
  countLevels,
  lineLevel,
  moveLevel,
  playedFromMemory,
  reportLine,
  type LevelCounts,
  type LineReport,
  type MasteryLevel,
  type MasteryThresholds,
} from './LineMastery';
