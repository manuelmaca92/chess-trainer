import './style.css';
import { UciEngine } from '@chess-trainer/adapters';
import { WebWorkerUciTransport } from '@chess-trainer/adapters/browser';
import { BENCHMARK_POSITIONS, type ChessEngine } from '@chess-trainer/core';
import { BenchmarkPresenter } from './BenchmarkPresenter';
import { DomBenchmarkView } from './DomBenchmarkView';
import { keepScreenOn, readDeviceInfo } from './browserPlatform';

/**
 * Raíz de composición del laboratorio. Se usa la variante "lite single-threaded":
 * ~2 MB y sin SharedArrayBuffer, así que funciona en cualquier celular y sin cabeceras COOP/COEP.
 */
const ENGINE_SCRIPT = new URL('engine/stockfish-lite-single.js', document.baseURI);
const ENGINE_HASH_MB = 16;

function createEngine(): Promise<ChessEngine> {
  return UciEngine.connect(WebWorkerUciTransport.fromScript(ENGINE_SCRIPT), { threads: 1, hashMb: ENGINE_HASH_MB });
}

new BenchmarkPresenter({
  view: new DomBenchmarkView(),
  device: readDeviceInfo(),
  positions: BENCHMARK_POSITIONS,
  createEngine,
  keepScreenOn,
  now: () => performance.now(),
}).start();
