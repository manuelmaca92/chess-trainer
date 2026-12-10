import { oppositeColor, type Color } from '../chess/Color';
import type { ChessPosition, ChessPositionFactory } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import type { Puzzle } from '../puzzle/Puzzle';
import { requireAt } from '../shared/collections';

/** `revealed`: se pidió la solución, así que ya no se juega. */
export type PuzzleRunStatus = 'playing' | 'solved' | 'revealed';

export type MoveVerdict =
  | { readonly kind: 'correct'; readonly reply: UciMove }
  | { readonly kind: 'solved' }
  /** No era esa jugada: la posición no cambia y se sigue buscando. `firstMistake` es el error que cuenta para el rating. */
  | { readonly kind: 'wrong'; readonly firstMistake: boolean };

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
 * que dé mate también resuelve el puzzle, y una jugada equivocada no lo termina: la posición se
 * queda igual y se sigue buscando. Para el rating cuenta solo el primer intento: el primer error
 * (o pedir la solución) lo da por fallado aunque después se resuelva.
 */
export class PuzzleRun {
  private state: PuzzleRunStatus = 'playing';
  private nextMoveIndex = 1;
  private current: ChessPosition;
  private mistakes = 0;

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

  /** Si el primer intento ya falló: hubo una jugada equivocada o se pidió la solución. */
  get failed(): boolean {
    return this.mistakes > 0 || this.state === 'revealed';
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
      this.mistakes += 1;
      return { kind: 'wrong', firstMistake: this.mistakes === 1 };
    }
    const reply = requireAt(this.puzzle.moves, this.nextMoveIndex + 1);
    this.current = after.play(reply);
    this.nextMoveIndex += 2;
    return { kind: 'correct', reply };
  }

  /** Las jugadas que faltan desde la posición actual. Pedir la solución cuenta como fallo y termina el intento. */
  revealSolution(): readonly UciMove[] {
    if (this.state === 'solved') return [];
    this.state = 'revealed';
    return this.puzzle.moves.slice(this.nextMoveIndex);
  }

  private isLastSolverMove(): boolean {
    return this.nextMoveIndex === this.puzzle.moves.length - 1;
  }
}
