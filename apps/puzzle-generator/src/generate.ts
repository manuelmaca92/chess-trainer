import { ChessJsPositionFactory, PgnGameParser } from '@chess-trainer/adapters';
import { PgnFileGameSource, PuzzleFileSink } from '@chess-trainer/adapters/node';
import { createPuzzleGenerator, type ChessEngine, type GenerationSummary } from '@chess-trainer/core';
import { ConsoleGenerationObserver } from './cli/ConsoleGenerationObserver';
import { GENERATE_HELP, parseGenerateOptions, type GenerateOptions } from './cli/generateOptions';
import { ProcessCancellation } from './cli/ProcessCancellation';
import { formatGenerationSummary } from './cli/reports';
import { runCli } from './cli/runCli';
import { createStockfishEngine } from './composition/createStockfishEngine';

/** Raíz de composición del CLI: aquí, y solo aquí, se eligen las implementaciones concretas. */
async function main(argv: readonly string[]): Promise<void> {
  const options = parseGenerateOptions(argv);
  if (options === 'help') {
    console.log(GENERATE_HELP);
    return;
  }
  const engine = await createStockfishEngine(options.engine);
  console.log(`Motor: ${engine.name} · ${options.engine.threads} hilo(s) · ${options.engine.hashMb} MB de hash\n`);
  const startedAt = Date.now();
  try {
    const summary = await generate(engine, options);
    console.log(formatGenerationSummary(summary, options.outputPath, (Date.now() - startedAt) / 1000));
  } finally {
    await engine.dispose();
  }
}

async function generate(engine: ChessEngine, options: GenerateOptions): Promise<GenerationSummary> {
  const sink = await PuzzleFileSink.open(options.outputPath);
  const cancellation = new ProcessCancellation(() => {
    console.log('\nCancelando: termino el análisis en curso y guardo lo generado…');
  });
  try {
    return await createPuzzleGenerator(engine, new ChessJsPositionFactory(), options.settings).execute({
      source: new PgnFileGameSource(options.pgnPaths, new PgnGameParser(), (error, filePath) => {
        console.warn(`Partida inválida en ${filePath}: ${error.message}`);
      }),
      sink,
      limits: options.limits,
      observer: new ConsoleGenerationObserver((line) => {
        console.log(line);
      }, options.verbose),
      cancellation,
    });
  } finally {
    cancellation.dispose();
    await sink.close();
  }
}

runCli(() => main(process.argv.slice(2)), (text) => {
  console.error(text);
});
