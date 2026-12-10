import type { Color, Fen, UciMove } from '@chess-trainer/core';

/** Todo lo que el tablero necesita para dibujarse; el presenter lo calcula, el tablero no decide nada. */
export interface BoardState {
  readonly fen: Fen;
  readonly orientation: Color;
  readonly turn: Color;
  readonly check: boolean;
  readonly lastMove?: UciMove;
  /** Jugadas que el usuario puede hacer; vacío deja el tablero bloqueado. */
  readonly legalMoves: readonly UciMove[];
  /** Jugada que se marca con una flecha (por ejemplo, la que hay que aprender). */
  readonly hint?: UciMove;
}

/** Puerto del tablero: lo implementa ChessgroundBoard y, en las pruebas, un doble. */
export interface BoardView {
  render(state: BoardState): void;
  onMove(handler: (move: UciMove) => void): void;
}
