import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { CancellationToken } from '../ports/CancellationToken';
import type { Clock } from '../ports/Clock';
import type { EngineLauncher } from '../ports/EnginePorts';
import type { AnalysisObserver, GameAccount, GameArchive, GameRepository } from '../ports/GamesPorts';
import type { RepertoireRepository } from '../ports/OpeningsPorts';
import type { TrainingFocusSource } from '../training/PuzzleSelection';
import { AnalyzeGames, type AnalysisSummary } from './AnalyzeGames';
import { BuildWeaknessProfile, GamesTrainingFocus } from './BuildWeaknessProfile';
import { DEFAULT_GAME_INSIGHT_SETTINGS, type GameInsightSettings } from './GameInsightSettings';
import { recentGames, type GamesContext } from './GamesContext';
import { ImportGames, type ImportSummary } from './ImportGames';
import type { PlayerProfile } from './PlayerProfile';

export interface GameStatus {
  readonly account?: GameAccount;
  /** Partidas que cuentan para el perfil (las más recientes). */
  readonly games: number;
  readonly analyzed: number;
  readonly pending: number;
  readonly ownPuzzles: number;
}

/** Facade: lo que la interfaz necesita de tus partidas, sin conocer cada caso de uso. */
export interface GameInsights {
  status(): Promise<GameStatus>;
  importGames(username: string): Promise<ImportSummary>;
  analyze(observer?: AnalysisObserver, cancellation?: CancellationToken): Promise<AnalysisSummary>;
  profile(): Promise<PlayerProfile>;
  /** Para que el entrenador de puzzles tenga en cuenta tus partidas. */
  readonly focus: TrainingFocusSource;
}

export interface GameInsightsDependencies {
  readonly archive: GameArchive;
  readonly games: GameRepository;
  readonly repertoires: RepertoireRepository;
  readonly launcher: EngineLauncher;
  readonly positions: ChessPositionFactory;
  readonly clock: Clock;
  readonly settings?: GameInsightSettings;
}

export function createGameInsights(dependencies: GameInsightsDependencies): GameInsights {
  const context: GamesContext = { ...dependencies, settings: dependencies.settings ?? DEFAULT_GAME_INSIGHT_SETTINGS };
  const importer = new ImportGames(context, dependencies.archive);
  const analyzer = new AnalyzeGames(context, dependencies.launcher);
  const profile = new BuildWeaknessProfile(context, dependencies.repertoires);
  return {
    status: () => statusOf(context, analyzer),
    importGames: (username) => importer.execute(username),
    analyze: (observer, cancellation) => analyzer.execute(observer, cancellation),
    profile: () => profile.execute(),
    focus: new GamesTrainingFocus(context),
  };
}

async function statusOf(context: GamesContext, analyzer: AnalyzeGames): Promise<GameStatus> {
  const [account, games, analyses, pending] = await Promise.all([
    context.games.account(),
    recentGames(context),
    context.games.listAnalyses(),
    analyzer.pending(),
  ]);
  const ownPuzzles = analyses.reduce((sum, analysis) => sum + analysis.puzzleIds.length, 0);
  return { account, games: games.length, analyzed: games.length - pending.length, pending: pending.length, ownPuzzles };
}
