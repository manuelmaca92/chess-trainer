import { GameStatisticsBuilder, type GameStatistics } from '../../domain/games/GameStatistics';
import { assessUserMoves, type AssessmentSettings, type GameAnalysis } from '../../domain/games/MoveAssessment';
import type { PlayerGame } from '../../domain/games/PlayerGame';
import { diagnose, WeakPhaseRule } from '../../domain/games/WeaknessFindings';
import { RepertoireBook } from '../../domain/openings/RepertoireBook';
import { findRepertoireDeviation } from '../../domain/openings/RepertoireDeviation';
import type { RepertoireRepository } from '../ports/OpeningsPorts';
import { NO_FOCUS, type TrainingFocus, type TrainingFocusSource } from '../training/PuzzleSelection';
import { recentGames, type GamesContext } from './GamesContext';
import { describeMistakes, type PlayerProfile } from './PlayerProfile';

/** Caso de uso: tus estadísticas y tus puntos débiles a partir de las partidas recientes. */
export class BuildWeaknessProfile {
  constructor(
    private readonly context: GamesContext,
    private readonly repertoires: RepertoireRepository,
  ) {}

  async execute(): Promise<PlayerProfile> {
    const { games, positions, settings } = this.context;
    const [recent, analyses, repertoires] = await Promise.all([recentGames(this.context), games.listAnalyses(), this.repertoires.list()]);
    const books = repertoires.map((repertoire) => RepertoireBook.compile(repertoire, positions));
    const builder = withAnalyses(new GameStatisticsBuilder(), recent, analyses, settings.assessment);
    for (const game of recent) {
      const deviation = findRepertoireDeviation(game, books, positions);
      if (deviation !== undefined) builder.addDeviation(game, deviation);
    }
    const stats = builder.build();
    return { ...stats, findings: diagnose(stats), costliestMistakes: describeMistakes(stats.costliestMistakes, recent, positions) };
  }
}

/**
 * Puerto de entrenamiento implementado con tus partidas: las fases en las que más fallas pasan a ser
 * temas preferidos en los puzzles, y los puzzles de tus partidas salen más a menudo.
 */
export class GamesTrainingFocus implements TrainingFocusSource {
  constructor(private readonly context: GamesContext) {}

  async load(): Promise<TrainingFocus> {
    const [recent, analyses] = await Promise.all([recentGames(this.context), this.context.games.listAnalyses()]);
    if (analyses.length === 0) return NO_FOCUS;
    const stats: GameStatistics = withAnalyses(new GameStatisticsBuilder(), recent, analyses, this.context.settings.assessment).build();
    const themes = new WeakPhaseRule().evaluate(stats).flatMap((finding) => (finding.kind === 'weak-phase' ? [finding.phase] : []));
    return { themes, ownPuzzleIds: new Set(analyses.flatMap((analysis) => analysis.puzzleIds)) };
  }
}

function withAnalyses(
  builder: GameStatisticsBuilder,
  games: readonly PlayerGame[],
  analyses: readonly GameAnalysis[],
  settings: AssessmentSettings,
): GameStatisticsBuilder {
  const byGame = new Map(analyses.map((analysis) => [analysis.gameId, analysis]));
  for (const game of games) {
    builder.addGame(game);
    const analysis = byGame.get(game.id);
    if (analysis !== undefined) builder.addAssessments(game, assessUserMoves(game, analysis, settings));
  }
  return builder;
}
