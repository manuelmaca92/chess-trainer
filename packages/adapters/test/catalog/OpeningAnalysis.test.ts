import { toUciMove, type AnalyzedPosition } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import {
  FetchOpeningAnalysis,
  OpeningAnalysisFormatError,
  decodeAnalyzedPosition,
  encodeAnalyzedPosition,
  parseOpeningAnalysis,
  serializeOpeningAnalysis,
  type Fetcher,
} from '../../src/index';

const START: AnalyzedPosition = {
  key: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',
  score: { cp: 25 },
  line: ['e2e4', 'e7e5'].map(toUciMove),
  bookMoves: ['d2d4', 'e2e4'].map(toUciMove),
};

const MATED: AnalyzedPosition = { key: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -', score: { mate: 0 }, line: [], bookMoves: [] };

describe('openings-analysis.json', () => {
  it('guarda cada posición en una lista corta y la vuelve a leer igual', () => {
    expect(encodeAnalyzedPosition(START)).toBe(`["${START.key}",25,"e2e4 e7e5","d2d4 e2e4"]`);
    expect(decodeAnalyzedPosition(JSON.parse(encodeAnalyzedPosition(MATED)))).toEqual(MATED);
    expect(decodeAnalyzedPosition(['k', '#-3', '', ''])).toEqual({ key: 'k', score: { mate: -3 }, line: [], bookMoves: [] });
  });

  it('el archivo entero lleva el motor y el límite con el que se analizó', () => {
    const file = { engine: 'Stockfish 19', limit: '2000000 nodos', positions: [START, MATED] };

    expect(parseOpeningAnalysis(JSON.parse(serializeOpeningAnalysis(file)))).toEqual(file);
  });

  it('rechaza un archivo o una posición mal formados', () => {
    expect(() => parseOpeningAnalysis([])).toThrow(OpeningAnalysisFormatError);
    expect(() => parseOpeningAnalysis({ engine: 'x', limit: 'y', positions: [['k', 'mal', '', '']] })).toThrow(/posición 1/);
    expect(decodeAnalyzedPosition(['k', 10, 'e4 e5', ''])).toBeUndefined();
    expect(decodeAnalyzedPosition(['k', 10.5, '', ''])).toBeUndefined();
  });
});

describe('FetchOpeningAnalysis', () => {
  it('descarga el análisis publicado junto a la app', async () => {
    const fetcher: Fetcher = () => Promise.resolve(Response.json({ engine: 'x', limit: 'y', positions: [JSON.parse(encodeAnalyzedPosition(START))] }));

    expect(await new FetchOpeningAnalysis('openings-analysis.json', fetcher).load()).toEqual([START]);
  });

  it('explica si no se pudo descargar', async () => {
    const fetcher: Fetcher = () => Promise.resolve(new Response('no', { status: 404 }));

    await expect(new FetchOpeningAnalysis('openings-analysis.json', fetcher).load()).rejects.toThrow(/HTTP 404/);
  });
});
