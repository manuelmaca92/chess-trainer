import type { AnalyzedPosition, OpeningAnalysisSource } from '@chess-trainer/core';
import type { Fetcher } from './FetchPuzzleCatalog';
import { parseOpeningAnalysis } from './OpeningAnalysisJson';

/** El análisis del catálogo publicado junto a la app (`openings-analysis.json`); sin conexión lo entrega el service worker. */
export class FetchOpeningAnalysis implements OpeningAnalysisSource {
  constructor(
    private readonly url: string,
    private readonly fetcher: Fetcher = (url) => fetch(url),
  ) {}

  async load(): Promise<readonly AnalyzedPosition[]> {
    const response = await this.fetcher(this.url);
    if (!response.ok) throw new Error(`No se pudo descargar el análisis de las aperturas: HTTP ${response.status}`);
    return parseOpeningAnalysis(await response.json()).positions;
  }
}
