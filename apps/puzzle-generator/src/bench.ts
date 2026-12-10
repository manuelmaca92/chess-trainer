import { AnalysisLimit, DEFAULT_BENCHMARK_SETTINGS, RunEngineBenchmark } from '@chess-trainer/core';
import { BENCH_HELP, parseBenchOptions } from './cli/benchOptions';
import { formatBenchmarkSummary, formatMeasurement } from './cli/reports';
import { runCli } from './cli/runCli';
import { createStockfishEngine } from './composition/createStockfishEngine';

/** Raíz de composición de la prueba de rendimiento en el PC (la del celular está en apps/engine-lab). */
async function main(argv: readonly string[]): Promise<void> {
  const options = parseBenchOptions(argv);
  if (options === 'help') {
    console.log(BENCH_HELP);
    return;
  }
  const engine = await createStockfishEngine(options.engine);
  try {
    console.log(`Motor: ${engine.name} · ${options.engine.threads} hilo(s)\n`);
    const benchmark = new RunEngineBenchmark(engine, {
      ...DEFAULT_BENCHMARK_SETTINGS,
      limit: AnalysisLimit.nodes(options.nodes),
    });
    const report = await benchmark.execute(undefined, (measurement) => {
      console.log(formatMeasurement(measurement));
    });
    console.log(formatBenchmarkSummary(report));
  } finally {
    await engine.dispose();
  }
}

runCli(() => main(process.argv.slice(2)), (text) => {
  console.error(text);
});
