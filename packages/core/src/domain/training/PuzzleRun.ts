import { oppositeColor, type Color } from '../chess/Color';
import type { ChessPosition, ChessPositionFactory } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import type { Puzzle } from '../puzzle/Puzzle';
import { requireAt } from '../shared/collections';

export type PuzzleRunStatus = 'playing' | 'solved' | 'failed';

export type MoveVerdict =
  | { readonly kind: 'correct'; readonly reply: UciMove }
  | { readonly kind: 'solved' }
  | { readonly kind: 'failed'; readonly expected: UciMove };

export class InvalidPuzzleError extends Error {
  constructor(
    readonly puzzleId: string,
    reason: string,
  ) {
    super(`El puzzle ${puzzleId} no es válido: ${reason}`);
    this.name = 'InvalidPuzzleError';
  }
}

export class PuzzleFinishedError extends Error {
  constructor(readonly puzzleId: string) {
    super(`El puzzle ${puzzleId} ya terminó`);
    this.name = 'PuzzleFinishedError';
  }
}

/**
 * Un intento de resolver un puzzle. El rival comete el error (`moves[0]`) y quien resuelve debe
 * encontrar cada jugada de la solución; el rival responde solo. Como en Lichess, cualquier jugada
 * que dé mate también resuelve el puzzle, y la primera jugada equivocada lo da por fallado.
 */
export class PuzzleRun {
  private state: PuzzleRunStatus = 'playing';
  private nextMoveIndex = 1;
  private current: ChessPosition;

  private constructor(
    readonly puzzle: Puzzle,
    readonly initialPosition: ChessPosition,
  ) {
    this.current = initialPosition.play(this.setupMove);
  }

  static start(puzzle: Puzzle, positions: ChessPositionFactory): PuzzleRun {
    if (puzzle.moves.length < 2 || puzzle.moves.length % 2 !== 0) {
      throw new InvalidPuzzleError(puzzle.id, 'debe tener el error del rival y terminar en una jugada de quien resuelve');
    }
    return new PuzzleRun(puzzle, positions.fromFen(puzzle.fen));
  }

  /** El error del rival que deja el puzzle planteado. */
  get setupMove(): UciMove {
    return requireAt(this.puzzle.moves, 0);
  }

  get solverColor(): Color {
    return oppositeColor(this.initialPosition.sideToMove);
  }

  get position(): ChessPosition {
    return this.current;
  }

  get status(): PuzzleRunStatus {
    return this.state;
  }

  play(move: UciMove): MoveVerdict {
    if (this.state !== 'playing') throw new PuzzleFinishedError(this.puzzle.id);
    const expected = requireAt(this.puzzle.moves, this.nextMoveIndex);
    const after = this.current.play(move);
    if (after.isCheckmate() || (move === expected && this.isLastSolverMove())) {
      this.current = after;
      this.state = 'solved';
      return { kind: 'solved' };
    }
    if (move !== expected) {
      this.state = 'failed';
      return { kind: 'failed', expected };
    }
    const reply = requireAt(this.puzzle.moves, this.nextMoveIndex + 1);
    this.current = after.play(reply);
    this.nextMoveIndex += 2;
    return { kind: 'correct', reply };
  }

  /** Las jugadas que faltan desde la posición actual. Pedir la solución cuenta como fallo. */
  revealSolution(): readonly UciMove[] {
    if (this.state === 'playing') this.state = 'failed';
    return this.state === 'solved' ? [] : this.puzzle.moves.slice(this.nextMoveIndex);
  }

  private isLastSolverMove(): boolean {
    return this.nextMoveIndex === this.puzzle.moves.length - 1;
  }
}
