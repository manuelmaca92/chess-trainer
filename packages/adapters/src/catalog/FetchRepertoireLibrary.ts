import type { Color, LibraryEntry, RepertoireLibrary } from '@chess-trainer/core';
import type { Fetcher } from './FetchPuzzleCatalog';

interface StoredEntry extends LibraryEntry {
  readonly file: string;
}

const COLORS: ReadonlySet<string> = new Set<Color>(['white', 'black']);

export class LibraryFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LibraryFormatError';
  }
}

/**
 * Repertorios de ejemplo publicados junto a la app: un índice JSON y un PGN por repertorio.
 * Sin conexión, ambos los entrega la caché del service worker.
 */
export class FetchRepertoireLibrary implements RepertoireLibrary {
  private loading: Promise<readonly StoredEntry[]> | undefined;

  constructor(
    private readonly indexUrl: string,
    private readonly fetcher: Fetcher = (url) => fetch(url),
  ) {}

  list(): Promise<readonly LibraryEntry[]> {
    return this.entries().then((entries) => entries.map(({ id, name, color, description }) => ({ id, name, color, description })));
  }

  async pgnOf(entryId: string): Promise<string> {
    const entry = (await this.entries()).find((candidate) => candidate.id === entryId);
    if (entry === undefined) throw new LibraryFormatError(`La biblioteca no tiene el repertorio "${entryId}"`);
    return (await this.download(new URL(entry.file, this.indexUrl).href)).text();
  }

  private entries(): Promise<readonly StoredEntry[]> {
    this.loading ??= this.download(this.indexUrl)
      .then(async (response) => parseIndex(await response.json()))
      .catch((error: unknown) => {
        this.loading = undefined;
        throw error;
      });
    return this.loading;
  }

  private async download(url: string): Promise<Response> {
    const response = await this.fetcher(url);
    if (!response.ok) throw new Error(`No se pudo descargar ${url}: HTTP ${response.status}`);
    return response;
  }
}

function parseIndex(data: unknown): StoredEntry[] {
  if (!Array.isArray(data)) throw new LibraryFormatError('El índice de repertorios debe ser una lista');
  return data.map((item: unknown, index) => {
    if (!isStoredEntry(item)) throw new LibraryFormatError(`La entrada ${index + 1} del índice de repertorios no es válida`);
    return item;
  });
}

function isStoredEntry(item: unknown): item is StoredEntry {
  if (typeof item !== 'object' || item === null) return false;
  const entry = item as Record<string, unknown>;
  const texts = [entry.id, entry.name, entry.description, entry.file];
  return texts.every((value) => typeof value === 'string' && value !== '') && COLORS.has(String(entry.color));
}
