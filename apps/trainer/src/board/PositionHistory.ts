import type { ChessPosition, UciMove } from '@chess-trainer/core';

/** Las flechas de la barra de jugadas. */
export type HistoryStep = 'first' | 'previous' | 'next' | 'last';

export interface HistoryEntry {
  readonly position: ChessPosition;
  /** La jugada que llevó a esta posición; la primera no tiene. */
  readonly lastMove?: UciMove;
}

/** Lo que muestra la barra de jugadas. */
export interface MoveNavigation {
  /** La jugada que llevó a la posición que se ve, numerada ("16. Nf5+", "15… Bd7"); sin ella es la posición inicial. */
  readonly move: string | undefined;
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
}

/**
 * Las posiciones por las que pasó una partida corta (un puzzle), para recorrerlas hacia atrás y hacia
 * adelante. Agregar una jugada siempre lleva a la última posición: ahí es donde se sigue jugando.
 */
export class PositionHistory {
  private readonly entries: HistoryEntry[];
  private cursor = 0;

  constructor(start: ChessPosition) {
    this.entries = [{ position: start }];
  }

  get current(): HistoryEntry {
    return this.at(this.cursor);
  }

  /** Si se ve la última posición: la única en la que se puede jugar. */
  get atEnd(): boolean {
    return this.cursor === this.entries.length - 1;
  }

  get navigation(): MoveNavigation {
    return { move: this.moveText(), canGoBack: this.cursor > 0, canGoForward: !this.atEnd };
  }

  push(move: UciMove, position: ChessPosition): void {
    this.entries.push({ position, lastMove: move });
    this.cursor = this.entries.length - 1;
  }

  /** Mueve la vista; devuelve si cambió de posición. */
  go(step: HistoryStep): boolean {
    const target = this.targetOf(step);
    if (target === this.cursor) return false;
    this.cursor = target;
    return true;
  }

  private targetOf(step: HistoryStep): number {
    const last = this.entries.length - 1;
    const targets: Record<HistoryStep, number> = {
      first: 0,
      previous: Math.max(0, this.cursor - 1),
      next: Math.min(last, this.cursor + 1),
      last,
    };
    return targets[step];
  }

  private moveText(): string | undefined {
    const { lastMove } = this.current;
    if (lastMove === undefined) return undefined;
    const before = this.at(this.cursor - 1).position;
    const [, side, , , , fullMove = '1'] = before.fen.split(' ');
    const san = before.describe(lastMove).san;
    return side === 'w' ? `${fullMove}. ${san}` : `${fullMove}… ${san}`;
  }

  private at(index: number): HistoryEntry {
    const entry = this.entries[index];
    if (entry === undefined) throw new RangeError(`No hay posición ${index} en el historial`);
    return entry;
  }
}
