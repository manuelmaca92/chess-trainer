import type { SearchWatcher } from '@chess-trainer/core';
import type { UciSearchCollector } from './UciSearchCollector';

/**
 * Sigue una búsqueda UCI en curso para quien la vigila: le avisa de cada profundidad nueva de la mejor
 * variante y, si ya no le interesa, pide al motor que pare ("stop"), que entonces responde enseguida.
 */
export class SearchFollower {
  private reportedDepth = 0;
  private stopSent = false;

  constructor(
    private readonly collector: UciSearchCollector,
    private readonly watcher: SearchWatcher | undefined,
    private readonly stop: () => void,
  ) {}

  /** Devuelve true cuando la búsqueda terminó (llegó "bestmove"). */
  accept(line: string): boolean {
    const finished = this.collector.accept(line);
    if (!finished && this.watcher !== undefined) this.follow(this.watcher);
    return finished;
  }

  private follow(watcher: SearchWatcher): void {
    const depth = this.collector.bestLineDepth;
    if (depth > this.reportedDepth) {
      this.reportedDepth = depth;
      watcher.progressed(this.collector.toAnalysis());
    }
    if (watcher.stopRequested && !this.stopSent) {
      this.stopSent = true;
      this.stop();
    }
  }
}
