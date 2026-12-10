import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { ChessEngine } from '../../domain/engine/ChessEngine';
import { HeuristicDifficultyEstimator } from '../../domain/puzzle/DifficultyEstimator';
import { MistakeDetector } from '../../domain/puzzle/MistakeDetector';
import { PuzzleFactory } from '../../domain/puzzle/PuzzleFactory';
import {
  ConvertsAdvantageSpecification,
  NotTrivialRecaptureSpecification,
} from '../../domain/puzzle/PuzzleSpecification';
import { DecisiveAdvantagePolicy, ForcedMatePolicy } from '../../domain/puzzle/SolverMovePolicy';
import { createDefaultThemeDetector } from '../../domain/puzzle/themes/defaultThemeDetector';
import { BuildPuzzleSolution } from './BuildPuzzleSolution';
import { GeneratePuzzles } from './GeneratePuzzles';
import { DEFAULT_GENERATOR_SETTINGS, type GeneratorSettings } from './GeneratorSettings';
import { PuzzleCrafter, type PuzzleCraftingServices } from './PuzzleCrafter';
import { ScanGameForMistakes } from './ScanGameForMistakes';

/**
 * Ensambla el generador con sus políticas por defecto. Solo recibe puertos, así que sirve igual
 * para el CLI (Stockfish en el PC) que para la PWA (Stockfish WASM en el navegador).
 */
export function createPuzzleGenerator(
  engine: ChessEngine,
  positions: ChessPositionFactory,
  settings: GeneratorSettings = DEFAULT_GENERATOR_SETTINGS,
): GeneratePuzzles {
  return new GeneratePuzzles({
    scanner: new ScanGameForMistakes(engine, positions, new MistakeDetector(settings.mistakes), settings.scan),
    ...craftingServices(engine, settings),
  });
}

/** Lo que convierte un error en puzzle: verificador, reglas de calidad y fábrica. */
export function createPuzzleCrafter(engine: ChessEngine, settings: GeneratorSettings = DEFAULT_GENERATOR_SETTINGS): PuzzleCrafter {
  return new PuzzleCrafter(craftingServices(engine, settings));
}

function craftingServices(engine: ChessEngine, settings: GeneratorSettings): PuzzleCraftingServices {
  const { solve } = settings;
  return {
    solver: new BuildPuzzleSolution(engine, solve, {
      mate: new ForcedMatePolicy(),
      advantage: new DecisiveAdvantagePolicy(solve.minWinChances, solve.minGapToRunnerUp),
    }),
    specifications: [new NotTrivialRecaptureSpecification(), new ConvertsAdvantageSpecification(settings.minMaterialGain)],
    factory: new PuzzleFactory(createDefaultThemeDetector(), new HeuristicDifficultyEstimator()),
  };
}
