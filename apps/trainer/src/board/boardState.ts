import type { ChessPosition, Color, UciMove } from '@chess-trainer/core';
import type { BoardState } from './BoardView';

export interface BoardStateOptions {
  readonly lastMove?: UciMove;
  /** Si el usuario puede mover; si no, el tablero queda bloqueado (por ejemplo, mientras responde el rival). */
  readonly interactive: boolean;
  readonly hint?: UciMove;
}

/** Traduce una posición del dominio a lo que el tablero necesita para dibujarla. */
export function boardStateOf(position: ChessPosition, orientation: Color, options: BoardStateOptions): BoardState {
  return {
    fen: position.fen,
    orientation,
    turn: position.sideToMove,
    check: position.isInCheck(),
    lastMove: options.lastMove,
    legalMoves: options.interactive ? position.legalMoves() : [],
    hint: options.hint,
  };
}
