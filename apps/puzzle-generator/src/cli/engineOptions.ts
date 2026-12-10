import { availableParallelism } from 'node:os';
import { UsageError, parsePositiveInteger } from './arguments';

export const STOCKFISH_FLAVORS = ['full', 'lite', 'single', 'lite-single'] as const;
export type StockfishFlavor = (typeof STOCKFISH_FLAVORS)[number];

/** Stockfish incluido en el paquete npm (WASM ejecutado con Node) o un binario nativo descargado aparte. */
export type EngineChoice =
  | { readonly kind: 'bundled'; readonly flavor: StockfishFlavor }
  | { readonly kind: 'native'; readonly path: string };

export interface EngineOptions {
  readonly choice: EngineChoice;
  readonly threads: number;
  readonly hashMb: number;
}

/** Opciones de línea de comandos compartidas por `generate` y `bench`. */
export const ENGINE_ARGUMENTS = {
  engine: { type: 'string' },
  flavor: { type: 'string' },
  threads: { type: 'string' },
  hash: { type: 'string' },
} as const;

export interface EngineArgumentValues {
  readonly engine?: string;
  readonly flavor?: string;
  readonly threads?: string;
  readonly hash?: string;
}

const DEFAULT_HASH_MB = 128;
const MAX_DEFAULT_THREADS = 8;

export function engineOptionsFrom(values: EngineArgumentValues, resolvePath: (path: string) => string): EngineOptions {
  const choice: EngineChoice = values.engine
    ? { kind: 'native', path: resolvePath(values.engine) }
    : { kind: 'bundled', flavor: flavorFrom(values.flavor) };
  return {
    choice,
    threads: isSingleThreaded(choice) ? 1 : (parsePositiveInteger(values.threads, 'threads') ?? defaultThreads()),
    hashMb: parsePositiveInteger(values.hash, 'hash') ?? DEFAULT_HASH_MB,
  };
}

/** Las variantes "single" del paquete npm ignoran la opción Threads. */
function isSingleThreaded(choice: EngineChoice): boolean {
  return choice.kind === 'bundled' && choice.flavor.endsWith('single');
}

function flavorFrom(value: string | undefined): StockfishFlavor {
  const flavor = value ?? 'full';
  if (!isFlavor(flavor)) {
    throw new UsageError(`--flavor debe ser uno de: ${STOCKFISH_FLAVORS.join(', ')}`);
  }
  return flavor;
}

function isFlavor(value: string): value is StockfishFlavor {
  return (STOCKFISH_FLAVORS as readonly string[]).includes(value);
}

/** Deja un núcleo libre para que el equipo siga respondiendo. */
function defaultThreads(): number {
  return Math.max(1, Math.min(MAX_DEFAULT_THREADS, availableParallelism() - 1));
}
