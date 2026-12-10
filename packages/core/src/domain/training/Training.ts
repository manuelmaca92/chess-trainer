import type { Theme } from '../puzzle/Theme';
import type { Glicko2Rating } from '../rating/Glicko2';

/** Un intento de puzzle tal como queda en el historial. */
export interface PuzzleAttempt {
  readonly puzzleId: string;
  readonly solved: boolean;
  /** Como en Lichess, solo el primer intento de cada puzzle mueve el rating. */
  readonly rated: boolean;
  /** Fecha y hora en ISO 8601. */
  readonly attemptedAt: string;
  readonly puzzleRating: number;
  /** Se guardan para construir más adelante el perfil de debilidades por tema. */
  readonly themes: readonly Theme[];
  readonly ratingBefore: number;
  readonly ratingAfter: number;
}

export interface TrainingProfile {
  readonly rating: Glicko2Rating;
  readonly createdAt: string;
}

export interface TrainingSummary {
  readonly rating: number;
  readonly deviation: number;
  /** El rating todavía es poco fiable (Lichess lo marca con "?"). */
  readonly provisional: boolean;
  readonly attempts: number;
  readonly solved: number;
  /** Puzzles resueltos seguidos, contando desde el más reciente. */
  readonly streak: number;
}

/** Lichess considera provisional un rating de puzzles con desviación mayor que 110. */
const PROVISIONAL_DEVIATION = 110;

/** Resume el progreso; los intentos van del más antiguo al más reciente. */
export function summarizeTraining(profile: TrainingProfile, attempts: readonly PuzzleAttempt[]): TrainingSummary {
  const lastFailure = attempts.findLastIndex((attempt) => !attempt.solved);
  return {
    rating: Math.round(profile.rating.rating),
    deviation: Math.round(profile.rating.deviation),
    provisional: profile.rating.deviation > PROVISIONAL_DEVIATION,
    attempts: attempts.length,
    solved: attempts.filter((attempt) => attempt.solved).length,
    streak: attempts.length - lastFailure - 1,
  };
}
