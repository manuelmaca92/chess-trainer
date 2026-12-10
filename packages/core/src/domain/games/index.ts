/** Exportaciones del dominio de tus partidas (fase 4). */
export {
  TIME_CLASSES,
  timePressureThreshold,
  toGameRecord,
  type GameEnding,
  type GameResult,
  type OpeningLabel,
  type PlayerGame,
  type TimeClass,
  type TimeControl,
} from './PlayerGame';
export {
  DEFAULT_ASSESSMENT_SETTINGS,
  assessUserMoves,
  isSeriousError,
  type AssessmentSettings,
  type GameAnalysis,
  type JudgementThresholds,
  type MoveAssessment,
  type MoveJudgement,
  type PositionEvaluation,
} from './MoveAssessment';
export { EMPTY_TALLY, rateOf, scoreOf, withResult, type ResultTally } from './ResultTally';
export {
  GameStatisticsBuilder,
  type ClockStats,
  type CostlyMistake,
  type DeviationStats,
  type GameStatistics,
  type OpeningStats,
  type PhaseStats,
  type TimeClassStats,
} from './GameStatistics';
export {
  DEFAULT_FINDING_RULES,
  LostOnTimeRule,
  RepertoireDeviationRule,
  ThrownAdvantagesRule,
  TimePressureRule,
  WeakOpeningRule,
  WeakPhaseRule,
  diagnose,
  type Finding,
  type FindingRule,
  type WeaknessProfile,
} from './WeaknessFindings';
export {
  findRepertoireDeviation,
  type DeviationCandidate,
  type RepertoireDeviation,
} from '../openings/RepertoireDeviation';
