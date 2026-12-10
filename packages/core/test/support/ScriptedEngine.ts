import {
  Score,
  toUciMove,
  type AnalysisRequest,
  type ChessEngine,
  type EngineAnalysis,
  type EngineLine,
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
  disposed = false;

  respond(fen: string, lines: readonly EngineLine[], stableFromDepth = 1): this {
    this.responses.set(fen, lines);
    this.stableDepths.set(fen, stableFromDepth);
    return this;
  }

  analyse(request: AnalysisRequest): Promise<EngineAnalysis> {
    this.requests.push(request);
    const lines = (this.responses.get(request.fen) ?? []).slice(0, request.multiPv);
    return Promise.resolve({
      lines,
      depth: lines[0]?.depth ?? 0,
      nodes: 1_000_000,
      elapsedMs: 1_000,
      nodesPerSecond: 1_000_000,
      bestMoveStableFromDepth: this.stableDepths.get(request.fen) ?? 1,
    });
  }

  dispose(): Promise<void> {
    this.disposed = true;
    return Promise.resolve();
  }
}
