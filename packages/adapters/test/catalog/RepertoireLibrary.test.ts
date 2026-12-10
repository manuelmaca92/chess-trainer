import { describe, expect, it } from 'vitest';
import { FetchRepertoireLibrary, LibraryFormatError, type Fetcher } from '../../src/index';

const INDEX_URL = 'https://app.test/repertoires/index.json';
const INDEX = [{ id: 'londres', name: 'Sistema Londres', color: 'white', description: 'Con blancas', file: 'londres.pgn' }];

function fakeFetcher(files: Readonly<Record<string, string>>, requested: string[] = []): Fetcher {
  return (url) => {
    requested.push(url);
    const body = files[url];
    return Promise.resolve(body === undefined ? new Response('', { status: 404 }) : new Response(body));
  };
}

describe('FetchRepertoireLibrary', () => {
  it('lista los repertorios sin exponer el nombre del archivo y descarga el índice una sola vez', async () => {
    const requested: string[] = [];
    const library = new FetchRepertoireLibrary(INDEX_URL, fakeFetcher({ [INDEX_URL]: JSON.stringify(INDEX) }, requested));

    expect(await library.list()).toEqual([{ id: 'londres', name: 'Sistema Londres', color: 'white', description: 'Con blancas' }]);
    await library.list();
    expect(requested).toEqual([INDEX_URL]);
  });

  it('descarga el PGN relativo al índice', async () => {
    const files = { [INDEX_URL]: JSON.stringify(INDEX), 'https://app.test/repertoires/londres.pgn': '1. d4 d5 2. Bf4 *' };
    const library = new FetchRepertoireLibrary(INDEX_URL, fakeFetcher(files));

    expect(await library.pgnOf('londres')).toBe('1. d4 d5 2. Bf4 *');
    await expect(library.pgnOf('otro')).rejects.toThrow(LibraryFormatError);
  });

  it('rechaza un índice mal formado y reintenta si la descarga falla', async () => {
    const broken = new FetchRepertoireLibrary(INDEX_URL, fakeFetcher({ [INDEX_URL]: JSON.stringify([{ id: 'x', color: 'verde' }]) }));
    const files: Record<string, string> = {};
    const offline = new FetchRepertoireLibrary(INDEX_URL, fakeFetcher(files));

    await expect(broken.list()).rejects.toThrow(LibraryFormatError);
    await expect(offline.list()).rejects.toThrow(/HTTP 404/);
    files[INDEX_URL] = JSON.stringify(INDEX);
    expect(await offline.list()).toHaveLength(1);
  });
});
