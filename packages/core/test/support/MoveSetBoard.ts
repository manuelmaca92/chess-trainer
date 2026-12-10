import {
  IllegalMoveError,
  toUciMove,
  type ChessPosition,
  type ChessPositionFactory,
  type Color,
  type MoveDetails,
  type UciMove,
} from '../../src/index';

/**
 * Doble de prueba para aperturas: una posición es el conjunto de jugadas hechas por cada bando.
 * Así dos órdenes distintos de las mismas jugadas llegan a la misma posición, como en una transposición real.
 * El "FEN" tiene la forma de uno real (posición, turno, enroques, al paso) para que positionKey funcione igual.
 */
export class MoveSetBoard implements ChessPositionFactory {
  static readonly START = '-/- w - - 0 1';

  constructor(readonly illegalMoves: ReadonlySet<string> = new Set()) {}

  fromFen(fen: string): ChessPosition {
    return new MoveSetPosition(this, fen);
  }
}

class MoveSetPosition implements ChessPosition {
  constructor(
    private readonly board: MoveSetBoard,
    readonly fen: string,
  ) {}

  get sideToMove(): Color {
    return this.fen.split(' ')[1] === 'w' ? 'white' : 'black';
  }

  play(move: UciMove): ChessPosition {
    if (this.board.illegalMoves.has(move)) throw new IllegalMoveError(this.fen, move);
    const [placement = '-/-'] = this.fen.split(' ');
    const [white = [], black = []] = placement.split('/').map((side) => (side === '-' ? [] : side.split(',')));
    (this.sideToMove === 'white' ? white : black).push(move);
    const next = this.sideToMove === 'white' ? 'b' : 'w';
    return new MoveSetPosition(this.board, `${format(white)}/${format(black)} ${next} - - 0 1`);
  }

  describe(move: UciMove): MoveDetails {
    return { move, san: move, piece: 'pawn', givesCheck: false };
  }

  legalMoves(): readonly UciMove[] {
    return [];
  }

  isInCheck(): boolean {
    return false;
  }

  isCheckmate(): boolean {
    return false;
  }

  isGameOver(): boolean {
    return false;
  }

  countPieces(): number {
    return 0;
  }
}

function format(moves: string[]): string {
  return moves.length === 0 ? '-' : [...moves].sort().join(',');
}

/** Línea escrita como texto: "d2d4 d7d5 c1f4". */
export function line(text: string): UciMove[] {
  return text.split(' ').map(toUciMove);
}
