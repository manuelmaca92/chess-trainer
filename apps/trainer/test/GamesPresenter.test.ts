import {
  GameStatisticsBuilder,
  NO_FOCUS,
  PlayerNotFoundError,
  type AnalysisObserver,
  type AnalysisSummary,
  type CancellationToken,
  type GameInsights,
  type GameStatus,
  type ImportSummary,
  type PlayerGame,
  type PlayerProfile,
} from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import type { GamesMessage, GamesView, KeepAwake } from '../src/games/GamesPorts';
import { GamesPresenter } from '../src/games/GamesPresenter';
import { settle } from './support/openingsFakes';

const PROFILE: PlayerProfile = { ...new GameStatisticsBuilder().build(), findings: [], costliestMistakes: [] };
const NO_GAMES: GameStatus = { games: 0, analyzed: 0, pending: 0, ownPuzzles: 0 };

/** Fachada de prueba: el análisis avanza partida a partida cuando el test lo indica. */
class FakeInsights implements GameInsights {
  current: GameStatus = NO_GAMES;
  importResult: Promise<ImportSummary> = Promise.resolve({ added: 3, total: 3 });
  readonly focus = { load: () => Promise.resolve(NO_FOCUS) };
  private nextGame: (() => void) | undefined;

  status(): Promise<GameStatus> {
    return Promise.resolve(this.current);
  }

  async importGames(): Promise<ImportSummary> {
    const summary = await this.importResult;
    this.current = { account: { username: 'jugador', importedAt: '2026-12-10T12:00:00.000Z' }, games: 3, analyzed: 0, pending: 3, ownPuzzles: 0 };
    return summary;
  }

  async analyze(observer: AnalysisObserver = {}, cancellation?: CancellationToken): Promise<AnalysisSummary> {
    const total = this.current.pending;
    let analyzed = 0;
    while (analyzed < total && cancellation?.isCancellationRequested !== true) {
      observer.gameStarted?.({} as PlayerGame, analyzed, total);
      await new Promise<void>((resolve) => (this.nextGame = resolve));
      analyzed++;
      this.current = { ...this.current, analyzed, pending: total - analyzed, ownPuzzles: analyzed };
      observer.gameAnalyzed?.({} as PlayerGame, 1, analyzed - 1, total);
    }
    return { analyzed, puzzles: analyzed, remaining: total - analyzed, cancelled: analyzed < total };
  }

  profile(): Promise<PlayerProfile> {
    return Promise.resolve(PROFILE);
  }

  async finishGame(): Promise<void> {
    this.nextGame?.();
    await settle();
  }
}

class RecordingView implements GamesView {
  readonly messages: GamesMessage[] = [];
  readonly statuses: { status: GameStatus; analyzing: boolean }[] = [];
  profile: PlayerProfile | undefined | 'nunca' = 'nunca';
  importHandler: (username: string) => void = () => undefined;
  analyzeHandler: () => void = () => undefined;
  pauseHandler: () => void = () => undefined;

  onImport(handler: (username: string) => void): void {
    this.importHandler = handler;
  }

  onAnalyze(handler: () => void): void {
    this.analyzeHandler = handler;
  }

  onPause(handler: () => void): void {
    this.pauseHandler = handler;
  }

  showStatus(status: GameStatus, analyzing: boolean): void {
    this.statuses.push({ status, analyzing });
  }

  showMessage(message: GamesMessage): void {
    this.messages.push(message);
  }

  showProfile(profile: PlayerProfile | undefined): void {
    this.profile = profile;
  }

  lastMessage(): GamesMessage | undefined {
    return this.messages.at(-1);
  }
}

class FakeKeepAwake implements KeepAwake {
  readonly calls: string[] = [];

  acquire(): Promise<void> {
    this.calls.push('acquire');
    return Promise.resolve();
  }

  release(): Promise<void> {
    this.calls.push('release');
    return Promise.resolve();
  }
}

async function setUp(): Promise<{ insights: FakeInsights; view: RecordingView; keepAwake: FakeKeepAwake }> {
  const insights = new FakeInsights();
  const view = new RecordingView();
  const keepAwake = new FakeKeepAwake();
  await new GamesPresenter({ insights, view, keepAwake }).start();
  return { insights, view, keepAwake };
}

describe('GamesPresenter', () => {
  it('sin partidas muestra el estado vacío', async () => {
    const { view } = await setUp();

    expect(view.statuses).toEqual([{ status: NO_GAMES, analyzing: false }]);
    expect(view.profile).toBeUndefined();
  });

  it('importa las partidas y muestra el perfil', async () => {
    const { view } = await setUp();

    view.importHandler(' jugador ');
    await settle();

    expect(view.messages).toEqual([
      { kind: 'importing', username: 'jugador' },
      { kind: 'imported', added: 3, total: 3 },
    ]);
    expect(view.profile).toBe(PROFILE);
  });

  it('analiza con progreso, se puede pausar y mantiene la pantalla encendida solo mientras analiza', async () => {
    const { insights, view, keepAwake } = await setUp();
    view.importHandler('jugador');
    await settle();

    view.analyzeHandler();
    await settle();
    expect(view.lastMessage()).toEqual({ kind: 'analyzing', current: 1, total: 3, puzzles: 0 });
    expect(view.statuses.at(-1)?.analyzing).toBe(true);

    await insights.finishGame();
    expect(view.lastMessage()).toEqual({ kind: 'analyzing', current: 2, total: 3, puzzles: 1 });

    view.pauseHandler();
    expect(view.lastMessage()).toEqual({ kind: 'pausing' });
    await insights.finishGame();

    expect(view.lastMessage()).toEqual({ kind: 'analyzed', analyzed: 2, puzzles: 2, remaining: 1 });
    expect(view.statuses.at(-1)).toMatchObject({ status: { analyzed: 2, pending: 1 }, analyzing: false });
    expect(keepAwake.calls).toEqual(['acquire', 'release']);
  });

  it('mientras analiza no acepta otra importación', async () => {
    const { insights, view } = await setUp();
    view.importHandler('jugador');
    await settle();
    view.analyzeHandler();
    await settle();

    view.importHandler('otra');
    await settle();

    expect(view.messages.filter((message) => message.kind === 'importing')).toHaveLength(1);
    view.pauseHandler();
    await insights.finishGame();
  });

  it('muestra los errores, como una cuenta que no existe', async () => {
    const { insights, view } = await setUp();
    insights.importResult = Promise.reject(new PlayerNotFoundError('nadie'));

    view.importHandler('nadie');
    await settle();

    expect(view.lastMessage()).toEqual({ kind: 'error', message: 'No se encontró la cuenta "nadie". Revisa que esté bien escrita.' });
  });
});
