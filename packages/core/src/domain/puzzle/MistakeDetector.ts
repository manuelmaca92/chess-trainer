import type { Score } from '../engine/Score';
import { consecutivePairs } from '../shared/collections';

/** Umbrales en la escala de probabilidad de ganar [-1, 1]. */
export interface MistakeThresholds {
  /** Probabilidad mínima de quien resuelve tras el error (0,4 ≈ +2,3 peones). */
  readonly minWinChancesAfter: number;
  /** Quien resuelve no debía estar ya ganando antes del error (0,2 ≈ +1,1 peones). */
  readonly maxWinChancesBefore: number;
  /** Cuánto debe cambiar la probabilidad por culpa del error. */
  readonly minSwing: number;
}

export interface DetectedMistake {
  /** Índice de la jugada errónea dentro de la partida. */
  readonly ply: number;
  readonly swing: number;
  readonly allowsForcedMate: boolean;
}

type MistakeEffect = Omit<DetectedMistake, 'ply'>;

/** Servicio de dominio puro: encuentra errores comparando la evaluación antes y después de cada jugada. */
export class MistakeDetector {
  constructor(private readonly thresholds: MistakeThresholds) {}

  /**
   * @param scores evaluación de posiciones consecutivas, cada una desde el punto de vista de quien mueve en ella.
   * @param firstPly ply de la partida al que corresponde `scores[0]`.
   */
  detect(scores: readonly Score[], firstPly = 0): DetectedMistake[] {
    return consecutivePairs(scores).flatMap(([moverBefore, solverAfter], offset) => {
      const effect = this.effectOf(moverBefore, solverAfter);
      return effect ? [{ ply: firstPly + offset, ...effect }] : [];
    });
  }

  private effectOf(moverBefore: Score, solverAfter: Score): MistakeEffect | undefined {
    const solverBefore = moverBefore.fromOpponentPerspective();
    const swing = solverAfter.winChances() - solverBefore.winChances();
    if (solverAfter.isForcedMateForSideToMove()) {
      return solverBefore.isForcedMateForSideToMove() ? undefined : { swing, allowsForcedMate: true };
    }
    return this.isDecisive(solverBefore, solverAfter, swing) ? { swing, allowsForcedMate: false } : undefined;
  }

  private isDecisive(solverBefore: Score, solverAfter: Score, swing: number): boolean {
    const { minWinChancesAfter, maxWinChancesBefore, minSwing } = this.thresholds;
    return (
      solverAfter.winChances() >= minWinChancesAfter &&
      solverBefore.winChances() <= maxWinChancesBefore &&
      swing >= minSwing
    );
  }
}
