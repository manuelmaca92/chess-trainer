import { readFile } from 'node:fs/promises';
import type { Fetcher } from '../catalog/FetchPuzzleCatalog';

/**
 * Fetcher para Node que lee direcciones file:// del disco. Así los adaptadores que descargan los archivos
 * publicados con la app (índices, PGN) también sirven en la línea de comandos.
 */
export const readLocalFile: Fetcher = async (url) => {
  try {
    return new Response(await readFile(new URL(url), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
};
