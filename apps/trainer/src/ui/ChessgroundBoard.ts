import { destinationSquare, originSquare, type UciMove } from '@chess-trainer/core';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import type { BoardState, BoardView } from '../board/BoardView';
import type { PromotionPicker } from './PromotionPicker';

/** Adaptador del puerto BoardView sobre chessground, el tablero de Lichess (táctil, con arrastre). */
export class ChessgroundBoard implements BoardView {
  private readonly ground: Api;
  private current: BoardState | undefined;
  private moveHandler: (move: UciMove) => void = () => undefined;

  constructor(
    container: HTMLElement,
    private readonly promotions: PromotionPicker,
  ) {
    this.ground = Chessground(container, {
      animation: { enabled: true, duration: 250 },
      highlight: { lastMove: true, check: true },
      premovable: { enabled: false },
      movable: {
        free: false,
        showDests: true,
        events: { after: (origin, destination) => void this.completeMove(origin, destination) },
      },
    });
    this.refreshBoundsOnTouch(container);
  }

  onMove(handler: (move: UciMove) => void): void {
    this.moveHandler = handler;
  }

  render(state: BoardState): void {
    this.current = state;
    this.ground.set({
      fen: state.fen,
      orientation: state.orientation,
      turnColor: state.turn,
      check: state.check,
      lastMove: state.lastMove === undefined ? undefined : squaresOf(state.lastMove),
      movable: { color: state.legalMoves.length > 0 ? state.turn : undefined, dests: destinationsOf(state.legalMoves) },
      drawable: { autoShapes: state.hint === undefined ? [] : [arrowOf(state.hint)] },
    });
  }

  /**
   * chessground memoriza dónde está el tablero en pantalla y solo lo recalcula al hacer scroll o
   * cambiar de tamaño. Si el tablero se desplaza por otro motivo (por ejemplo, al ocultarse el bloque
   * de nivel), los toques caerían en otra casilla; por eso se recalcula antes de cada toque.
   */
  private refreshBoundsOnTouch(container: HTMLElement): void {
    for (const type of ['mousedown', 'touchstart'] as const) {
      container.addEventListener(type, () => {
        this.ground.state.dom.bounds.clear();
      }, { capture: true, passive: true });
    }
  }

  /** chessground solo informa origen y destino; la coronación se completa preguntando la pieza. */
  private async completeMove(origin: Key, destination: Key): Promise<void> {
    const state = this.current;
    if (state === undefined) return;
    const candidates = state.legalMoves.filter((move) => move.startsWith(`${origin}${destination}`));
    const move = candidates.length > 1 ? await this.promotions.choose(candidates) : candidates[0];
    if (move === undefined) {
      this.render(state);
      return;
    }
    this.moveHandler(move);
  }
}

function arrowOf(move: UciMove): DrawShape {
  return { orig: originSquare(move) as Key, dest: destinationSquare(move) as Key, brush: 'green' };
}

function squaresOf(move: UciMove): Key[] {
  return [originSquare(move) as Key, destinationSquare(move) as Key];
}

function destinationsOf(moves: readonly UciMove[]): Map<Key, Key[]> {
  const destinations = new Map<Key, Key[]>();
  for (const move of moves) {
    const [origin, destination] = squaresOf(move);
    if (origin === undefined || destination === undefined) continue;
    const targets = destinations.get(origin) ?? [];
    if (!targets.includes(destination)) targets.push(destination);
    destinations.set(origin, targets);
  }
  return destinations;
}
