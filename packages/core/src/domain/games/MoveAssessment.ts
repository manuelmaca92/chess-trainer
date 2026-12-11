import { oppositeColor, type Color } from '../chess/Color';
import { sideToMoveOf } from '../chess/Fen';
import { DEFAULT_GAME_PHASE_LIMITS, gamePhaseOf, type GamePhase, type GamePhaseLimits } from '../chess/GamePhase';
import type { UciMove } from '../chess/UciMove';
import {
  DEFAULT_JUDGEMENT_THRESHOLDS,
  judgementOf,
  winChancesLost,
  type JudgementThresholds,
  type MoveJudgement,
} from '../engine/MoveJudgement';
import { Score, type ScoreRecord } from '../engine/Score';
import { timePressureThreshold, type PlayerGame } from './PlayerGame';

/** Lo que el motor dijo de una posición de la partida. */
export interface PositionEvaluation {
  /** Desde el punto de vista de quien mueve en esa posición. */
  readonly score: ScoreRecord;
  readonly bestMove?: UciMove;
  /** Material sin peones de ambos bandos: decide si la posición ya es un final. */
  readonly material: number;
}

/** El análisis guardado de una partida: una evaluación por posición (la inicial y tras cada jugada). */
export interface GameAnalysis {
  readonly gameId: string;
  readonly analyzedAt: string;
  readonly evaluations: readonly PositionEvaluation[];
  /** Puzzles que salieron de esta partida. */
  readonly puzzleIds: readonly string[];
}

export type { JudgementThresholds, MoveJudgement };

export interface AssessmentSettings {
  readonly judgements: JudgementThresholds;
  readonly phases: GamePhaseLimits;
  /** Con esta probabilidad de ganar o más, la posición ya estaba ganada. */
  readonly winningChances: number;
}

export const DEFAULT_ASSESSMENT_SETTINGS: AssessmentSettings = {
  judgements: DEFAULT_JUDGEMENT_THRESHOLDS,
  phases: DEFAULT_GAME_PHASE_LIMITS,
  winningChances: 0.5,
};

/** Una jugada tuya, calificada. */
export interface MoveAssessment {
  readonly ply: number;
  readonly move: UciMove;
  readonly bestMove?: UciMove;
  readonly judgement: MoveJudgement;
  /** Cuánto bajó tu probabilidad de ganar con la jugada (0 si no bajó). */
  readonly loss: number;
  readonly phase: GamePhase;
  readonly secondsLeft?: number;
  readonly underTimePressure: boolean;
  readonly wasWinning: boolean;
}

export function isSeriousError(assessment: MoveAssessment): boolean {
  return assessment.judgement === 'mistake' || assessment.judgement === 'blunder';
}

/** Califica cada jugada tuya comparando la evaluación antes y después de jugarla. */
export function assessUserMoves(
  game: PlayerGame,
  analysis: GameAnalysis,
  settings: AssessmentSettings = DEFAULT_ASSESSMENT_SETTINGS,
): MoveAssessment[] {
  const firstMover = sideToMoveOf(game.initialFen);
  return game.moves.flatMap((move, ply) => {
    const before = analysis.evaluations[ply];
    const after = analysis.evaluations[ply + 1];
    if (moverAt(ply, firstMover) !== game.userColor || before === undefined || after === undefined) return [];
    return [assess(game, { ply, move, before, after }, settings)];
  });
}

interface PlayedMove {
  readonly ply: number;
  readonly move: UciMove;
  readonly before: PositionEvaluation;
  readonly after: PositionEvaluation;
}

function assess(game: PlayerGame, played: PlayedMove, settings: AssessmentSettings): MoveAssessment {
  const { ply, move, before, after } = played;
  const scoreBefore = Score.fromRecord(before.score);
  const loss = winChancesLost(scoreBefore, Score.fromRecord(after.score));
  const secondsLeft = game.clocks[ply];
  return {
    ply,
    move,
    bestMove: before.bestMove,
    judgement: judgementOf(loss, settings.judgements),
    loss,
    phase: gamePhaseOf(ply, before.material, settings.phases),
    secondsLeft,
    underTimePressure: isUnderPressure(game, secondsLeft),
    wasWinning: scoreBefore.winChances() >= settings.winningChances,
  };
}

function isUnderPressure(game: PlayerGame, secondsLeft: number | undefined): boolean {
  if (secondsLeft === undefined || game.timeControl === undefined) return false;
  return secondsLeft < timePressureThreshold(game.timeControl);
}

function moverAt(ply: number, firstMover: Color): Color {
  return ply % 2 === 0 ? firstMover : oppositeColor(firstMover);
}
