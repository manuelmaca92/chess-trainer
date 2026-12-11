import { AnalysisLimit, DEFAULT_CATALOG_ANALYSIS_SETTINGS, type CatalogAnalysisSettings } from '@chess-trainer/core';
import { parseArgs } from 'node:util';
import { UsageError, createPathResolver, parsePositiveInteger } from './arguments';
import { ENGINE_ARGUMENTS, engineOptionsFrom, type EngineOptions } from './engineOptions';

export interface OpeningAnalysisOptions {
  readonly catalogPath: string;
  /** El índice de los repertorios listos: sus líneas también se analizan. */
  readonly libraryPath: string;
  readonly outputPath: string;
  /** El avance, una posición por línea: si el análisis se interrumpe, al volver a lanzarlo sigue desde ahí. */
  readonly progressPath: string;
  readonly nodes: number;
  readonly settings: CatalogAnalysisSettings;
  readonly engine: EngineOptions;
}

const DEFAULT_CATALOG = 'apps/trainer/public/openings.json';
const DEFAULT_LIBRARY = 'apps/trainer/public/repertoires/index.json';
const DEFAULT_OUTPUT = 'output/openings-analysis.json';
const DEFAULT_PROGRESS = 'output/openings-analysis.progress.jsonl';
const DEFAULT_NODES = 2_000_000;

export const OPENING_ANALYSIS_HELP = `
Analiza con Stockfish todas las posiciones del catálogo de aperturas y de los repertorios listos. La app lo
usa para la barra de evaluación, para responder cuando una variante termina en la jugada del rival y para
castigar sus errores.

Uso:
  npm run analyze-openings -- [opciones]

Opciones:
  --catalog <archivo>    Catálogo de aperturas. Por defecto: ${DEFAULT_CATALOG}
  --library <archivo>    Índice de los repertorios listos. Por defecto: ${DEFAULT_LIBRARY}
  --out <archivo>        Destino. Por defecto: ${DEFAULT_OUTPUT}
  --progress <archivo>   Avance para reanudar si se interrumpe. Por defecto: ${DEFAULT_PROGRESS}
  --nodes <n>            Nodos por posición. Por defecto: ${DEFAULT_NODES}
  --line <n>             Jugadas de la mejor continuación que se guardan. Por defecto: ${DEFAULT_CATALOG_ANALYSIS_SETTINGS.linePlies}
  --engine <ruta>        Usar un Stockfish nativo en vez del incluido
  --flavor <tipo>        Stockfish incluido: full | lite | single | lite-single. Por defecto: full
  --threads <n>          Hilos del motor
  --hash <MB>            Memoria de la tabla hash
  -h, --help             Mostrar esta ayuda

Para que la app lo use, copia el resultado a apps/trainer/public/openings-analysis.json o usa --out con esa ruta.
Ctrl+C detiene el análisis; lo hecho queda en el archivo de avance.
`;

export function parseOpeningAnalysisOptions(argv: readonly string[]): OpeningAnalysisOptions | 'help' {
  const { values } = parseCommandLine(argv);
  if (values.help) return 'help';
  const resolvePath = createPathResolver();
  const nodes = parsePositiveInteger(values.nodes, 'nodes') ?? DEFAULT_NODES;
  const linePlies = parsePositiveInteger(values.line, 'line') ?? DEFAULT_CATALOG_ANALYSIS_SETTINGS.linePlies;
  return {
    catalogPath: resolvePath(values.catalog ?? DEFAULT_CATALOG),
    libraryPath: resolvePath(values.library ?? DEFAULT_LIBRARY),
    outputPath: resolvePath(values.out ?? DEFAULT_OUTPUT),
    progressPath: resolvePath(values.progress ?? DEFAULT_PROGRESS),
    nodes,
    settings: { limit: AnalysisLimit.nodes(nodes), linePlies },
    engine: engineOptionsFrom(values, resolvePath),
  };
}

function parseCommandLine(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        catalog: { type: 'string' },
        library: { type: 'string' },
        out: { type: 'string' },
        progress: { type: 'string' },
        nodes: { type: 'string' },
        line: { type: 'string' },
        ...ENGINE_ARGUMENTS,
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}
