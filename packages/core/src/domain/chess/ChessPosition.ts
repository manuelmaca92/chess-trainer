import type { Color } from './Color';
import type { Fen } from './Fen';
import type { UciMove } from './UciMove';

export type PieceKind = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

/** Lo que el dominio necesita saber de una jugada concreta. */
export interface MoveDetails {
  readonly move: UciMove;
  readonly san: string;
  readonly piece: PieceKind;
  readonly captured?: PieceKind;
  readonly promotion?: PieceKind;
  readonly givesCheck: boolean;
}

/**
 * Puerto: una posición de ajedrez inmutable.
 * El dominio no implementa las reglas del ajedrez; las aporta un adaptador (por ejemplo, chess.js).
 */
export interface ChessPosition {
  readonly fen: Fen;
  readonly sideToMove: Color;
  /** Devuelve la posición resultante; lanza IllegalMoveError si la jugada no es legal. */
  play(move: UciMove): ChessPosition;
  describe(move: UciMove): MoveDetails;
  /** Jugadas legales en UCI; las coronaciones aparecen una vez por pieza (e7e8q, e7e8r...). */
  legalMoves(): readonly UciMove[];
  isInCheck(): boolean;
  isCheckmate(): boolean;
  isGameOver(): boolean;
  countPieces(kind: PieceKind, color: Color): number;
}

export interface ChessPositionFactory {
  fromFen(fen: Fen): ChessPosition;
}

export class IllegalMoveError extends Error {
  constructor(
    readonly fen: Fen,
    readonly move: string,
    options?: { cause?: unknown },
  ) {
    super(`La jugada ${move} no es legal en la posición ${fen}`, options);
    this.name = 'IllegalMoveError';
  }
}
