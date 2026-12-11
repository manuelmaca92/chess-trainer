import type { PlayerGame } from '../../domain/games/PlayerGame';
import { NEVER_CANCELLED, OperationCancelledError, type CancellationToken } from '../ports/CancellationToken';
import type { EngineLauncher } from '../ports/EnginePorts';
import type { AnalysisObserver } from '../ports/GamesPorts';
import { GameAnalyst } from './GameAnalyst';
import { recentGames, type GamesContext } from './GamesContext';

export interface AnalysisSummary {
  readonly analyzed: number;
  readonly puzzles: number;
  readonly remaining: number;
  readonly cancelled: boolean;
}

interface Progress {
  analyzed: number;
  puzzles: number;
}

/**
 * Caso de uso: analiza las partidas recientes que aún no tienen análisis, de la más reciente a la
 * más antigua. Cada partida se guarda al terminarla: si se interrumpe, se sigue donde quedó.
 */
export class AnalyzeGames {
  constructor(
    private readonly context: GamesContext,
    private readonly launcher: EngineLauncher,
  ) {}

  async pending(): Promise<readonly PlayerGame[]> {
    const [games, analyses] = await Promise.all([recentGames(this.context), this.context.games.listAnalyses()]);
    const analyzed = new Set(analyses.map((analysis) => analysis.gameId));
    return games.filter((game) => !analyzed.has(game.id));
  }

  async execute(observer: AnalysisObserver = {}, cancellation: CancellationToken = NEVER_CANCELLED): Promise<AnalysisSummary> {
    const queue = await this.pending();
    const progress: Progress = { analyzed: 0, puzzles: 0 };
    if (queue.length > 0) await this.analyseQueue(queue, observer, cancellation, progress);
    return { ...progress, remaining: queue.length - progress.analyzed, cancelled: cancellation.isCancellationRequested };
  }

  private async analyseQueue(
    queue: readonly PlayerGame[],
    observer: AnalysisObserver,
    cancellation: CancellationToken,
    progress: Progress,
  ): Promise<void> {
    const engine = await this.launcher.launch();
    const analyst = new GameAnalyst(engine, this.context);
    try {
      for (const [index, game] of queue.entries()) {
        if (cancellation.isCancellationRequested) break;
        observer.gameStarted?.(game, index, queue.length);
        const { analysis, puzzles } = await analyst.analyse(game, cancellation);
        await this.context.games.saveAnalysis(analysis, puzzles);
        progress.analyzed++;
        progress.puzzles += puzzles.length;
        observer.gameAnalyzed?.(game, puzzles.length, index, queue.length);
      }
    } catch (error) {
      if (!(error instanceof OperationCancelledError)) throw error;
    } finally {
      await engine.dispose();
    }
  }
}
