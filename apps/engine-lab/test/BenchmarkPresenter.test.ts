import { Score, type BenchmarkPosition, type ChessEngine, type EngineAnalysis } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { BenchmarkPresenter, type BenchmarkView } from '../src/BenchmarkPresenter';
import { verdictFor } from '../src/verdict';

const POSITIONS: readonly BenchmarkPosition[] = [
  { name: 'Uno', fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1' },
  { name: 'Dos', fen: '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1' },
];

/** Vista espía: registra lo que el presenter le pide pintar. */
function spyView(): BenchmarkView & { readonly calls: string[]; start?: () => void } {
  const calls: string[] = [];
  const view: BenchmarkView & { calls: string[]; start?: () => void } = {
    calls,
    onStart: (handler) => (view.start = handler),
    showDevice: () => calls.push('device'),
    showLoading: () => calls.push('loading'),
    showEngineReady: (name) => calls.push(`ready:${name}`),
    showMeasurement: (_m, index, total) => calls.push(`measured:${index + 1}/${total}`),
    showReport: (_r, verdict) => calls.push(`report:${verdict.level}`),
    showError: (message) => calls.push(`error:${message}`),
  };
  return view;
}

function fakeEngine(nodesPerSecond: number, disposed: string[]): ChessEngine {
  const analysis: EngineAnalysis = {
    lines: [{ moves: [], score: Score.centipawns(30), depth: 12 }],
    depth: 12,
    nodes: nodesPerSecond,
    elapsedMs: 1000,
    bestMoveStableFromDepth: 8,
    nodesPerSecond,
  };
  return {
    name: 'Motor falso',
    analyse: () => Promise.resolve(analysis),
    dispose: () => Promise.resolve(void disposed.push('engine')),
  };
}

function presenterWith(view: BenchmarkView, createEngine: () => Promise<ChessEngine>, released: string[]): BenchmarkPresenter {
  return new BenchmarkPresenter({
    view,
    device: { userAgent: 'prueba', crossOriginIsolated: false },
    positions: POSITIONS,
    createEngine,
    keepScreenOn: () => Promise.resolve({ release: () => Promise.resolve(void released.push('screen')) }),
    now: () => 0,
  });
}

describe('BenchmarkPresenter', () => {
  it('mide cada posición, muestra el veredicto y libera el motor y la pantalla', async () => {
    const view = spyView();
    const released: string[] = [];

    await presenterWith(view, () => Promise.resolve(fakeEngine(600_000, released)), released).run();

    expect(view.calls).toEqual(['loading', 'ready:Motor falso', 'measured:1/2', 'measured:2/2', 'report:good']);
    expect(released).toEqual(['engine', 'screen']);
  });

  it('muestra el error si el motor no carga y deja repetir la prueba', async () => {
    const view = spyView();
    const released: string[] = [];
    const presenter = presenterWith(view, () => Promise.reject(new Error('sin WebAssembly')), released);

    await presenter.run();
    await presenter.run();

    expect(view.calls.filter((call) => call.startsWith('error'))).toEqual(['error:sin WebAssembly', 'error:sin WebAssembly']);
    expect(released).toEqual(['screen', 'screen']);
  });

  it('conecta el botón de la vista al inicio de la prueba', () => {
    const view = spyView();
    presenterWith(view, () => Promise.resolve(fakeEngine(1, [])), []).start();

    expect(view.calls).toEqual(['device']);
    expect(view.start).toBeTypeOf('function');
  });
});

describe('verdictFor', () => {
  it('clasifica según lo que tardaría analizar una partida', () => {
    expect(verdictFor({ secondsPerGameScan: 20 }).level).toBe('good');
    expect(verdictFor({ secondsPerGameScan: 90 }).level).toBe('fair');
    expect(verdictFor({ secondsPerGameScan: 400 }).level).toBe('poor');
    expect(verdictFor({}).level).toBe('poor');
  });
});
