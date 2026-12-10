import type { Fen } from './Fen';
import type { UciMove } from './UciMove';

/** Una partida ya jugada, independiente del formato en el que llegó (PGN, API de Chess.com...). */
export interface GameRecord {
  readonly id: string;
  readonly url?: string;
  readonly initialFen: Fen;
  readonly moves: readonly UciMove[];
  readonly headers: Readonly<Record<string, string>>;
}
