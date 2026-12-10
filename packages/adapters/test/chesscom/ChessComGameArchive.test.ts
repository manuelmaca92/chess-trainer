import { PlayerNotFoundError } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { ChessComGameArchive, ChessComUnavailableError, clocksOf, openingOf, timeControlOf } from '../../src/index';

const API = 'https://api.test/pub';
const MONTHS = [`${API}/player/jugador/games/2026/10`, `${API}/player/jugador/games/2026/11`, `${API}/player/jugador/games/2026/12`];

function pgn(white: string, black: string, clocks = true): string {
  const clk = (time: string): string => (clocks ? ` {[%clk ${time}]}` : '');
  return [
    `[White "${white}"]`,
    `[Black "${black}"]`,
    '[Result "1-0"]',
    '[ECO "C55"]',
    '[ECOUrl "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3"]',
    '',
    `1. e4${clk('0:03:01.9')} 1... e5${clk('0:03:01.5')} 2. Nf3${clk('0:03:02.1')} 2... Nc6${clk('0:02:58')} 3. Bc4${clk('0:03:01')} 3... Nf6${clk('0:02:55.2')} 1-0`,
  ].join('\n');
}

interface GameOptions {
  readonly id: number;
  readonly endTime: number;
  readonly userColor?: 'white' | 'black';
  readonly userResult?: string;
  readonly opponentResult?: string;
  readonly rules?: string;
  readonly pgnText?: string;
}

function game({ id, endTime, userColor = 'white', userResult = 'win', opponentResult = 'resigned', rules = 'chess', pgnText }: GameOptions): unknown {
  const user = { username: 'Jugador', rating: 1200, result: userResult };
  const opponent = { username: 'Rival', rating: 1250, result: opponentResult };
  const [white, black] = userColor === 'white' ? [user, opponent] : [opponent, user];
  return {
    url: `https://www.chess.com/game/live/${id}`,
    pgn: pgnText ?? pgn(white.username, black.username),
    end_time: endTime,
    rated: true,
    rules,
    time_class: 'blitz',
    time_control: '180+2',
    white,
    black,
  };
}

/** Un día en segundos, para fechar las partidas de prueba. */
const DAY = 86_400;
const DEC_10 = Date.UTC(2026, 11, 10) / 1000;

function fakeApi(responses: Record<string, unknown>, statusOf: Record<string, number> = {}): { fetcher: (url: string) => Promise<Response>; requested: string[] } {
  const requested: string[] = [];
  const fetcher = (url: string): Promise<Response> => {
    requested.push(url);
    const status = statusOf[url] ?? (url in responses ? 200 : 404);
    return Promise.resolve(new Response(JSON.stringify(responses[url] ?? {}), { status }));
  };
  return { fetcher, requested };
}

const archives = { [`${API}/player/jugador/games/archives`]: { archives: MONTHS } };

describe('ChessComGameArchive', () => {
  it('traduce cada partida a tu lado del tablero: resultado, final, reloj y apertura', async () => {
    const { fetcher } = fakeApi({
      ...archives,
      [MONTHS[2] ?? '']: { games: [game({ id: 2, endTime: DEC_10, userColor: 'black', userResult: 'timeout', opponentResult: 'win' }), game({ id: 1, endTime: DEC_10 - DAY })] },
    });

    const [lostOnTime, won] = await new ChessComGameArchive(fetcher, { apiUrl: API, maxMonths: 24 }).recentGames('Jugador', { maxGames: 2 });

    expect(won).toMatchObject({
      id: 'https://www.chess.com/game/live/1',
      playedAt: '2026-12-09T00:00:00.000Z',
      timeClass: 'blitz',
      timeControl: { baseSeconds: 180, incrementSeconds: 2 },
      rated: true,
      userColor: 'white',
      userRating: 1200,
      opponent: { name: 'Rival', rating: 1250 },
      result: 'win',
      ending: 'resignation',
      opening: { eco: 'C55', name: 'Italian Game Two Knights Defense', family: 'Italian Game' },
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'],
      clocks: [181.9, 181.5, 182.1, 178, 181, 175.2],
    });
    expect(lostOnTime).toMatchObject({ userColor: 'black', result: 'loss', ending: 'timeout' });
  });

  it('recorre los meses del más reciente al más antiguo hasta tener suficientes y descarta lo que no es ajedrez clásico', async () => {
    const { fetcher, requested } = fakeApi({
      ...archives,
      [MONTHS[2] ?? '']: { games: [game({ id: 4, endTime: DEC_10, rules: 'chess960' }), game({ id: 3, endTime: DEC_10 - DAY, pgnText: 'esto no es PGN 1. Zz9' })] },
      [MONTHS[1] ?? '']: { games: [game({ id: 2, endTime: DEC_10 - 30 * DAY }), game({ id: 1, endTime: DEC_10 - 31 * DAY })] },
    });

    const games = await new ChessComGameArchive(fetcher, { apiUrl: API, maxMonths: 24 }).recentGames('JUGADOR', { maxGames: 2 });

    expect(games.map((entry) => entry.id.split('/').at(-1))).toEqual(['2', '1']);
    expect(requested).toEqual([`${API}/player/jugador/games/archives`, MONTHS[2], MONTHS[1]]);
  });

  it('con "after" trae solo lo nuevo y no sigue a los meses anteriores', async () => {
    const { fetcher, requested } = fakeApi({
      ...archives,
      [MONTHS[2] ?? '']: { games: [game({ id: 2, endTime: DEC_10 }), game({ id: 1, endTime: DEC_10 - DAY })] },
    });

    const games = await new ChessComGameArchive(fetcher, { apiUrl: API, maxMonths: 24 }).recentGames('jugador', {
      maxGames: 50,
      after: '2026-12-09T00:00:00.000Z',
    });

    expect(games.map((entry) => entry.id.split('/').at(-1))).toEqual(['2']);
    expect(requested).toHaveLength(2);
  });

  it('una cuenta que no existe y un Chess.com saturado dan errores distintos', async () => {
    const missing = fakeApi({});
    const busy = fakeApi(archives, { [`${API}/player/jugador/games/archives`]: 429 });

    await expect(new ChessComGameArchive(missing.fetcher, { apiUrl: API, maxMonths: 24 }).recentGames('nadie', { maxGames: 5 })).rejects.toBeInstanceOf(PlayerNotFoundError);
    await expect(new ChessComGameArchive(busy.fetcher, { apiUrl: API, maxMonths: 24 }).recentGames('jugador', { maxGames: 5 })).rejects.toBeInstanceOf(
      ChessComUnavailableError,
    );
  });
});

describe('Etiquetas de Chess.com', () => {
  it('saca el nombre y la familia de la apertura de su URL, sin las jugadas', () => {
    expect(openingOf('https://www.chess.com/openings/Modern-Defense-Averbakh-Variation-4...Nd7-5.Be2-e5', 'A42')).toEqual({
      eco: 'A42',
      name: 'Modern Defense Averbakh Variation',
      family: 'Modern Defense',
    });
    expect(openingOf('https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...c5', undefined)).toEqual({
      name: 'Queens Pawn Opening Accelerated London System',
      family: 'Queens Pawn Opening',
    });
    expect(openingOf('https://www.chess.com/openings/Sicilian-Defense-Chekhover-Variation...8.Bg5-e6', 'B53')).toMatchObject({
      name: 'Sicilian Defense Chekhover Variation',
      family: 'Sicilian Defense',
    });
    expect(openingOf(undefined, 'B10')).toEqual({ eco: 'B10' });
  });

  it('entiende los ritmos y descarta relojes que no cuadran con las jugadas', () => {
    expect([timeControlOf('300'), timeControlOf('1/86400')]).toEqual([{ baseSeconds: 300, incrementSeconds: 0 }, undefined]);
    expect(clocksOf('1. e4 {[%clk 0:01:00]} 1... e5', 2)).toEqual([]);
  });
});
