import type { Color, GamePhase, ResultTally, TimeClass } from '@chess-trainer/core';
import { scoreOf } from '@chess-trainer/core';

const PHASE_LABELS: Readonly<Record<GamePhase, string>> = { opening: 'Apertura', middlegame: 'Medio juego', endgame: 'Final' };
const TIME_CLASS_LABELS: Readonly<Record<TimeClass, string>> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rápidas', daily: 'Diarias' };
const COLOR_LABELS: Readonly<Record<Color, string>> = { white: 'blancas', black: 'negras' };

const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });

export const phaseLabel = (phase: GamePhase): string => PHASE_LABELS[phase];
export const timeClassLabel = (timeClass: TimeClass): string => TIME_CLASS_LABELS[timeClass];
export const colorLabel = (color: Color): string => COLOR_LABELS[color];

/** 0,123 → "12 %", con un espacio que no se parte: el "%" nunca queda solo en otra línea. */
export function percent(fraction: number): string {
  return `${Math.round(fraction * 100)}\u00a0%`;
}

/** Una tasa por jugada, en errores cada 100 jugadas: 0,045 → "4,5". */
export function per100(rate: number): string {
  return decimal.format(rate * 100);
}

export function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

export function dateLabel(iso: string): string {
  return shortDate.format(new Date(iso));
}

/** "12 partidas · 7 G · 1 T · 4 P · 62 %" (G, T, P: ganadas, tablas, perdidas). */
export function tallyText(tally: ResultTally): string {
  return `${count(tally.games, 'partida', 'partidas')} · ${tally.wins} G · ${tally.draws} T · ${tally.losses} P · ${percent(scoreOf(tally))}`;
}

/** Número de jugada como en la planilla: "12." si mueven las blancas, "12..." si mueven las negras. */
export function moveLabel(moveNumber: number, color: Color): string {
  return `${moveNumber}${color === 'white' ? '.' : '...'}`;
}

/** Desde la posición inicial normal: ply 0 → "1.", ply 1 → "1...". */
export function moveLabelOfPly(ply: number): string {
  return moveLabel(Math.floor(ply / 2) + 1, ply % 2 === 0 ? 'white' : 'black');
}
