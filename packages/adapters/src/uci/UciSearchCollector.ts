import type { EngineAnalysis, EngineLine, UciMove } from '@chess-trainer/core';
import { parseUciInfo, type UciInfo } from './UciInfoParser';

interface BestMoveSample {
  readonly depth: number;
  readonly move: UciMove;
}

interface SearchStatistics {
  readonly depth: number;
  readonly nodes: number;
  readonly elapsedMs: number;
  readonly nodesPerSecond: number;
}

/** Acumula las líneas "info" de una búsqueda y las convierte en un EngineAnalysis del dominio. */
export class UciSearchCollector {
  private readonly linesByRank = new Map<number, EngineLine>();
  private readonly bestMoveHistory: BestMoveSample[] = [];
  private statistics: SearchStatistics = { depth: 0, nodes: 0, elapsedMs: 0, nodesPerSecond: 0 };

  /** Devuelve true cuando la búsqueda terminó (llegó "bestmove"). */
  accept(line: string): boolean {
    if (line.startsWith('bestmove')) {
      return true;
    }
    const info = parseUciInfo(line);
    if (info) {
      this.record(info);
    }
    return false;
  }

  /** Profundidad de la mejor variante recibida hasta ahora (0 si aún no hay ninguna). */
  get bestLineDepth(): number {
    return this.linesByRank.get(1)?.depth ?? 0;
  }

  toAnalysis(): EngineAnalysis {
    const lines = [...this.linesByRank.entries()].sort(([rankA], [rankB]) => rankA - rankB).map(([, line]) => line);
    return { lines, ...this.statistics, bestMoveStableFromDepth: this.stableDepthOf(lines[0]) };
  }

  private record(info: UciInfo): void {
    this.updateStatistics(info);
    const [firstMove] = info.pv;
    if (!info.score || info.isBound || info.depth === undefined || !firstMove) {
      return;
    }
    const rank = info.multiPv ?? 1;
    this.linesByRank.set(rank, { moves: info.pv, score: info.score, depth: info.depth });
    if (rank === 1) {
      this.bestMoveHistory.push({ depth: info.depth, move: firstMove });
    }
  }

  private updateStatistics(info: UciInfo): void {
    const current = this.statistics;
    this.statistics = {
      depth: info.depth ?? current.depth,
      nodes: info.nodes ?? current.nodes,
      elapsedMs: info.timeMs ?? current.elapsedMs,
      nodesPerSecond: info.nodesPerSecond ?? current.nodesPerSecond,
    };
  }

  /** Menor profundidad a partir de la cual el motor ya no cambió de mejor jugada. */
  private stableDepthOf(best: EngineLine | undefined): number {
    let stableFrom = best?.depth ?? 0;
    for (const sample of [...this.bestMoveHistory].reverse()) {
      if (sample.move !== best?.moves[0]) {
        break;
      }
      stableFrom = sample.depth;
    }
    return stableFrom;
  }
}
