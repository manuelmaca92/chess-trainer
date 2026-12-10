import {
  PlayerNotFoundError,
  Score,
  type GameAccount,
  type GameAnalysis,
  type GameArchive,
  type GameRepository,
  type PlayerGame,
  type Puzzle,
  type PuzzleCatalog,
  type RecentGamesRequest,
} from '../../src/index';
import { MoveSetBoard, line } from './MoveSetBoard';

export class InMemoryGameRepository implements GameRepository, PuzzleCatalog {
  current: GameAccount | undefined;
  readonly games = new Map<string, PlayerGame>();
  readonly analyses = new Map<string, GameAnalysis>();
  readonly puzzles = new Map<string, Puzzle>();

  account(): Promise<GameAccount | undefined> {
    return Promise.resolve(this.current);
  }

  saveAccount(account: GameAccount): Promise<void> {
    this.current = account;
    return Promise.resolve();
  }

  replaceAccount(account: GameAccount): Promise<void> {
    this.games.clear();
    this.analyses.clear();
    this.puzzles.clear();
    return this.saveAccount(account);
  }

  saveGames(games: readonly PlayerGame[]): Promise<void> {
    for (const game of games) this.games.set(game.id, game);
    return Promise.resolve();
  }

  listGames(): Promise<readonly PlayerGame[]> {
    return Promise.resolve([...this.games.values()].sort((a, b) => b.playedAt.localeCompare(a.playedAt)));
  }

  listAnalyses(): Promise<readonly GameAnalysis[]> {
    return Promise.resolve([...this.analyses.values()]);
  }

  saveAnalysis(analysis: GameAnalysis, puzzles: readonly Puzzle[]): Promise<void> {
    this.analyses.set(analysis.gameId, analysis);
    for (const puzzle of puzzles) this.puzzles.set(puzzle.id, puzzle);
    return Promise.resolve();
  }

  load(): Promise<readonly Puzzle[]> {
    return Promise.resolve([...this.puzzles.values()]);
  }
}

/** Archivo de partidas de prueba: devuelve las de la cuenta pedida, más recientes primero. */
export class FakeArchive implements GameArchive {
  readonly requests: { username: string; request: RecentGamesRequest }[] = [];

  constructor(readonly gamesByUser: Map<string, PlayerGame[]>) {}

  recentGames(username: string, request: RecentGamesRequest): Promise<readonly PlayerGame[]> {
    this.requests.push({ username, request });
    const games = this.gamesByUser.get(username.toLowerCase());
    if (games === undefined) return Promise.reject(new PlayerNotFoundError(username));
    const after = request.after;
    const newer = after === undefined ? games : games.filter((game) => game.playedAt > after);
    return Promise.resolve(newer.slice(0, request.maxGames));
  }
}

let sequence = 0;

/** Una partida de prueba sobre el tablero de conjuntos de jugadas (MoveSetBoard). */
export function playerGame(overrides: Partial<PlayerGame> = {}): PlayerGame {
  sequence++;
  return {
    id: `partida-${sequence}`,
    url: `https://example.test/partida/${sequence}`,
    playedAt: `2026-12-01T10:${String(sequence % 60).padStart(2, '0')}:00.000Z`,
    timeClass: 'blitz',
    timeControl: { baseSeconds: 180, incrementSeconds: 0 },
    rated: true,
    userColor: 'white',
    userRating: 1200,
    opponent: { name: 'rival', rating: 1210 },
    result: 'win',
    ending: 'resignation',
    opening: { eco: 'D00', name: 'Queens Pawn Opening Accelerated London System', family: 'Queens Pawn Opening' },
    initialFen: MoveSetBoard.START,
    moves: line('d2d4 d7d5 c1f4 g8f6'),
    clocks: [],
    ...overrides,
  };
}

/** Un análisis en el que todas las posiciones valen `scores[i]` centipeones para quien mueve. */
export function analysisOf(game: PlayerGame, scores: readonly number[], material = 40): GameAnalysis {
  return {
    gameId: game.id,
    analyzedAt: '2026-12-02T00:00:00.000Z',
    evaluations: scores.map((centipawns) => ({ score: Score.centipawns(centipawns).toRecord(), material })),
    puzzleIds: [],
  };
}
