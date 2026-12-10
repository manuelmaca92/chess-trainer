import { DEFAULT_SAMPLE_SETTINGS, type SampleSettings } from '@chess-trainer/core';
import { parseArgs } from 'node:util';
import { UsageError, createPathResolver, parsePositiveInteger } from './arguments';

export interface LichessOptions {
  readonly inputPath: string;
  readonly outputPath: string;
  readonly settings: SampleSettings;
}

const DEFAULT_OUTPUT = 'output/lichess-puzzles.json';

export const LICHESS_HELP = `
Elige una muestra de la base de puzzles de Lichess (dominio público) para la app.
Descárgala de https://database.lichess.org/#puzzles (lichess_db_puzzle.csv.zst).

Uso:
  npm run lichess -- <lichess_db_puzzle.csv.zst> [opciones]

Opciones:
  --out <archivo>          Destino (.json o .jsonl). Por defecto: ${DEFAULT_OUTPUT}
  --per-bucket <n>         Puzzles por cada tramo de ${DEFAULT_SAMPLE_SETTINGS.bucketWidth} puntos de rating. Por defecto: ${DEFAULT_SAMPLE_SETTINGS.perBucket}
  --min-plays <n>          Veces jugado, como mínimo. Por defecto: ${DEFAULT_SAMPLE_SETTINGS.minPlays}
  --min-popularity <n>     Valoración mínima, de 1 a 100. Por defecto: ${DEFAULT_SAMPLE_SETTINGS.minPopularity}
  -h, --help               Mostrar esta ayuda

El archivo puede estar comprimido (.zst) o no (.csv). Para que la app lo use, copia el resultado
a apps/trainer/public/puzzles.json o usa --out con esa ruta.
`;

export function parseLichessOptions(argv: readonly string[]): LichessOptions | 'help' {
  const { values, positionals } = parseCommandLine(argv);
  if (values.help) return 'help';
  const resolvePath = createPathResolver();
  const [input] = positionals;
  if (input === undefined) throw new UsageError('Indica el archivo de puzzles de Lichess.');
  return {
    inputPath: resolvePath(input),
    outputPath: resolvePath(values.out ?? DEFAULT_OUTPUT),
    settings: {
      ...DEFAULT_SAMPLE_SETTINGS,
      perBucket: parsePositiveInteger(values['per-bucket'], 'per-bucket') ?? DEFAULT_SAMPLE_SETTINGS.perBucket,
      minPlays: parsePositiveInteger(values['min-plays'], 'min-plays') ?? DEFAULT_SAMPLE_SETTINGS.minPlays,
      minPopularity: parsePositiveInteger(values['min-popularity'], 'min-popularity') ?? DEFAULT_SAMPLE_SETTINGS.minPopularity,
    },
  };
}

function parseCommandLine(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        'per-bucket': { type: 'string' },
        'min-plays': { type: 'string' },
        'min-popularity': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}
