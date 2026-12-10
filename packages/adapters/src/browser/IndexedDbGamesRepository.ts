import type { GameAccount, GameAnalysis, GameRepository, PlayerGame, Puzzle, PuzzleCatalog } from '@chess-trainer/core';
import { STORES, completion, requestResult } from './ChessTrainerDatabase';

const ACCOUNT_KEY = 'current';

const GAME_STORES = [STORES.games, STORES.analyses, STORES.ownPuzzles] as const;

/**
 * Tus partidas, sus análisis y los puzzles propios en IndexedDB. También es un catálogo de puzzles:
 * el entrenador lo junta con los puzzles incluidos en la app.
 */
export class IndexedDbGamesRepository implements GameRepository, PuzzleCatalog {
  constructor(private readonly database: IDBDatabase) {}

  async account(): Promise<GameAccount | undefined> {
    // Los datos los escribe esta misma clase, por eso se confía en su forma.
    return (await requestResult(this.read(STORES.gameAccount).get(ACCOUNT_KEY))) as GameAccount | undefined;
  }

  saveAccount(account: GameAccount): Promise<void> {
    const transaction = this.database.transaction(STORES.gameAccount, 'readwrite');
    transaction.objectStore(STORES.gameAccount).put(account, ACCOUNT_KEY);
    return completion(transaction);
  }

  replaceAccount(account: GameAccount): Promise<void> {
    const transaction = this.database.transaction([STORES.gameAccount, ...GAME_STORES], 'readwrite');
    for (const store of GAME_STORES) transaction.objectStore(store).clear();
    transaction.objectStore(STORES.gameAccount).put(account, ACCOUNT_KEY);
    return completion(transaction);
  }

  saveGames(games: readonly PlayerGame[]): Promise<void> {
    return this.putAll(STORES.games, games);
  }

  async listGames(): Promise<readonly PlayerGame[]> {
    const games = (await requestResult(this.read(STORES.games).getAll())) as PlayerGame[];
    return games.sort((first, second) => second.playedAt.localeCompare(first.playedAt));
  }

  async listAnalyses(): Promise<readonly GameAnalysis[]> {
    return (await requestResult(this.read(STORES.analyses).getAll())) as GameAnalysis[];
  }

  saveAnalysis(analysis: GameAnalysis, puzzles: readonly Puzzle[]): Promise<void> {
    const transaction = this.database.transaction([STORES.analyses, STORES.ownPuzzles], 'readwrite');
    transaction.objectStore(STORES.analyses).put(analysis);
    const store = transaction.objectStore(STORES.ownPuzzles);
    for (const puzzle of puzzles) store.put(puzzle);
    return completion(transaction);
  }

  async load(): Promise<readonly Puzzle[]> {
    return (await requestResult(this.read(STORES.ownPuzzles).getAll())) as Puzzle[];
  }

  private read(store: string): IDBObjectStore {
    return this.database.transaction(store, 'readonly').objectStore(store);
  }

  private putAll(store: string, values: readonly unknown[]): Promise<void> {
    const transaction = this.database.transaction(store, 'readwrite');
    const objectStore = transaction.objectStore(store);
    for (const value of values) objectStore.put(value);
    return completion(transaction);
  }
}
