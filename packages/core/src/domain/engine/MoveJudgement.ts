import type { Score } from './Score';

/** Cómo de buena fue una jugada según el motor, con las categorías de Lichess. */
export type MoveJudgement = 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** Caída mínima de la probabilidad de ganar (escala [-1, 1]) para cada calificación, como en Lichess. */
export interface JudgementThresholds {
  readonly inaccuracy: number;
  readonly mistake: number;
  readonly blunder: number;
}

export const DEFAULT_JUDGEMENT_THRESHOLDS: JudgementThresholds = { inaccuracy: 0.1, mistake: 0.2, blunder: 0.3 };

/** De la mejor a la peor. */
export const MOVE_JUDGEMENTS: readonly MoveJudgement[] = ['good', 'inaccuracy', 'mistake', 'blunder'];

/**
 * Cuánto bajó la probabilidad de ganar de quien hizo la jugada (0 si no bajó). `before` es la evaluación
 * antes de jugar, desde quien mueve; `after`, la de después, desde quien mueve entonces (el rival).
 */
export function winChancesLost(before: Score, after: Score): number {
  return Math.max(0, before.winChances() - after.fromOpponentPerspective().winChances());
}

export function judgementOf(loss: number, thresholds: JudgementThresholds = DEFAULT_JUDGEMENT_THRESHOLDS): MoveJudgement {
  if (loss >= thresholds.blunder) return 'blunder';
  if (loss >= thresholds.mistake) return 'mistake';
  return loss >= thresholds.inaccuracy ? 'inaccuracy' : 'good';
}

/** true si `judgement` es `minimum` o peor. */
export function isAtLeast(judgement: MoveJudgement, minimum: MoveJudgement): boolean {
  return MOVE_JUDGEMENTS.indexOf(judgement) >= MOVE_JUDGEMENTS.indexOf(minimum);
}
