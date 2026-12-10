import { UciEngine } from '@chess-trainer/adapters';
import { ChildProcessUciTransport } from '@chess-trainer/adapters/node';
import type { ChessEngine } from '@chess-trainer/core';
import { createRequire } from 'node:module';
import type { EngineChoice, EngineOptions } from '../cli/engineOptions';

interface StockfishPackage {
  findEngine(flavor: string): string;
}

interface ProcessCommand {
  readonly command: string;
  readonly args: readonly string[];
}

/** Factory del motor: decide qué proceso lanzar y lo conecta al adaptador UCI. */
export function createStockfishEngine(options: EngineOptions): Promise<ChessEngine> {
  const { command, args } = processFor(options.choice);
  return UciEngine.connect(ChildProcessUciTransport.spawn(command, args), {
    threads: options.threads,
    hashMb: options.hashMb,
  });
}

function processFor(choice: EngineChoice): ProcessCommand {
  if (choice.kind === 'native') {
    return { command: choice.path, args: [] };
  }
  const stockfish = createRequire(import.meta.url)('stockfish') as StockfishPackage;
  return { command: process.execPath, args: [stockfish.findEngine(choice.flavor)] };
}
