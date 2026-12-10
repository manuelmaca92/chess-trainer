import type { NamedOpening, OpeningCatalogSource } from '@chess-trainer/core';
import type { Fetcher } from './FetchPuzzleCatalog';
import { parseOpenings } from './OpeningCatalogJson';

/** El catálogo de aperturas publicado junto a la app (`openings.json`); sin conexión lo entrega el service worker. */
export class FetchOpeningCatalog implements OpeningCatalogSource {
  constructor(
    private readonly url: string,
    private readonly fetcher: Fetcher = (url) => fetch(url),
  ) {}

  async list(): Promise<readonly NamedOpening[]> {
    const response = await this.fetcher(this.url);
    if (!response.ok) throw new Error(`No se pudo descargar el catálogo de aperturas: HTTP ${response.status}`);
    return parseOpenings(await response.json());
  }
}
