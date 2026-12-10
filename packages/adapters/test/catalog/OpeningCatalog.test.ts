import { toUciMove, type NamedOpening } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { FetchOpeningCatalog, OpeningCatalogFormatError, parseOpenings, serializeOpenings, type Fetcher } from '../../src/index';

const ITALIAN: NamedOpening = { eco: 'C50', name: 'Italian Game', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'].map(toUciMove) };

describe('openings.json', () => {
  it('guarda y vuelve a leer las aperturas sin perder nada', () => {
    const text = serializeOpenings([ITALIAN]);

    expect(text).toContain('"moves":"e2e4 e7e5 g1f3 b8c6 f1c4"');
    expect(parseOpenings(JSON.parse(text))).toEqual([ITALIAN]);
  });

  it('rechaza un catálogo con una entrada mal formada', () => {
    expect(() => parseOpenings({})).toThrow(OpeningCatalogFormatError);
    expect(() => parseOpenings([{ eco: 'C50', name: 'Italian Game', moves: 'e4 e5' }])).toThrow(/apertura 1/);
  });
});

describe('FetchOpeningCatalog', () => {
  it('descarga el catálogo publicado junto a la app', async () => {
    const requested: string[] = [];
    const fetcher: Fetcher = (url) => {
      requested.push(url);
      return Promise.resolve(Response.json([{ eco: 'C50', name: 'Italian Game', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4' }]));
    };

    expect(await new FetchOpeningCatalog('openings.json', fetcher).list()).toEqual([ITALIAN]);
    expect(requested).toEqual(['openings.json']);
  });

  it('explica si no se pudo descargar', async () => {
    const fetcher: Fetcher = () => Promise.resolve(new Response('no', { status: 404 }));

    await expect(new FetchOpeningCatalog('openings.json', fetcher).list()).rejects.toThrow(/HTTP 404/);
  });
});
