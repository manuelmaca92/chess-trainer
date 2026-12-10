import {
  AnalysisLimit,
  DEFAULT_GENERATOR_SETTINGS,
  type GenerationLimits,
  type GeneratorSettings,
} from '@chess-trainer/core';
import { parseArgs } from 'node:util';
import { UsageError, createPathResolver, parsePositiveInteger } from './arguments';
import { ENGINE_ARGUMENTS, engineOptionsFrom, type EngineOptions } from './engineOptions';

export interface GenerateOptions {
  readonly pgnPaths: readonly string[];
  readonly outputPath: string;
  readonly engine: EngineOptions;
  readonly settings: GeneratorSettings;
  readonly limits: GenerationLimits;
  readonly verbose: boolean;
}

const DEFAULT_OUTPUT = 'output/puzzles.json';
const DEFAULT_PUZZLES_PER_GAME = 2;

export const GENERATE_HELP = `
Genera puzzles a partir de partidas en PGN usando Stockfish.

Uso:
  npm run generate -- <partidas.pgn> [más archivos] [opciones]

Opciones:
  --out <archivo>        Destino (.json o .jsonl). Por defecto: ${DEFAULT_OUTPUT}
  --max-games <n>        Máximo de partidas a analizar
  --max-puzzles <n>      Detenerse al llegar a n puzzles
  --per-game <n>         Máximo de puzzles por partida. Por defecto: ${DEFAULT_PUZZLES_PER_GAME}
  --scan-nodes <n>       Nodos por posición en la pasada rápida
  --solve-nodes <n>      Nodos por análisis profundo
  --engine <ruta>        Usar un Stockfish nativo (más rápido) en vez del incluido
  --flavor <tipo>        Stockfish incluido: full | lite | single | lite-single. Por defecto: full
  --threads <n>          Hilos del motor
  --hash <MB>            Memoria de la tabla hash. Por defecto: 128
  --verbose              Mostrar cada candidato descartado
  -h, --help             Mostrar esta ayuda

Ctrl+C detiene el proceso de forma ordenada y conserva los puzzles ya generados.
`;

export function parseGenerateOptions(argv: readonly string[]): GenerateOptions | 'help' {
  const { values, positionals } = parseCommandLine(argv);
  if (values.help) {
    return 'help';
  }
  const resolvePath = createPathResolver();
  const pgnPaths = [...positionals, ...(values.pgn ?? [])].map(resolvePath);
  if (pgnPaths.length === 0) {
    throw new UsageError('Indica al menos un archivo PGN.');
  }
  return {
    pgnPaths,
    outputPath: resolvePath(values.out ?? DEFAULT_OUTPUT),
    engine: engineOptionsFrom(values, resolvePath),
    settings: settingsFrom(values['scan-nodes'], values['solve-nodes']),
    limits: {
      maxGames: parsePositiveInteger(values['max-games'], 'max-games'),
      maxPuzzles: parsePositiveInteger(values['max-puzzles'], 'max-puzzles'),
      maxPuzzlesPerGame: parsePositiveInteger(values['per-game'], 'per-game') ?? DEFAULT_PUZZLES_PER_GAME,
    },
    verbose: values.verbose ?? false,
  };
}

function parseCommandLine(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        ...ENGINE_ARGUMENTS,
        pgn: { type: 'string', multiple: true },
        out: { type: 'string' },
        'max-games': { type: 'string' },
        'max-puzzles': { type: 'string' },
        'per-game': { type: 'string' },
        'scan-nodes': { type: 'string' },
        'solve-nodes': { type: 'string' },
        verbose: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

function settingsFrom(scanNodes: string | undefined, solveNodes: string | undefined): GeneratorSettings {
  const defaults = DEFAULT_GENERATOR_SETTINGS;
  return {
    ...defaults,
    scan: { ...defaults.scan, limit: nodesLimitOr(scanNodes, 'scan-nodes', defaults.scan.limit) },
    solve: { ...defaults.solve, limit: nodesLimitOr(solveNodes, 'solve-nodes', defaults.solve.limit) },
  };
}

function nodesLimitOr(value: string | undefined, name: string, fallback: AnalysisLimit): AnalysisLimit {
  const nodes = parsePositiveInteger(value, name);
  return nodes === undefined ? fallback : AnalysisLimit.nodes(nodes);
}
