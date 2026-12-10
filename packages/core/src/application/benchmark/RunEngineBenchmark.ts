import type { UciMove } from '../../domain/chess/UciMove';
import { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import type { ChessEngine, EngineAnalysis } from '../../domain/engine/ChessEngine';
import { DEFAULT_GENERATOR_SETTINGS, type GeneratorSettings } from '../puzzle-generation/GeneratorSettings';
import { BENCHMARK_POSITIONS, type BenchmarkPosition } from './BenchmarkPositions';

/** Partida típica: unas 40 jugadas por bando. */
const TYPICAL_GAME_PLIES = 80;
/** Un candidato típico necesita unos 6 análisis profundos (solución, defensa, solución...). */
const TYPICAL_ANALYSES_PER_CANDIDATE = 6;

export interface BenchmarkSettings {
  readonly limit: AnalysisLimit;
  readonly multiPv: number;
  /** Configuración del generador con la que se estiman los tiempos de trabajo real. */
  readonly workload: GeneratorSettings;
}

export const DEFAULT_BENCHMARK_SETTINGS: BenchmarkSettings = {
  limit: AnalysisLimit.nodes(1_000_000),
  multiPv: 2,
  workload: DEFAULT_GENERATOR_SETTINGS,
};

export interface BenchmarkMeasurement {
  readonly position: BenchmarkPosition;
  readonly depth: number;
  readonly nodes: number;
  readonly elapsedMs: number;
  readonly nodesPerSecond: number;
  readonly bestMove?: UciMove;
  readonly score?: string;
}

export interface WorkloadEstimate {
  /** Segundos para la pasada rápida sobre una partida típica. */
  readonly secondsPerGameScan?: number;
  /** Segundos para verificar un candidato a puzzle con análisis profundo. */
  readonly secondsPerCandidate?: number;
}

export interface BenchmarkReport {
  readonly engineName: string;
  readonly measurements: readonly BenchmarkMeasurement[];
  readonly averageNodesPerSecond: number;
  readonly estimate: WorkloadEstimate;
}

export type MeasurementListener = (measurement: BenchmarkMeasurement, index: number) => void;

/** Caso de uso de la fase 0: mide cuánto rinde el motor en este equipo y qué implica para el generador. */
export class RunEngineBenchmark {
  constructor(
    private readonly engine: ChessEngine,
    private readonly settings: BenchmarkSettings = DEFAULT_BENCHMARK_SETTINGS,
  ) {}

  async execute(
    positions: readonly BenchmarkPosition[] = BENCHMARK_POSITIONS,
    onMeasured?: MeasurementListener,
  ): Promise<BenchmarkReport> {
    const measurements: BenchmarkMeasurement[] = [];
    for (const position of positions) {
      const analysis = await this.engine.analyse({ fen: position.fen, limit: this.settings.limit, multiPv: this.settings.multiPv });
      const measurement = toMeasurement(position, analysis);
      measurements.push(measurement);
      onMeasured?.(measurement, measurements.length - 1);
    }
    const averageNodesPerSecond = averageSpeed(measurements);
    return {
      engineName: this.engine.name,
      measurements,
      averageNodesPerSecond,
      estimate: this.estimateWorkload(averageNodesPerSecond),
    };
  }

  private estimateWorkload(nodesPerSecond: number): WorkloadEstimate {
    const { scan, solve } = this.settings.workload;
    const scanSeconds = secondsFor(scan.limit, nodesPerSecond);
    const solveSeconds = secondsFor(solve.limit, nodesPerSecond);
    return {
      secondsPerGameScan: scanSeconds === undefined ? undefined : scanSeconds * (TYPICAL_GAME_PLIES - scan.skipFirstPlies),
      secondsPerCandidate: solveSeconds === undefined ? undefined : solveSeconds * TYPICAL_ANALYSES_PER_CANDIDATE,
    };
  }
}

function toMeasurement(position: BenchmarkPosition, analysis: EngineAnalysis): BenchmarkMeasurement {
  const best = analysis.lines[0];
  return {
    position,
    depth: best?.depth ?? analysis.depth,
    nodes: analysis.nodes,
    elapsedMs: analysis.elapsedMs,
    nodesPerSecond: analysis.nodesPerSecond,
    bestMove: best?.moves[0],
    score: best?.score.toString(),
  };
}

/** Promedio ponderado: nodos totales entre tiempo total. */
function averageSpeed(measurements: readonly BenchmarkMeasurement[]): number {
  const nodes = measurements.reduce((total, measurement) => total + measurement.nodes, 0);
  const milliseconds = measurements.reduce((total, measurement) => total + measurement.elapsedMs, 0);
  return milliseconds > 0 ? Math.round((nodes * 1000) / milliseconds) : 0;
}

/** Tiempo estimado de un análisis con ese límite; con límite por profundidad no se puede estimar. */
function secondsFor(limit: AnalysisLimit, nodesPerSecond: number): number | undefined {
  switch (limit.kind) {
    case 'nodes':
      return nodesPerSecond > 0 ? limit.nodes / nodesPerSecond : undefined;
    case 'time':
      return limit.milliseconds / 1000;
    case 'capped':
      return Math.min(nodesPerSecond > 0 ? limit.nodes / nodesPerSecond : Infinity, limit.milliseconds / 1000);
    case 'depth':
      return undefined;
  }
}
