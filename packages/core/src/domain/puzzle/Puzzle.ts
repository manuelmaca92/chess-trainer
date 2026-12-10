import type { Fen } from '../chess/Fen';
import type { UciMove } from '../chess/UciMove';
import type { Theme } from './Theme';

export type PuzzleKind = 'mate' | 'advantage';

export interface PuzzleSource {
  readonly gameId: string;
  readonly gameUrl?: string;
  /** Índice (desde 0) de la jugada errónea dentro de la partida. */
  readonly ply: number;
}

/**
 * Formato compatible con la base de puzzles de Lichess:
 * - `fen` es la posición ANTES del error del rival, y `moves[0]` es ese error (la app lo anima);
 * - después alternan solución y respuesta, y siempre termina en una jugada de quien resuelve.
 */
export interface Puzzle {
  readonly id: string;
  readonly fen: Fen;
  readonly moves: readonly UciMove[];
  readonly rating: number;
  readonly themes: readonly Theme[];
  readonly source: PuzzleSource;
}
