import { describe, expect, it } from 'vitest';
import { AnalysisLimit, DEFAULT_GAME_INSIGHT_SETTINGS } from '../../src/index';

describe('AnalysisLimit', () => {
  it('un límite con tope guarda los nodos y el tiempo máximo', () => {
    expect(AnalysisLimit.capped(100_000, 1_000)).toEqual({ kind: 'capped', nodes: 100_000, milliseconds: 1_000 });
  });

  it('rechaza nodos o tiempos que no sean enteros positivos', () => {
    expect(() => AnalysisLimit.capped(0, 1_000)).toThrow(RangeError);
    expect(() => AnalysisLimit.capped(100_000, 1.5)).toThrow(RangeError);
  });

  it('en el celular, cada posición y cada verificación de puzzle tienen tope de tiempo; la verificación usa los nodos del generador del PC', () => {
    expect(DEFAULT_GAME_INSIGHT_SETTINGS.evaluation).toMatchObject({ kind: 'capped', milliseconds: 1_000 });
    expect(DEFAULT_GAME_INSIGHT_SETTINGS.generator.solve.limit).toEqual(AnalysisLimit.capped(1_500_000, 4_000));
  });
});
