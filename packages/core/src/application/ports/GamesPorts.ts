import type { ChessEngine } from '../../domain/engine/ChessEngine';
import type { GameAnalysis } from '../../domain/games/MoveAssessment';
import type { PlayerGame } from '../../domain/games/PlayerGame';
import type { Puzzle } from '../../domain/puzzle/Puzzle';

export interface RecentGamesRequest {
  readonly maxGames: number;
  /** Solo las partidas terminadas después de esta fecha (ISO 8601): para importar solo lo nuevo. */
  readonly after?: string;
}

/** Puerto: de dónde salen tus partidas (hoy, la API pública de Chess.com). */
export interface GameArchive {
  /** De la más reciente a la más antigua. Lanza PlayerNotFoundError si la cuenta no existe. */
  recentGames(username: string, request: RecentGamesRequest): Promise<readonly PlayerGame[]>;
}

export class PlayerNotFoundError extends Error {
  constructor(readonly username: string) {
    super(`No se encontró la cuenta "${username}". Revisa que esté bien escrita.`);
    this.name = 'PlayerNotFoundError';
  }
}

export interface GameAccount {
  readonly username: string;
  /** Última importación, en ISO 8601. */
  readonly importedAt: string;
}

/** Puerto: dónde se guardan tus partidas, sus análisis y los puzzles que salieron de ellas. */
export interface GameRepository {
  account(): Promise<GameAccount | undefined>;
  saveAccount(account: GameAccount): Promise<void>;
  /** Cambia de cuenta: borra las partidas, los análisis y los puzzles de la anterior. */
  replaceAccount(account: GameAccount): Promise<void>;
  saveGames(games: readonly PlayerGame[]): Promise<void>;
  /** De la más reciente a la más antigua. */
  listGames(): Promise<readonly PlayerGame[]>;
  listAnalyses(): Promise<readonly GameAnalysis[]>;
  /** El análisis y sus puzzles se guardan juntos: o ambos, o ninguno. */
  saveAnalysis(analysis: GameAnalysis, puzzles: readonly Puzzle[]): Promise<void>;
}

/** Puerto: arranca el motor solo cuando hace falta (en el celular ocupa memoria y batería). */
export interface EngineLauncher {
  launch(): Promise<ChessEngine>;
}

/** Observer del análisis: la interfaz muestra el progreso sin que el caso de uso la conozca. */
export interface AnalysisObserver {
  gameStarted?(game: PlayerGame, index: number, total: number): void;
  gameAnalyzed?(game: PlayerGame, puzzles: number, index: number, total: number): void;
}
