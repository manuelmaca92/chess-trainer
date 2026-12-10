import {
  IllegalMoveError,
  originSquare,
  destinationSquare,
  promotionLetter,
  toUciMove,
  type ChessPosition,
  type ChessPositionFactory,
  type Color,
  type Fen,
  type MoveDetails,
  type PieceKind,
  type UciMove,
} from '@chess-trainer/core';
import { Chess, type Move, type PieceSymbol } from 'chess.js';

const PIECE_KINDS: Readonly<Record<PieceSymbol, PieceKind>> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_SYMBOLS: Readonly<Record<PieceKind, PieceSymbol>> = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
};

/** Adaptador del puerto ChessPosition sobre chess.js. Inmutable: cada jugada crea una posición nueva. */
export class ChessJsPosition implements ChessPosition {
  private readonly board: Chess;

  constructor(fen: Fen) {
    this.board = new Chess(fen);
  }

  get fen(): Fen {
    return this.board.fen();
  }

  get sideToMove(): Color {
    return this.board.turn() === 'w' ? 'white' : 'black';
  }

  play(move: UciMove): ChessPosition {
    return new ChessJsPosition(this.apply(move).after);
  }

  describe(move: UciMove): MoveDetails {
    const applied = this.apply(move);
    return {
      move,
      san: applied.san,
      piece: PIECE_KINDS[applied.piece],
      captured: applied.captured === undefined ? undefined : PIECE_KINDS[applied.captured],
      promotion: applied.promotion === undefined ? undefined : PIECE_KINDS[applied.promotion],
      givesCheck: /[+#]$/.test(applied.san),
    };
  }

  legalMoves(): readonly UciMove[] {
    return this.board.moves({ verbose: true }).map((move) => toUciMove(move.lan));
  }

  isInCheck(): boolean {
    return this.board.inCheck();
  }

  isCheckmate(): boolean {
    return this.board.isCheckmate();
  }

  isGameOver(): boolean {
    return this.board.isGameOver();
  }

  countPieces(kind: PieceKind, color: Color): number {
    const symbol = PIECE_SYMBOLS[kind];
    const colorCode = color === 'white' ? 'w' : 'b';
    return this.board
      .board()
      .flat()
      .filter((square) => square?.type === symbol && square.color === colorCode).length;
  }

  private apply(move: UciMove): Move {
    const copy = new Chess(this.board.fen());
    try {
      return copy.move({
        from: originSquare(move),
        to: destinationSquare(move),
        promotion: promotionLetter(move) || undefined,
      });
    } catch (error) {
      throw new IllegalMoveError(this.fen, move, { cause: error });
    }
  }
}

export class ChessJsPositionFactory implements ChessPositionFactory {
  fromFen(fen: Fen): ChessPosition {
    return new ChessJsPosition(fen);
  }
}
