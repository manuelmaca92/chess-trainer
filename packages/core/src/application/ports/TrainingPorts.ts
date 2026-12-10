import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { PuzzleAttempt, TrainingProfile } from '../../domain/training/Training';

/** De dónde salen los puzzles: el archivo incluido en la app, uno importado, etc. */
export interface PuzzleCatalog {
  load(): Promise<readonly Puzzle[]>;
}

/** Dónde se guarda el progreso del jugador (en el navegador, IndexedDB). */
export interface TrainingRepository {
  loadProfile(): Promise<TrainingProfile | undefined>;
  saveProfile(profile: TrainingProfile): Promise<void>;
  /** Guarda el intento y el perfil actualizado en una sola operación: o se guardan ambos, o ninguno. */
  recordAttempt(attempt: PuzzleAttempt, profile: TrainingProfile): Promise<void>;
  /** Del más antiguo al más reciente. */
  listAttempts(): Promise<readonly PuzzleAttempt[]>;
}

export type { Clock } from './Clock';

/** Fuente de azar inyectable para que la selección de puzzles sea reproducible en las pruebas. */
export interface RandomSource {
  /** Número en [0, 1). */
  next(): number;
}
