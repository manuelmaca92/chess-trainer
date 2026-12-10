import { PlayerNotFoundError, type GameArchive, type PlayerGame, type RecentGamesRequest } from '@chess-trainer/core';
import type { Fetcher } from '../catalog/FetchPuzzleCatalog';
import { PgnGameParser } from '../pgn/PgnGameParser';
import { ChessComGameMapper } from './ChessComGameMapper';
import { readArchiveList, readMonthGames, type ChessComGame } from './ChessComJson';

export interface ChessComArchiveOptions {
  readonly apiUrl: string;
  /** Cuántos meses hacia atrás se buscan como máximo (cada mes es una petición). */
  readonly maxMonths: number;
}

export const DEFAULT_CHESS_COM_OPTIONS: ChessComArchiveOptions = { apiUrl: 'https://api.chess.com/pub', maxMonths: 24 };

const globalFetch: Fetcher = (url) => fetch(url);

export class ChessComUnavailableError extends Error {
  constructor(readonly status: number) {
    super(status === 429 ? 'Chess.com pide esperar un momento antes de volver a consultar.' : `Chess.com no respondió bien (HTTP ${status}). Intenta más tarde.`);
    this.name = 'ChessComUnavailableError';
  }
}

/**
 * Tus partidas desde la API pública de Chess.com (no necesita contraseña). Recorre los archivos
 * mensuales de uno en uno, del más reciente al más antiguo, como pide Chess.com.
 */
export class ChessComGameArchive implements GameArchive {
  private readonly mapper = new ChessComGameMapper(new PgnGameParser());

  constructor(
    private readonly fetcher: Fetcher = globalFetch,
    private readonly options: ChessComArchiveOptions = DEFAULT_CHESS_COM_OPTIONS,
  ) {}

  async recentGames(username: string, request: RecentGamesRequest): Promise<readonly PlayerGame[]> {
    const months = readArchiveList(await this.getJson(`${this.options.apiUrl}/player/${encodeURIComponent(username.toLowerCase())}/games/archives`, username));
    const games: PlayerGame[] = [];
    for (const month of months.slice(-this.options.maxMonths).reverse()) {
      const raw = readMonthGames(await this.getJson(month, username));
      const fresh = request.after === undefined ? raw : raw.filter((game) => playedAt(game) > (request.after ?? ''));
      games.push(...fresh.flatMap((game) => this.mapper.toPlayerGame(game, username) ?? []));
      if (games.length >= request.maxGames || fresh.length < raw.length) break;
    }
    return games.slice(0, request.maxGames);
  }

  private async getJson(url: string, username: string): Promise<unknown> {
    const response = await this.fetcher(url);
    if (response.status === 404) throw new PlayerNotFoundError(username);
    if (!response.ok) throw new ChessComUnavailableError(response.status);
    return response.json();
  }
}

function playedAt(game: ChessComGame): string {
  return new Date(game.end_time * 1000).toISOString();
}
