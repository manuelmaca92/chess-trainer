import { clamp, roundToMultiple } from '../shared/numbers';
import { solverMovesOf, type PuzzleDraft } from './PuzzleDraft';
import type { Theme } from './Theme';

/** Estrategia para dar un rating inicial a un puzzle nuevo. */
export interface DifficultyEstimator {
  estimate(draft: PuzzleDraft, themes: readonly Theme[]): number;
}

export interface DifficultyWeights {
  readonly base: number;
  readonly perExtraSolverMove: number;
  readonly perStableDepth: number;
  readonly quietMoveBonus: number;
  readonly sacrificeBonus: number;
  readonly minRating: number;
  readonly maxRating: number;
}

export const DEFAULT_DIFFICULTY_WEIGHTS: DifficultyWeights = {
  base: 700,
  perExtraSolverMove: 150,
  perStableDepth: 30,
  quietMoveBonus: 150,
  sacrificeBonus: 150,
  minRating: 400,
  maxRating: 2800,
};

/**
 * Estimación inicial y transparente: más jugadas, más profundidad para verla, jugadas tranquilas
 * y sacrificios suben el rating. Solo es un punto de partida: en la fase 2 el rating real de cada
 * puzzle se ajustará con Glicko-2 según los aciertos de quienes lo resuelvan.
 */
export class HeuristicDifficultyEstimator implements DifficultyEstimator {
  constructor(private readonly weights: DifficultyWeights = DEFAULT_DIFFICULTY_WEIGHTS) {}

  estimate(draft: PuzzleDraft, themes: readonly Theme[]): number {
    const weights = this.weights;
    const extraSolverMoves = solverMovesOf(draft.solution).length - 1;
    const rating =
      weights.base +
      weights.perExtraSolverMove * extraSolverMoves +
      weights.perStableDepth * draft.solution.firstMoveStableFromDepth +
      this.bonusFor(themes, 'quietMove', weights.quietMoveBonus) +
      this.bonusFor(themes, 'sacrifice', weights.sacrificeBonus);
    return clamp(roundToMultiple(rating, 10), weights.minRating, weights.maxRating);
  }

  private bonusFor(themes: readonly Theme[], theme: Theme, bonus: number): number {
    return themes.includes(theme) ? bonus : 0;
  }
}
