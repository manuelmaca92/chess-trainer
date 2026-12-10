import type { Puzzle, PuzzleCatalog } from '@chess-trainer/core';
import { parsePuzzleCollection } from './PuzzleJsonParser';

export type Fetcher = (url: string) => Promise<Response>;

/** Se envuelve `fetch` para no perder su `this`: llamarlo suelto falla en los navegadores. */
const globalFetch: Fetcher = (url) => fetch(url);

/**
 * Catálogo leído de un archivo JSON publicado junto a la app. Se descarga una sola vez;
 * sin conexión lo entrega la caché del service worker.
 */
export class FetchPuzzleCatalog implements PuzzleCatalog {
  private loading: Promise<readonly Puzzle[]> | undefined;

  constructor(
    private readonly url: string,
    private readonly fetcher: Fetcher = globalFetch,
  ) {}

  load(): Promise<readonly Puzzle[]> {
    this.loading ??= this.download().catch((error: unknown) => {
      this.loading = undefined;
      throw error;
    });
    return this.loading;
  }

  private async download(): Promise<readonly Puzzle[]> {
    const response = await this.fetcher(this.url);
    if (!response.ok) {
      throw new Error(`No se pudieron cargar los puzzles (${this.url}): HTTP ${response.status}`);
    }
    return parsePuzzleCollection(await response.json()).puzzles;
  }
}
