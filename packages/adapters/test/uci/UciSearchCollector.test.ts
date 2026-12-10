import { describe, expect, it } from 'vitest';
import { UciSearchCollector } from '../../src/index';

function collect(lines: readonly string[]): UciSearchCollector {
  const collector = new UciSearchCollector();
  lines.forEach((line) => collector.accept(line));
  return collector;
}

describe('UciSearchCollector', () => {
  it('ordena las variantes por rango y se queda con la última de cada una', () => {
    const analysis = collect([
      'info depth 10 multipv 1 score cp 40 nodes 100 nps 1000 time 100 pv e2e4 e7e5',
      'info depth 10 multipv 2 score cp 20 nodes 120 nps 1000 time 120 pv d2d4',
      'info depth 11 multipv 2 score cp 25 nodes 200 nps 1000 time 200 pv c2c4',
      'info depth 11 multipv 1 score cp 45 nodes 250 nps 1250 time 200 pv e2e4 c7c5',
    ]).toAnalysis();

    expect(analysis.lines.map((line) => line.moves[0])).toEqual(['e2e4', 'c2c4']);
    expect(analysis).toMatchObject({ depth: 11, nodes: 250, elapsedMs: 200, nodesPerSecond: 1250 });
  });

  it('calcula desde qué profundidad la mejor jugada dejó de cambiar', () => {
    const analysis = collect([
      'info depth 1 multipv 1 score cp 10 pv a2a3',
      'info depth 2 multipv 1 score cp 15 pv e2e4',
      'info depth 3 multipv 1 score cp 900 pv d1h5',
      'info depth 4 multipv 1 score cp 910 pv d1h5',
      'info depth 5 multipv 1 score cp 905 pv d1h5',
    ]).toAnalysis();

    expect(analysis.bestMoveStableFromDepth).toBe(3);
  });

  it('descarta las puntuaciones que son solo cotas', () => {
    const analysis = collect([
      'info depth 12 multipv 1 score cp 30 pv e2e4',
      'info depth 13 multipv 1 score cp 80 lowerbound pv d2d4',
    ]).toAnalysis();

    expect(analysis.lines[0]?.moves[0]).toBe('e2e4');
  });

  it('indica cuándo terminó la búsqueda', () => {
    const collector = new UciSearchCollector();

    expect(collector.accept('info depth 1 score cp 0 pv e2e4')).toBe(false);
    expect(collector.accept('bestmove e2e4')).toBe(true);
  });

  it('una posición sin jugadas legales no produce variantes', () => {
    const analysis = collect(['info depth 0 score mate 0', 'bestmove (none)']).toAnalysis();

    expect(analysis.lines).toEqual([]);
  });
});
