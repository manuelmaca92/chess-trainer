import type { ChessPosition } from '../../domain/chess/ChessPosition';
import type { UciMove } from '../../domain/chess/UciMove';
import { lastOf } from '../../domain/shared/collections';

interface PendingDefence {
  readonly move: UciMove;
  readonly position: ChessPosition;
}

/**
 * Builder de la línea de solución. La respuesta del rival queda "pendiente" y solo se confirma
 * cuando llega otra jugada única de quien resuelve: así el puzzle siempre termina en su jugada.
 */
export class SolutionWalk {
  private readonly moves: UciMove[] = [];
  private readonly positions: ChessPosition[];
  private pendingDefence: PendingDefence | undefined;
  private lastWinChances = 0;

  constructor(start: ChessPosition) {
    this.positions = [start];
  }

  get solverMoveCount(): number {
    return Math.ceil(this.moves.length / 2);
  }

  /** Última posición confirmada de la línea. */
  get lastPosition(): ChessPosition {
    return lastOf(this.positions);
  }

  /** Posición desde la que se sigue analizando (incluye la defensa pendiente). */
  get frontier(): ChessPosition {
    return this.pendingDefence?.position ?? this.lastPosition;
  }

  get finalWinChances(): number {
    return this.lastWinChances;
  }

  addSolverMove(move: UciMove, winChances: number): void {
    if (this.pendingDefence) {
      this.append(this.pendingDefence.move, this.pendingDefence.position);
      this.pendingDefence = undefined;
    }
    this.append(move, this.lastPosition.play(move));
    this.lastWinChances = winChances;
  }

  proposeDefence(move: UciMove): void {
    this.pendingDefence = { move, position: this.lastPosition.play(move) };
  }

  confirmedMoves(): UciMove[] {
    return [...this.moves];
  }

  confirmedPositions(): ChessPosition[] {
    return [...this.positions];
  }

  private append(move: UciMove, position: ChessPosition): void {
    this.moves.push(move);
    this.positions.push(position);
  }
}
