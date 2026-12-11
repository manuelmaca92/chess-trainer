import {
  Score,
  toUciMove,
  type AnalysisRequest,
  type ChessEngine,
  type EngineAnalysis,
  type EngineLine,
  type SearchWatcher,
} from '../../src/index';

export function line(moves: string, score: Score, depth = 20): EngineLine {
  return { moves: moves.split(' ').map(toUciMove), score, depth };
}

export const cp = (centipawns: number): Score => Score.centipawns(centipawns);
export const mate = (moves: number): Score => Score.uciMate(moves);

/** Doble de prueba del motor: responde lo que el test le indique para cada posición. */
export class ScriptedEngine implements ChessEngine {
  readonly name = 'Motor de prueba';
  readonly requests: AnalysisRequest[] = [];
  private readonly responses = new Map<string, readonly EngineLine[]>();
  private readonly stableDepths = new Map<string, number>();
  private readonly thoughts = new Map<string, readonly EngineLine[]>();
  disposed = false;

  respond(fen: string, lines: readonly EngineLine[], stableFromDepth = 1): this {
    this.responses.set(fen, lines);
    this.stableDepths.set(fen, stableFromDepth);
    return this;
  }

  /** Lo que el motor "ve" antes de terminar, una variante por profundidad: se le avisa a quien sigue la búsqueda. */
  thinks(fen: string, steps: readonly EngineLine[]): this {
    this.thoughts.set(fen, steps);
    return this;
  }

  analyse(request: AnalysisRequest, watcher?: SearchWatcher): Promise<EngineAnalysis> {
    this.requests.push(request);
    // Como un motor real: lo que dejó de interesar antes de empezar no se calcula.
    if (watcher?.stopRequested === true) return Promise.resolve(this.analysisOf(request.fen, []));
    for (const step of this.thoughts.get(request.fen) ?? []) watcher?.progressed(this.analysisOf(request.fen, [step]));
    return Promise.resolve(this.analysisOf(request.fen, (this.responses.get(request.fen) ?? []).slice(0, request.multiPv)));
  }

  dispose(): Promise<void> {
    this.disposed = true;
    return Promise.resolve();
  }

  private analysisOf(fen: string, lines: readonly EngineLine[]): EngineAnalysis {
    return {
      lines,
      depth: lines[0]?.depth ?? 0,
      nodes: 1_000_000,
      elapsedMs: 1_000,
      nodesPerSecond: 1_000_000,
      bestMoveStableFromDepth: this.stableDepths.get(fen) ?? 1,
    };
  }
}
