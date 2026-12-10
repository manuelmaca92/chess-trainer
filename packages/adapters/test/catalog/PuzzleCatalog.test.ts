import { describe, expect, it } from 'vitest';
import { FetchPuzzleCatalog, PuzzleFormatError, parsePuzzleCollection, type Fetcher } from '../../src/index';

const VALID = {
  id: '1waxyma039xlbo',
  fen: 'r1bb3r/pp2kppp/3Npn2/2B5/4p3/P4P2/1PPR2PP/2K2B1R b - - 4 15',
  moves: ['c8d7', 'd6f5', 'e7e8', 'f5g7'],
  rating: 880,
  themes: ['mate', 'mateIn2', 'tema-de-otra-fuente'],
  source: { gameId: 'https://www.chess.com/game/live/1', gameUrl: 'https://www.chess.com/game/live/1', ply: 29 },
};

describe('parsePuzzleCollection', () => {
  it('acepta el formato del generador e ignora los temas desconocidos', () => {
    const { puzzles, rejected } = parsePuzzleCollection([VALID]);

    expect(rejected).toBe(0);
    expect(puzzles[0]).toMatchObject({ id: VALID.id, moves: VALID.moves, themes: ['mate', 'mateIn2'] });
  });

  it('descarta las entradas mal formadas sin perder las buenas', () => {
    const broken = [
      { ...VALID, id: '' },
      { ...VALID, rating: 'alto' },
      { ...VALID, moves: ['c8d7', 'd6f5', 'e7e8'] },
      { ...VALID, moves: ['c8d7', 'caballo'] },
      { ...VALID, source: { ply: 3 } },
      null,
      'texto',
    ];

    const { puzzles, rejected } = parsePuzzleCollection([VALID, ...broken]);

    expect(puzzles).toHaveLength(1);
    expect(rejected).toBe(broken.length);
  });

  it('rechaza un archivo que no es una lista', () => {
    expect(() => parsePuzzleCollection({ puzzles: [] })).toThrow(PuzzleFormatError);
  });
});

describe('FetchPuzzleCatalog', () => {
  it('descarga el archivo una sola vez', async () => {
    const requested: string[] = [];
    const fetcher: Fetcher = (url) => {
      requested.push(url);
      return Promise.resolve(Response.json([VALID]));
    };
    const catalog = new FetchPuzzleCatalog('puzzles.json', fetcher);

    await catalog.load();
    const puzzles = await catalog.load();

    expect(puzzles).toHaveLength(1);
    expect(requested).toEqual(['puzzles.json']);
  });

  it('si la descarga falla, lo vuelve a intentar la próxima vez', async () => {
    let calls = 0;
    const fetcher: Fetcher = () => {
      calls += 1;
      return Promise.resolve(calls === 1 ? new Response('no', { status: 503 }) : Response.json([VALID]));
    };
    const catalog = new FetchPuzzleCatalog('puzzles.json', fetcher);

    await expect(catalog.load()).rejects.toThrow('HTTP 503');
    await expect(catalog.load()).resolves.toHaveLength(1);
  });
});
