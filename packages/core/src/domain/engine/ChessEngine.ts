import type { Fen } from '../chess/Fen';
import type { UciMove } from '../chess/UciMove';
import type { AnalysisLimit } from './AnalysisLimit';
import type { Score } from './Score';

/** Una variante calculada por el motor; `moves[0]` es la jugada que propone. */
export interface EngineLine {
  readonly moves: readonly UciMove[];
  readonly score: Score;
  readonly depth: number;
}

export interface AnalysisRequest {
  readonly fen: Fen;
  readonly limit: AnalysisLimit;
  /** Cuántas variantes distintas pedir (MultiPV). Con 2 se puede comprobar que la mejor es única. */
  readonly multiPv: number;
}

export interface EngineAnalysis {
  /** De mejor a peor. Vacío si la posición no tiene jugadas legales. */
  readonly lines: readonly EngineLine[];
  readonly depth: number;
  readonly nodes: number;
  readonly elapsedMs: number;
  readonly nodesPerSecond: number;
  /** Profundidad desde la que la mejor jugada ya no cambió: aproxima lo difícil que es verla. */
  readonly bestMoveStableFromDepth: number;
}

/**
 * Puerto: cualquier motor capaz de analizar posiciones.
 * Lo implementan Stockfish nativo, Stockfish WASM (Node o navegador) o un doble de prueba.
 */
export interface ChessEngine {
  readonly name: string;
  analyse(request: AnalysisRequest): Promise<EngineAnalysis>;
  dispose(): Promise<void>;
}
