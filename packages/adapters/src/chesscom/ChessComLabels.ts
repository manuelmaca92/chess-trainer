import type { GameEnding, GameResult, OpeningLabel, TimeClass, TimeControl } from '@chess-trainer/core';

const DRAW_CODES = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

const ENDINGS: Readonly<Record<string, GameEnding>> = {
  checkmated: 'checkmate',
  resigned: 'resignation',
  timeout: 'timeout',
  abandoned: 'abandonment',
};

const TIME_CLASSES: Readonly<Record<string, TimeClass>> = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'daily' };

/** La palabra con la que termina el nombre de una familia de aperturas ("Caro Kann Defense"). */
const FAMILY_WORDS = new Set(['Opening', 'Defense', 'Game', 'Gambit', 'Attack', 'System']);

export function resultOf(userCode: string): GameResult {
  if (userCode === 'win') return 'win';
  return DRAW_CODES.has(userCode) ? 'draw' : 'loss';
}

/** Cómo terminó, según el código de quien no ganó. */
export function endingOf(loserCode: string): GameEnding {
  return DRAW_CODES.has(loserCode) ? 'draw' : (ENDINGS[loserCode] ?? 'other');
}

export function timeClassOf(raw: string): TimeClass | undefined {
  return TIME_CLASSES[raw];
}

/** "300" → 5 min; "180+2" → 3 min + 2 s; "1/86400" (correspondencia) no tiene reloj de partida. */
export function timeControlOf(raw: string): TimeControl | undefined {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(raw);
  if (!match) return undefined;
  return { baseSeconds: Number(match[1]), incrementSeconds: Number(match[2] ?? 0) };
}

/** Donde empiezan las jugadas en la URL: "-3...c5", "-4.d3" o "...5.Nf3". */
const MOVES_START = /\.{3}|-(?=\d)/;

/**
 * El nombre sale de la URL de la apertura: "Caro-Kann-Defense-Advance-Variation-3...c5" →
 * "Caro Kann Defense Advance Variation" (sin las jugadas), y la familia → "Caro Kann Defense".
 */
export function openingOf(ecoUrl: string | undefined, eco: string | undefined): OpeningLabel {
  const slug = ecoUrl?.split('/openings/')[1];
  if (slug === undefined) return eco === undefined ? {} : { eco };
  const nameWords = (safeDecode(slug).split(MOVES_START)[0] ?? '').split('-');
  const familyEnd = nameWords.findIndex((word) => FAMILY_WORDS.has(word));
  const name = nameWords.join(' ');
  const family = familyEnd === -1 ? name : nameWords.slice(0, familyEnd + 1).join(' ');
  return eco === undefined ? { name, family } : { eco, name, family };
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const CLOCK = /\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g;

/** Los segundos que quedaban tras cada jugada; vacío si no cuadran con las jugadas. */
export function clocksOf(pgn: string, moveCount: number): readonly number[] {
  const clocks = [...pgn.matchAll(CLOCK)].map(([, hours, minutes, seconds]) => Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds));
  return clocks.length === moveCount ? clocks : [];
}
