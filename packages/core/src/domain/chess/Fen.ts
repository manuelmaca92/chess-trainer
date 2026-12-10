import type { Color } from './Color';

/** Posición en notación Forsyth–Edwards (FEN). */
export type Fen = string;

/** Bando al que le toca mover, según el segundo campo del FEN. */
export function sideToMoveOf(fen: Fen): Color {
  return fen.trim().split(/\s+/)[1] === 'b' ? 'black' : 'white';
}
