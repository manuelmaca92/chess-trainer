import { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import { DEFAULT_ASSESSMENT_SETTINGS, type AssessmentSettings } from '../../domain/games/MoveAssessment';
import { DEFAULT_GENERATOR_SETTINGS, DEFAULT_SOLVE_NODES, type GeneratorSettings } from '../puzzle-generation/GeneratorSettings';

export interface GameInsightSettings {
  /** Cuántas partidas recientes se importan y cuentan en el perfil. */
  readonly maxGames: number;
  /** Cuánto piensa el motor en cada posición de tus partidas. */
  readonly evaluation: AnalysisLimit;
  /** Verificación de los puzzles que salen de tus errores: la misma que el generador del PC, con tope de tiempo. */
  readonly generator: GeneratorSettings;
  readonly maxPuzzlesPerGame: number;
  readonly assessment: AssessmentSettings;
}

/**
 * Pensado para el navegador del celular: análisis rápido, suficiente para ver los errores claros.
 * Un iPhone reciente hace ~1,5 millones de nodos por segundo: llega a los nodos en una fracción de
 * segundo. Los topes de tiempo solo actúan en equipos lentos (el mismo iPhone midió una vez ~29 mil,
 * sin causa conocida): sin ellos, una partida de 40 jugadas tardaría casi 5 minutos.
 */
export const DEFAULT_GAME_INSIGHT_SETTINGS: GameInsightSettings = {
  maxGames: 50,
  evaluation: AnalysisLimit.capped(100_000, 1_000),
  generator: {
    ...DEFAULT_GENERATOR_SETTINGS,
    solve: { ...DEFAULT_GENERATOR_SETTINGS.solve, limit: AnalysisLimit.capped(DEFAULT_SOLVE_NODES, 4_000) },
  },
  maxPuzzlesPerGame: 2,
  assessment: DEFAULT_ASSESSMENT_SETTINGS,
};
