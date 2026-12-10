import type { ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { PlayerGame } from '../../domain/games/PlayerGame';
import type { Clock } from '../ports/Clock';
import type { GameRepository } from '../ports/GamesPorts';
import type { GameInsightSettings } from './GameInsightSettings';

/** Lo que comparten los casos de uso de tus partidas. */
export interface GamesContext {
  readonly games: GameRepository;
  readonly positions: ChessPositionFactory;
  readonly clock: Clock;
  readonly settings: GameInsightSettings;
}

/** Las partidas que cuentan: las `maxGames` más recientes (la lista llega de la más reciente a la más antigua). */
export async function recentGames(context: GamesContext): Promise<readonly PlayerGame[]> {
  return (await context.games.listGames()).slice(0, context.settings.maxGames);
}
