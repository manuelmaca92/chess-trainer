import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { UciMove } from '../../domain/chess/UciMove';
import { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import type { ChessEngine } from '../../domain/engine/ChessEngine';
import { Score } from '../../domain/engine/Score';
import { catalogPositions, type AnalyzedPosition, type CatalogPosition } from '../../domain/openings/OpeningAnalysis';
import { throwIfCancelled, type CancellationToken } from '../ports/CancellationToken';

export interface CatalogAnalysisSettings {
  readonly limit: AnalysisLimit;
  /** Cuántas jugadas de la mejor continuación se guardan: alcanzan para responder y castigar un error. */
  readonly linePlies: number;
}

export const DEFAULT_CATALOG_ANALYSIS_SETTINGS: CatalogAnalysisSettings = {
  limit: AnalysisLimit.nodes(2_000_000),
  linePlies: 8,
};

export interface CatalogAnalysisProgress {
  readonly done: number;
  readonly total: number;
}

export interface CatalogAnalysisObserver {
  /** Cada posición recién analizada: sirve para guardar el avance y mostrarlo. */
  analyzed(position: AnalyzedPosition, progress: CatalogAnalysisProgress): Promise<void>;
}

export interface CatalogAnalysisRequest {
  /** Las líneas a analizar, desde la posición inicial: las del catálogo y las de los repertorios listos. */
  readonly lines: readonly (readonly UciMove[])[];
  /** Lo analizado en una ejecución anterior que se interrumpió: no se repite. */
  readonly known: ReadonlyMap<string, AnalyzedPosition>;
  readonly observer: CatalogAnalysisObserver;
  readonly cancellation: CancellationToken;
}

/**
 * Analiza con el motor cada posición del catálogo de aperturas. Con eso la app evalúa las líneas,
 * responde cuando una variante termina en la jugada del rival y enseña a castigar sus errores.
 */
export class AnalyzeOpeningCatalog {
  constructor(
    private readonly engine: ChessEngine,
    private readonly positions: ChessPositionFactory,
    private readonly settings: CatalogAnalysisSettings = DEFAULT_CATALOG_ANALYSIS_SETTINGS,
  ) {}

  async execute(request: CatalogAnalysisRequest): Promise<AnalyzedPosition[]> {
    const pending = catalogPositions(request.lines, this.positions);
    const results: AnalyzedPosition[] = [];
    for (const position of pending) {
      throwIfCancelled(request.cancellation);
      const known = request.known.get(position.key);
      if (known !== undefined) {
        results.push({ ...known, bookMoves: position.bookMoves });
        continue;
      }
      const analyzed = await this.analyse(position);
      results.push(analyzed);
      await request.observer.analyzed(analyzed, { done: results.length, total: pending.length });
    }
    return results;
  }

  private async analyse(position: CatalogPosition): Promise<AnalyzedPosition> {
    const analysis = await this.engine.analyse({ fen: position.fen, limit: this.settings.limit, multiPv: 1 });
    const best = analysis.lines[0];
    const score = best?.score ?? Score.withoutMoves(this.positions.fromFen(position.fen).isCheckmate());
    return { key: position.key, score: score.toRecord(), line: best?.moves.slice(0, this.settings.linePlies) ?? [], bookMoves: position.bookMoves };
  }
}
