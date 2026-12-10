import { parseArgs } from 'node:util';
import { UsageError, createPathResolver, parsePositiveInteger } from './arguments';
import { ENGINE_ARGUMENTS, engineOptionsFrom, type EngineOptions } from './engineOptions';

export interface BenchOptions {
  readonly engine: EngineOptions;
  readonly nodes: number;
}

const DEFAULT_BENCH_NODES = 1_000_000;

export const BENCH_HELP = `
Mide el rendimiento de Stockfish en este equipo y estima cuánto tardaría el generador.

Uso:
  npm run bench -- [opciones]

Opciones:
  --nodes <n>        Nodos por posición. Por defecto: ${DEFAULT_BENCH_NODES}
  --engine <ruta>    Usar un Stockfish nativo
  --flavor <tipo>    Stockfish incluido: full | lite | single | lite-single. Por defecto: full
                     (lite-single es el que usará el celular)
  --threads <n>      Hilos del motor
  --hash <MB>        Memoria de la tabla hash
  -h, --help         Mostrar esta ayuda
`;

export function parseBenchOptions(argv: readonly string[]): BenchOptions | 'help' {
  const values = parseCommandLine(argv);
  if (values.help) {
    return 'help';
  }
  return {
    engine: engineOptionsFrom(values, createPathResolver()),
    nodes: parsePositiveInteger(values.nodes, 'nodes') ?? DEFAULT_BENCH_NODES,
  };
}

function parseCommandLine(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: { ...ENGINE_ARGUMENTS, nodes: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
    }).values;
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}
