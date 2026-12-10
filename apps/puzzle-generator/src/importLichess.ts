import { LichessPuzzleCsv } from '@chess-trainer/adapters';
import { PuzzleFileSink, readTextLines } from '@chess-trainer/adapters/node';
import { PuzzleSampler, type Puzzle } from '@chess-trainer/core';
import { LICHESS_HELP, parseLichessOptions, type LichessOptions } from './cli/lichessOptions';
import { runCli } from './cli/runCli';

const PROGRESS_EVERY_ROWS = 500_000;
const REPORT_RANGE = 200;

const number = (value: number): string => value.toLocaleString('es-CO');

/** Raíz de composición: lee la base de Lichess una vez y escribe la muestra para la app. */
async function main(argv: readonly string[]): Promise<void> {
  const options = parseLichessOptions(argv);
  if (options === 'help') {
    console.log(LICHESS_HELP);
    return;
  }
  const startedAt = Date.now();
  const puzzles = await sample(options);
  await write(puzzles, options.outputPath);
  console.log(report(puzzles, options.outputPath, (Date.now() - startedAt) / 1000));
}

async function sample(options: LichessOptions): Promise<Puzzle[]> {
  const sampler = new PuzzleSampler(options.settings);
  let csv: LichessPuzzleCsv | undefined;
  let rows = 0;
  let invalid = 0;
  for await (const line of readTextLines(options.inputPath)) {
    if (csv === undefined) {
      csv = LichessPuzzleCsv.fromHeader(line);
      continue;
    }
    if (line.trim() === '') continue;
    const candidate = csv.parse(line);
    rows++;
    if (candidate === undefined) invalid++;
    else sampler.offer(candidate);
    if (rows % PROGRESS_EVERY_ROWS === 0) console.log(`${number(rows)} puzzles leídos · ${number(sampler.acceptedCount)} pasan los filtros`);
  }
  console.log(`Leídos ${number(rows)} puzzles (${number(invalid)} con formato inválido); ${number(sampler.acceptedCount)} pasan los filtros.`);
  return sampler.result();
}

async function write(puzzles: readonly Puzzle[], outputPath: string): Promise<void> {
  const sink = await PuzzleFileSink.open(outputPath);
  try {
    for (const puzzle of puzzles) await sink.save(puzzle);
  } finally {
    await sink.close();
  }
}

/** Cuántos puzzles quedaron en cada tramo de 200 puntos. */
function report(puzzles: readonly Puzzle[], outputPath: string, seconds: number): string {
  const byRange = new Map<number, number>();
  for (const { rating } of puzzles) {
    const range = Math.floor(rating / REPORT_RANGE) * REPORT_RANGE;
    byRange.set(range, (byRange.get(range) ?? 0) + 1);
  }
  const lines = [...byRange].map(([range, count]) => `  ${range}–${range + REPORT_RANGE - 1}: ${number(count)}`);
  return [`\n${number(puzzles.length)} puzzles en ${outputPath} (${seconds.toFixed(0)} s):`, ...lines].join('\n');
}

runCli(() => main(process.argv.slice(2)), (text) => {
  console.error(text);
});
