/** Exportaciones del dominio de aperturas (fase 3). */
export { OpeningCatalog, choosingColorOf, parentNameOf, type NamedOpening, type OpeningGroup } from './OpeningCatalog';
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
  type DrillAnswer,
  type DrillGrade,
  type DrillMode,
  type DrillOutcome,
  type DrillStep,
} from './LineDrill';
export {
  drillModeOf,
  summarizeRepertoire,
  userKeysOf,
  type ProgressByKey,
  type RepertoireSummary,
} from './RepertoireProgress';
