import { describe, expect, it } from 'vitest';
import { parseUciInfo } from '../../src/index';

describe('parseUciInfo', () => {
  it('lee una línea típica de Stockfish con MultiPV', () => {
    const info = parseUciInfo(
      'info depth 18 seldepth 27 multipv 2 score cp -35 nodes 812345 nps 540000 hashfull 120 tbhits 0 time 1504 pv e7e5 g1f3 b8c6',
    );

    expect(info).toMatchObject({ depth: 18, multiPv: 2, nodes: 812345, nodesPerSecond: 540000, timeMs: 1504, isBound: false });
    expect(info?.score?.toString()).toBe('-0.35');
    expect(info?.pv).toEqual(['e7e5', 'g1f3', 'b8c6']);
  });

  it('lee puntuaciones de mate', () => {
    expect(parseUciInfo('info depth 5 score mate -2 pv e8d8')?.score?.movesToMate()).toBe(2);
  });

  it('marca las puntuaciones que solo son cotas', () => {
    expect(parseUciInfo('info depth 20 score cp 54 lowerbound nodes 10 pv e2e4')?.isBound).toBe(true);
  });

  it('ignora los campos que no conoce y los textos libres', () => {
    const info = parseUciInfo('info depth 3 currmove e2e4 currmovenumber 1 wdl 300 600 100 string NNUE evaluation');

    expect(info).toMatchObject({ depth: 3, pv: [] });
    expect(info?.score).toBeUndefined();
  });

  it('no confunde campos con propiedades de Object (constructor, toString...)', () => {
    expect(() => parseUciInfo('info constructor 3 toString 4 depth 1')).not.toThrow();
  });

  it('devuelve undefined para líneas que no son "info"', () => {
    expect(parseUciInfo('bestmove e2e4 ponder e7e5')).toBeUndefined();
    expect(parseUciInfo('readyok')).toBeUndefined();
  });
});
