import type { ChessPositionFactory, UciMove } from '@chess-trainer/core';
import type { BoardState, BoardView } from '../board/BoardView';
import { moveSoundBetween } from './moveSound';
import type { MoveSounds } from './SoundPorts';

/**
 * Decorador del tablero: dibuja igual que el tablero que envuelve y, cuando lo nuevo es una jugada,
 * la hace sonar. Los presenters no cambian: cualquier tablero de la app suena con solo envolverlo.
 */
export class SoundingBoard implements BoardView {
  private shown: BoardState | undefined;

  constructor(
    private readonly board: BoardView,
    private readonly positions: ChessPositionFactory,
    private readonly sounds: MoveSounds,
  ) {}

  render(state: BoardState): void {
    const sound = moveSoundBetween(this.shown, state, this.positions);
    this.shown = state;
    this.board.render(state);
    if (sound !== undefined) this.sounds.play(sound);
  }

  onMove(handler: (move: UciMove) => void): void {
    this.board.onMove(handler);
  }
}
