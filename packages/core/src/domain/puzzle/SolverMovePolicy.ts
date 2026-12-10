import type { EngineLine } from '../engine/ChessEngine';

/**
 * Estrategia: decide si la mejor jugada del motor sirve como paso único e inequívoco del puzzle.
 * Un buen puzzle no puede tener dos soluciones igual de buenas.
 */
export interface SolverMovePolicy {
  accepts(best: EngineLine, runnerUp: EngineLine | undefined): boolean;
}

/** Puzzles de mate: la jugada debe mantener el mate forzado y ser la única que lo logra. */
export class ForcedMatePolicy implements SolverMovePolicy {
  accepts(best: EngineLine, runnerUp: EngineLine | undefined): boolean {
    if (!best.score.isForcedMateForSideToMove()) {
      return false;
    }
    if (best.score.movesToMate() === 1) {
      return true; // la app acepta cualquier jugada que dé mate
    }
    return runnerUp?.score.isForcedMateForSideToMove() !== true;
  }
}

/** Puzzles de ventaja: la jugada debe seguir ganando y ser claramente mejor que la segunda opción. */
export class DecisiveAdvantagePolicy implements SolverMovePolicy {
  constructor(
    private readonly minWinChances: number,
    private readonly minGapToRunnerUp: number,
  ) {}

  accepts(best: EngineLine, runnerUp: EngineLine | undefined): boolean {
    if (best.score.winChances() < this.minWinChances) {
      return false;
    }
    if (!runnerUp) {
      return true; // jugada única por fuerza
    }
    if (best.score.isForcedMateForSideToMove()) {
      return !runnerUp.score.isForcedMateForSideToMove();
    }
    return best.score.winChances() - runnerUp.score.winChances() >= this.minGapToRunnerUp;
  }
}
