import type { GameRecord } from '../../domain/chess/GameRecord';

/** Puerto de entrada de partidas: un archivo PGN hoy, la API de Chess.com mañana. */
export interface GameSource {
  games(): AsyncIterable<GameRecord>;
}
