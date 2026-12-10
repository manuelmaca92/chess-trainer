import type { Color, PlayerGame } from '@chess-trainer/core';
import type { PgnGameParser } from '../pgn/PgnGameParser';
import type { ChessComGame, ChessComPlayer } from './ChessComJson';
import { clocksOf, endingOf, openingOf, resultOf, timeClassOf, timeControlOf } from './ChessComLabels';

/** Traduce una partida de Chess.com a una partida tuya del dominio (anti-corruption layer). */
export class ChessComGameMapper {
  constructor(private readonly parser: PgnGameParser) {}

  /** undefined si no es ajedrez clásico, no la jugaste tú o su PGN no se puede leer. */
  toPlayerGame(raw: ChessComGame, username: string): PlayerGame | undefined {
    const userColor = colorOf(raw, username);
    const timeClass = timeClassOf(raw.time_class);
    if (raw.rules !== 'chess' || userColor === undefined || timeClass === undefined) return undefined;
    const record = this.tryParse(raw.pgn);
    if (record === undefined) return undefined;
    const user = raw[userColor];
    const opponent = raw[userColor === 'white' ? 'black' : 'white'];
    return {
      id: raw.url,
      url: raw.url,
      playedAt: new Date(raw.end_time * 1000).toISOString(),
      timeClass,
      timeControl: timeControlOf(raw.time_control),
      rated: raw.rated ?? false,
      userColor,
      userRating: user.rating,
      opponent: { name: opponent.username, rating: opponent.rating },
      ...outcomeOf(user, opponent),
      opening: openingOf(record.headers.ECOUrl ?? raw.eco, record.headers.ECO),
      initialFen: record.initialFen,
      moves: record.moves,
      clocks: clocksOf(raw.pgn, record.moves.length),
    };
  }

  private tryParse(pgn: string): ReturnType<PgnGameParser['parse']> | undefined {
    try {
      return this.parser.parse(pgn);
    } catch {
      return undefined;
    }
  }
}

function colorOf(raw: ChessComGame, username: string): Color | undefined {
  const name = username.toLowerCase();
  if (raw.white.username.toLowerCase() === name) return 'white';
  return raw.black.username.toLowerCase() === name ? 'black' : undefined;
}

function outcomeOf(user: ChessComPlayer, opponent: ChessComPlayer): Pick<PlayerGame, 'result' | 'ending'> {
  const result = resultOf(user.result);
  return { result, ending: endingOf(result === 'win' ? opponent.result : user.result) };
}
