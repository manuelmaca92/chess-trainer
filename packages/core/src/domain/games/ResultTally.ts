import type { GameResult } from './PlayerGame';

/** Value object: partidas ganadas, tablas y perdidas. */
export interface ResultTally {
  readonly games: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
}

export const EMPTY_TALLY: ResultTally = { games: 0, wins: 0, draws: 0, losses: 0 };

const FIELD: Readonly<Record<GameResult, 'wins' | 'draws' | 'losses'>> = { win: 'wins', draw: 'draws', loss: 'losses' };

export function withResult(tally: ResultTally, result: GameResult): ResultTally {
  const field = FIELD[result];
  return { ...tally, games: tally.games + 1, [field]: tally[field] + 1 };
}

/** Puntuación de 0 a 1, como en un torneo: la victoria vale 1 y las tablas 0,5. */
export function scoreOf(tally: ResultTally): number {
  return tally.games === 0 ? 0 : (tally.wins + tally.draws / 2) / tally.games;
}

/** Errores (imprecisiones aparte) sobre jugadas, en tanto por uno. */
export function rateOf(errors: number, moves: number): number {
  return moves === 0 ? 0 : errors / moves;
}
