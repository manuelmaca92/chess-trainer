import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { LichessOpeningsTsv, PgnRepertoireParser, serializeOpenings } from '@chess-trainer/adapters';
import { OpeningCatalog, type NamedOpening } from '@chess-trainer/core';
import { runCli } from './cli/runCli';
import { OPENINGS_HELP, parseOpeningsOptions } from './cli/openingsOptions';

/** Raíz de composición: lee los TSV de Lichess, pasa las jugadas a UCI y escribe el catálogo de la app. */
async function main(argv: readonly string[]): Promise<void> {
  const options = parseOpeningsOptions(argv);
  if (options === 'help') {
    console.log(OPENINGS_HELP);
    return;
  }
  const files = (await Promise.all(options.inputPaths.map(tsvFilesIn))).flat();
  const openings: NamedOpening[] = [];
  for (const file of files) openings.push(...(await readOpenings(file)));
  await mkdir(dirname(options.outputPath), { recursive: true });
  await writeFile(options.outputPath, serializeOpenings(openings), 'utf8');
  console.log(report(openings, options.outputPath));
}

async function tsvFilesIn(path: string): Promise<string[]> {
  if (!(await stat(path)).isDirectory()) return [path];
  const names = (await readdir(path)).filter((name) => name.endsWith('.tsv')).sort();
  return names.map((name) => join(path, name));
}

async function readOpenings(file: string): Promise<NamedOpening[]> {
  const [header = '', ...rows] = (await readFile(file, 'utf8')).split('\n');
  const tsv = LichessOpeningsTsv.fromHeader(header, new PgnRepertoireParser());
  const lines = rows.filter((row) => row.trim() !== '');
  const openings = lines.map((row) => tsv.parse(row)).filter((opening) => opening !== undefined);
  const invalid = lines.length - openings.length;
  console.log(`${file}: ${openings.length} aperturas${invalid > 0 ? ` (${invalid} filas no se pudieron leer)` : ''}`);
  return openings;
}

function report(openings: readonly NamedOpening[], outputPath: string): string {
  const families = OpeningCatalog.of(openings).families();
  const white = families.filter((family) => family.color === 'white').length;
  return `\n${openings.length} aperturas en ${families.length} familias (${white} se eligen con blancas y ${families.length - white} con negras) en ${outputPath}`;
}

runCli(() => main(process.argv.slice(2)), (text) => {
  console.error(text);
});
