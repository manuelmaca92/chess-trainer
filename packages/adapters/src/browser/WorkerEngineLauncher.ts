import type { ChessEngine, EngineLauncher } from '@chess-trainer/core';
import { UciEngine, type UciEngineOptions } from '../uci/UciEngine';
import { WebWorkerUciTransport } from './WebWorkerUciTransport';

/** Arranca Stockfish WASM en un Web Worker solo cuando se va a analizar; quien lo usa lo apaga al terminar. */
export class WorkerEngineLauncher implements EngineLauncher {
  constructor(
    private readonly scriptUrl: string | URL,
    private readonly options: UciEngineOptions = { threads: 1, hashMb: 16 },
  ) {}

  launch(): Promise<ChessEngine> {
    return UciEngine.connect(WebWorkerUciTransport.fromScript(this.scriptUrl), this.options);
  }
}
