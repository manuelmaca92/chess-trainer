import { OpeningAnalysis } from '../../domain/openings/OpeningAnalysis';
import type { OpeningAnalysisSource } from '../ports/OpeningsPorts';

/**
 * El análisis de Stockfish del catálogo, cargado una sola vez. Es una ayuda: si no se puede cargar, las
 * aperturas funcionan igual, sin evaluaciones ni líneas añadidas, y se vuelve a intentar la próxima vez.
 */
export class CatalogAnalysis {
  private loading: Promise<OpeningAnalysis> | undefined;

  constructor(private readonly source?: OpeningAnalysisSource) {}

  get(): Promise<OpeningAnalysis> {
    if (this.source === undefined) return Promise.resolve(OpeningAnalysis.empty());
    this.loading ??= this.source.load().then(
      (positions) => OpeningAnalysis.of(positions),
      () => {
        this.loading = undefined;
        return OpeningAnalysis.empty();
      },
    );
    return this.loading;
  }
}
