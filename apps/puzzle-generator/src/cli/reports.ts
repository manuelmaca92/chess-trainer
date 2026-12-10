import type { BenchmarkMeasurement, BenchmarkReport, GenerationSummary } from '@chess-trainer/core';

const REJECTION_LABELS: Readonly<Record<string, string>> = {
  'not-winning-on-deep-check': 'el análisis profundo no confirmó la ventaja',
  'no-unique-first-move': 'la primera jugada no era única',
  'ambiguous-mate': 'había más de un camino al mate',
  'converts-advantage': 'no ganaba material suficiente',
  'trivial-recapture': 'era una simple recaptura',
  duplicate: 'puzzle repetido',
};

export function describeRejection(reason: string): string {
  return REJECTION_LABELS[reason] ?? reason;
}

export function formatGenerationSummary(summary: GenerationSummary, outputPath: string, elapsedSeconds: number): string {
  const rejections = Object.entries(summary.rejections).map(
    ([reason, count]) => `    ${String(count).padStart(4)}  ${describeRejection(reason)}`,
  );
  return [
    '',
    summary.cancelled ? 'Generación cancelada.' : 'Generación terminada.',
    `  Partidas analizadas: ${summary.gamesProcessed} (omitidas: ${summary.gamesFailed})`,
    `  Candidatos:          ${summary.candidatesFound}`,
    `  Puzzles creados:     ${summary.puzzlesCreated}`,
    ...(rejections.length > 0 ? ['  Descartados:', ...rejections] : []),
    `  Tiempo:              ${elapsedSeconds.toFixed(1)} s`,
    `  Archivo:             ${outputPath}`,
  ].join('\n');
}

export function formatMeasurement(measurement: BenchmarkMeasurement): string {
  const columns = [
    measurement.position.name.padEnd(34),
    `prof. ${String(measurement.depth).padStart(2)}`,
    `${formatThousands(measurement.nodesPerSecond).padStart(10)} nodos/s`,
    `${(measurement.elapsedMs / 1000).toFixed(1).padStart(5)} s`,
    `mejor ${measurement.bestMove ?? '—'} (${measurement.score ?? '—'})`,
  ];
  return columns.join('  ');
}

export function formatBenchmarkSummary(report: BenchmarkReport): string {
  const { secondsPerGameScan, secondsPerCandidate } = report.estimate;
  return [
    '',
    `Promedio: ${formatThousands(report.averageNodesPerSecond)} nodos/s`,
    'Con la configuración actual del generador:',
    `  Pasada rápida por partida:  ${formatSeconds(secondsPerGameScan)}`,
    `  Verificar un candidato:     ${formatSeconds(secondsPerCandidate)}`,
  ].join('\n');
}

function formatSeconds(seconds: number | undefined): string {
  return seconds === undefined ? 'no se puede estimar' : `~${seconds.toFixed(1)} s`;
}

function formatThousands(value: number): string {
  return Math.round(value).toLocaleString('es-CO');
}
