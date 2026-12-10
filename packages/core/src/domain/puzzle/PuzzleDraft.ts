import type { ChessPosition, MoveDetails } from '../chess/ChessPosition';
import type { Color } from '../chess/Color';
import type { GameRecord } from '../chess/GameRecord';
import type { UciMove } from '../chess/UciMove';
import { evenIndexed, requireAt } from '../shared/collections';
import type { PuzzleKind } from './Puzzle';

/** Un error de la partida que podría convertirse en puzzle. */
export interface MistakeCandidate {
  readonly game: GameRecord;
  readonly ply: number;
  readonly mistake: UciMove;
  /** Posición donde se cometió el error (será el FEN del puzzle). */
  readonly positionBefore: ChessPosition;
  /** Posición tras el error: aquí empieza a jugar quien resuelve. */
  readonly positionAfter: ChessPosition;
}

/** La línea verificada por el motor a partir de `positionAfter`. */
export interface PuzzleSolution {
  readonly kind: PuzzleKind;
  /** Solución, respuesta, solución... Siempre termina en una jugada de quien resuelve. */
  readonly moves: readonly UciMove[];
  /** positions[0] es la posición inicial de quien resuelve; positions[i + 1] sigue a moves[i]. */
  readonly positions: readonly ChessPosition[];
  /** Posición tras la mejor respuesta rival a la última jugada: el material ya "asentado". */
  readonly settledPosition: ChessPosition;
  readonly finalWinChances: number;
  readonly firstMoveStableFromDepth: number;
}

/** Candidato + solución: todo lo necesario para filtrar, etiquetar y valorar un puzzle. */
export interface PuzzleDraft {
  readonly candidate: MistakeCandidate;
  readonly solution: PuzzleSolution;
}

export function solverColorOf(draft: PuzzleDraft): Color {
  return draft.candidate.positionAfter.sideToMove;
}

export function solverMovesOf(solution: PuzzleSolution): UciMove[] {
  return evenIndexed(solution.moves);
}

export function solverMoveDetailsOf(solution: PuzzleSolution): MoveDetails[] {
  return solution.moves.flatMap((move, index) =>
    index % 2 === 0 ? [requireAt(solution.positions, index).describe(move)] : [],
  );
}
