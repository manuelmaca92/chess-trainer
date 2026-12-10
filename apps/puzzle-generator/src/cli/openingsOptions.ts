import { parseArgs } from 'node:util';
import { UsageError, createPathResolver } from './arguments';

export interface OpeningsOptions {
  /** Archivos .tsv o carpetas que los contienen. */
  readonly inputPaths: readonly string[];
  readonly outputPath: string;
}

const DEFAULT_OUTPUT = 'output/openings.json';

export const OPENINGS_HELP = `
Convierte el catálogo de aperturas de Lichess (dominio público) en el archivo que usa la app.
Descárgalo de https://github.com/lichess-org/chess-openings (a.tsv, b.tsv, c.tsv, d.tsv y e.tsv).

Uso:
  npm run openings -- <carpeta o archivos .tsv> [opciones]

Opciones:
  --out <archivo>   Destino. Por defecto: ${DEFAULT_OUTPUT}
  -h, --help        Mostrar esta ayuda

Para que la app lo use, copia el resultado a apps/trainer/public/openings.json o usa --out con esa ruta.
`;

export function parseOpeningsOptions(argv: readonly string[]): OpeningsOptions | 'help' {
  const { values, positionals } = parseCommandLine(argv);
  if (values.help) return 'help';
  if (positionals.length === 0) throw new UsageError('Indica la carpeta con los .tsv de Lichess o los archivos.');
  const resolvePath = createPathResolver();
  return { inputPaths: positionals.map(resolvePath), outputPath: resolvePath(values.out ?? DEFAULT_OUTPUT) };
}

function parseCommandLine(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: { out: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}
