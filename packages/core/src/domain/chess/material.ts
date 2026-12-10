import type { ChessPosition, PieceKind } from './ChessPosition';
import { oppositeColor, type Color } from './Color';

/** Valores clásicos de las piezas, en peones. */
const PIECE_VALUES: Readonly<Record<PieceKind, number>> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

const MATERIAL_PIECES: readonly PieceKind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
const NON_PAWN_PIECES: readonly PieceKind[] = ['knight', 'bishop', 'rook', 'queen'];

export function pieceValue(kind: PieceKind): number {
  return PIECE_VALUES[kind];
}

export function materialOf(position: ChessPosition, color: Color): number {
  return sumValues(position, MATERIAL_PIECES, [color]);
}

/** Material propio menos material rival, en peones. */
export function materialBalance(position: ChessPosition, color: Color): number {
  return materialOf(position, color) - materialOf(position, oppositeColor(color));
}

/** Material sin contar peones, de ambos bandos: sirve para distinguir medio juego de final. */
export function nonPawnMaterial(position: ChessPosition): number {
  return sumValues(position, NON_PAWN_PIECES, ['white', 'black']);
}

function sumValues(position: ChessPosition, kinds: readonly PieceKind[], colors: readonly Color[]): number {
  return colors.reduce(
    (total, color) => total + kinds.reduce((sum, kind) => sum + PIECE_VALUES[kind] * position.countPieces(kind, color), 0),
    0,
  );
}
