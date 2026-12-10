import { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import type { MistakeThresholds } from '../../domain/puzzle/MistakeDetector';

/** Pasada rápida sobre cada posición de la partida para encontrar candidatos. */
export interface ScanSettings {
  readonly limit: AnalysisLimit;
  /** Las primeras jugadas casi nunca dan puzzles y analizarlas cuesta tiempo. */
  readonly skipFirstPlies: number;
}

/** Análisis profundo (MultiPV 2) para construir y verificar la solución. */
export interface SolveSettings {
  readonly limit: AnalysisLimit;
  readonly maxSolverMoves: number;
  /** Mates más largos que esto no son puzzles razonables: se tratan como ventaja. */
  readonly maxMateIn: number;
  /** Probabilidad mínima de ganar que debe mantener la solución. */
  readonly minWinChances: number;
  /** Diferencia mínima entre la mejor jugada y la segunda para considerarla única. */
  readonly minGapToRunnerUp: number;
}

export interface GeneratorSettings {
  readonly scan: ScanSettings;
  readonly mistakes: MistakeThresholds;
  readonly solve: SolveSettings;
  /** Material mínimo (en peones) que debe ganar un puzzle de ventaja. */
  readonly minMaterialGain: number;
}

/** Nodos de cada búsqueda que verifica un puzzle: los usan el generador del PC y el del celular. */
export const DEFAULT_SOLVE_NODES = 1_500_000;

/** Valores iniciales razonables; se calibrarán revisando a mano una muestra de puzzles. */
export const DEFAULT_GENERATOR_SETTINGS: GeneratorSettings = {
  scan: { limit: AnalysisLimit.nodes(150_000), skipFirstPlies: 6 },
  mistakes: { minWinChancesAfter: 0.4, maxWinChancesBefore: 0.2, minSwing: 0.4 },
  solve: {
    limit: AnalysisLimit.nodes(DEFAULT_SOLVE_NODES),
    maxSolverMoves: 6,
    maxMateIn: 5,
    minWinChances: 0.4,
    minGapToRunnerUp: 0.5,
  },
  minMaterialGain: 2,
};
