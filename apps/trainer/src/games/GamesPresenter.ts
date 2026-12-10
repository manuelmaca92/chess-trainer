import type { AnalysisObserver, GameInsights, GameStatus } from '@chess-trainer/core';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import type { GamesView, KeepAwake } from './GamesPorts';

export interface GamesDependencies {
  readonly insights: GameInsights;
  readonly view: GamesView;
  readonly keepAwake: KeepAwake;
}

/** Presenter de "Mi juego": importar tus partidas, analizarlas (con pausa) y mostrar tu perfil. */
export class GamesPresenter {
  private readonly runner: ExclusiveRunner;
  private cancellation: { isCancellationRequested: boolean } | undefined;

  constructor(private readonly dependencies: GamesDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showMessage({ kind: 'error', message });
    });
  }

  start(): Promise<void> {
    const { view } = this.dependencies;
    view.onImport((username) => void this.runner.run(() => this.importGames(username)));
    view.onAnalyze(() => void this.runner.run(() => this.analyze()));
    view.onPause(() => {
      this.pause();
    });
    return this.runner.run(() => this.refresh());
  }

  private async importGames(username: string): Promise<void> {
    const { insights, view } = this.dependencies;
    view.showMessage({ kind: 'importing', username: username.trim() });
    const summary = await insights.importGames(username);
    await this.refresh();
    view.showMessage({ kind: 'imported', ...summary });
  }

  private async analyze(): Promise<void> {
    const { insights, view, keepAwake } = this.dependencies;
    const cancellation = { isCancellationRequested: false };
    this.cancellation = cancellation;
    view.showMessage({ kind: 'starting-engine' });
    try {
      await this.refreshStatus();
      await keepAwake.acquire();
      const summary = await insights.analyze(this.progressObserver(), cancellation);
      view.showMessage({ kind: 'analyzed', analyzed: summary.analyzed, puzzles: summary.puzzles, remaining: summary.remaining });
    } finally {
      this.cancellation = undefined;
      await keepAwake.release();
      await this.refresh();
    }
  }

  /** El progreso y el perfil se actualizan con cada partida analizada. */
  private progressObserver(): AnalysisObserver {
    const { view } = this.dependencies;
    let puzzles = 0;
    return {
      gameStarted: (_game, index, total) => {
        view.showMessage({ kind: 'analyzing', current: index + 1, total, puzzles });
      },
      gameAnalyzed: (_game, found) => {
        puzzles += found;
        this.refresh().catch((error: unknown) => {
          view.showMessage({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
        });
      },
    };
  }

  private pause(): void {
    if (this.cancellation === undefined) return;
    this.cancellation.isCancellationRequested = true;
    this.dependencies.view.showMessage({ kind: 'pausing' });
  }

  private async refresh(): Promise<void> {
    const { insights, view } = this.dependencies;
    const status = await this.refreshStatus();
    view.showProfile(status.games > 0 ? await insights.profile() : undefined);
  }

  private async refreshStatus(): Promise<GameStatus> {
    const status = await this.dependencies.insights.status();
    this.dependencies.view.showStatus(status, this.cancellation !== undefined);
    return status;
  }
}
