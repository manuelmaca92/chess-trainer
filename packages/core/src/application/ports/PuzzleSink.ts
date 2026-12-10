import type { Puzzle } from '../../domain/puzzle/Puzzle';

/**
 * Puerto de salida de puzzles: un archivo JSON hoy, IndexedDB en la PWA mañana.
 * Quien crea el destino es responsable de cerrarlo.
 */
export interface PuzzleSink {
  save(puzzle: Puzzle): Promise<void>;
}
