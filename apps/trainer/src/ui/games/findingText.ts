import type { Finding } from '@chess-trainer/core';
import { colorLabel, count, per100, percent } from './gamesFormat';

export interface FindingText {
  readonly title: string;
  readonly detail: string;
  readonly advice: string;
}

type FindingKind = Finding['kind'];
type FindingOf<K extends FindingKind> = Extract<Finding, { kind: K }>;

const PHASE_NAMES = { opening: 'la apertura', middlegame: 'el medio juego', endgame: 'el final' } as const;

const PHASE_ADVICE = {
  opening: 'Practica tus líneas en la pestaña Aperturas y, en las partidas, desarrolla las piezas antes de atacar.',
  middlegame: 'Te saldrán más puzzles de medio juego. Antes de mover, revisa jaques, capturas y amenazas de los dos bandos.',
  endgame: 'Te saldrán más puzzles de finales. Repasa los finales básicos de peones y de torres.',
} as const;

/** Cada tipo de hallazgo tiene su texto: un Record sobre la unión obliga a escribir el de cada tipo nuevo. */
const TEXTS: { readonly [K in FindingKind]: (finding: FindingOf<K>) => FindingText } = {
  'weak-phase': ({ phase, rate, averageRate }) => ({
    title: `Fallas más en ${PHASE_NAMES[phase]}`,
    detail: `${per100(rate)} errores cada 100 jugadas en esa fase, frente a ${per100(averageRate)} en el conjunto de tus partidas.`,
    advice: PHASE_ADVICE[phase],
  }),
  'time-pressure': ({ pressuredRate, calmRate }) => ({
    title: 'Con poco tiempo, tus errores se disparan',
    detail: `${per100(pressuredRate)} errores cada 100 jugadas con apuro de tiempo, frente a ${per100(calmRate)} con tiempo de sobra.`,
    advice: 'Juega más rápido las jugadas obvias de la apertura y prueba ritmos con incremento (3+2, 10+5).',
  }),
  'lost-on-time': ({ lossesOnTime, losses }) => ({
    title: 'Pierdes muchas partidas por tiempo',
    detail: `${lossesOnTime} de tus ${count(losses, 'derrota', 'derrotas')} fueron por tiempo.`,
    advice: 'Guarda tiempo para el final: no gastes minutos en posiciones que ya conoces.',
  }),
  'thrown-advantages': ({ count: errors, games }) => ({
    title: 'Dejas escapar partidas ganadas',
    detail: `${count(errors, 'error grave', 'errores graves')} con la partida ganada en ${count(games, 'partida analizada', 'partidas analizadas')}.`,
    advice: 'Con ventaja, simplifica: cambia piezas, protege tu rey y mira qué amenaza el rival antes de mover.',
  }),
  'weak-opening': ({ family, color, games, score }) => ({
    title: `${family} con ${colorLabel(color)} te cuesta`,
    detail: `Sacas ${percent(score)} de los puntos en ${count(games, 'partida', 'partidas')}.`,
    advice: 'Añade un repertorio para esa salida en la pestaña Aperturas.',
  }),
  'repertoire-deviations': ({ positions, games }) => ({
    title: 'Te sales de tu repertorio',
    detail: `En ${count(positions, 'posición', 'posiciones')} jugaste otra cosa (${count(games, 'partida', 'partidas')}).`,
    advice: 'Abajo ves dónde; repasa esas líneas en la pestaña Aperturas.',
  }),
};

export function findingText(finding: Finding): FindingText {
  const text = TEXTS[finding.kind] as (finding: Finding) => FindingText;
  return text(finding);
}
