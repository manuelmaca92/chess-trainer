import {
  oppositeColor,
  toUciMove,
  type ChessPosition,
  type ChessPositionFactory,
  type Color,
  type MoveDetails,
  type PieceKind,
  type UciMove,
} from '../../src/index';

type PieceCounts = Partial<Record<PieceKind, number>>;

export interface ScriptedPositionSpec {
  readonly checkmate?: boolean;
  readonly check?: boolean;
  readonly legalMoves?: readonly string[];
  readonly gameOver?: boolean;
  readonly material?: Partial<Record<Color, PieceCounts>>;
  /** Detalles de jugadas concretas desde esta posición (capturas, jaques, coronaciones). */
  readonly moves?: Readonly<Record<string, Partial<Omit<MoveDetails, 'move'>>>>;
}

/**
 * Doble de prueba de las reglas del ajedrez: cada posición se identifica por el camino de jugadas
 * ("inicio e2e4 e7e5"), así los casos de uso se prueban sin depender de chess.js.
 */
export class ScriptedBoard implements ChessPositionFactory {
  private readonly specs = new Map<string, ScriptedPositionSpec>();

  constructor(
    readonly rootFen = 'inicio',
    readonly rootSide: Color = 'white',
  ) {}

  define(fen: string, spec: ScriptedPositionSpec): this {
    this.specs.set(fen, spec);
    return this;
  }

  specOf(fen: string): ScriptedPositionSpec {
    return this.specs.get(fen) ?? {};
  }

  fromFen(fen: string): ChessPosition {
    return new ScriptedPosition(this, fen);
  }

  root(): ChessPosition {
    return this.fromFen(this.rootFen);
  }
}

export class ScriptedPosition implements ChessPosition {
  constructor(
    private readonly board: ScriptedBoard,
    readonly fen: string,
  ) {}

  get sideToMove(): Color {
    const movesPlayed = this.fen.split(' ').length - this.board.rootFen.split(' ').length;
    return movesPlayed % 2 === 0 ? this.board.rootSide : oppositeColor(this.board.rootSide);
  }

  play(move: UciMove): ChessPosition {
    return new ScriptedPosition(this.board, `${this.fen} ${move}`);
  }

  describe(move: UciMove): MoveDetails {
    const details = this.board.specOf(this.fen).moves?.[move] ?? {};
    return { move, san: move, piece: 'pawn', givesCheck: false, ...details };
  }

  legalMoves(): readonly UciMove[] {
    return (this.board.specOf(this.fen).legalMoves ?? []).map(toUciMove);
  }

  isInCheck(): boolean {
    const spec = this.board.specOf(this.fen);
    return (spec.check ?? false) || (spec.checkmate ?? false);
  }

  isCheckmate(): boolean {
    return this.board.specOf(this.fen).checkmate ?? false;
  }

  isGameOver(): boolean {
    const spec = this.board.specOf(this.fen);
    return (spec.gameOver ?? false) || (spec.checkmate ?? false);
  }

  countPieces(kind: PieceKind, color: Color): number {
    return this.board.specOf(this.fen).material?.[color]?.[kind] ?? 0;
  }
}
