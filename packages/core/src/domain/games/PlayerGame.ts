import type { Color } from '../chess/Color';
import type { Fen } from '../chess/Fen';
import type { GameRecord } from '../chess/GameRecord';
import type { UciMove } from '../chess/UciMove';
import { clamp } from '../shared/numbers';

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily';

export const TIME_CLASSES: readonly TimeClass[] = ['bullet', 'blitz', 'rapid', 'daily'];

export type GameResult = 'win' | 'draw' | 'loss';

/** Cómo terminó la partida (para el perfil importa sobre todo perder por tiempo). */
export type GameEnding = 'checkmate' | 'resignation' | 'timeout' | 'abandonment' | 'draw' | 'other';

export interface TimeControl {
  readonly baseSeconds: number;
  readonly incrementSeconds: number;
}

export interface OpeningLabel {
  readonly eco?: string;
  /** Nombre completo, por ejemplo "Caro Kann Defense Advance Variation". */
  readonly name?: string;
  /** La familia, por ejemplo "Caro Kann Defense": agrupa las variantes en el perfil. */
  readonly family?: string;
}

/** Una partida tuya, vista desde tu lado del tablero. */
export interface PlayerGame {
  readonly id: string;
  readonly url: string;
  /** Fecha y hora de fin, en ISO 8601. */
  readonly playedAt: string;
  readonly timeClass: TimeClass;
  /** No existe en las partidas por correspondencia (daily). */
  readonly timeControl?: TimeControl;
  readonly rated: boolean;
  readonly userColor: Color;
  readonly userRating: number;
  readonly opponent: { readonly name: string; readonly rating: number };
  readonly result: GameResult;
  readonly ending: GameEnding;
  readonly opening: OpeningLabel;
  readonly initialFen: Fen;
  readonly moves: readonly UciMove[];
  /** Segundos que le quedaban a quien movió, tras cada jugada; vacío si la partida no los trae. */
  readonly clocks: readonly number[];
}

/** El formato que entienden el escáner de errores y el generador de puzzles. */
export function toGameRecord(game: PlayerGame): GameRecord {
  return { id: game.id, url: game.url, initialFen: game.initialFen, moves: game.moves, headers: {} };
}

/** Por debajo de este tiempo (el 10 % del inicial, entre 10 y 60 segundos) se juega con apuro. */
export function timePressureThreshold(control: TimeControl): number {
  return clamp(control.baseSeconds * 0.1, 10, 60);
}
