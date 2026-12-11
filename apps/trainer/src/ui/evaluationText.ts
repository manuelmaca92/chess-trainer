import type { Color, ScoreRecord } from '@chess-trainer/core';
import type { LineEvaluation } from '../openings/OpeningsPorts';

/** Hasta cuántos centipeones (desde tu lado) es igualdad, ventaja ligera o ventaja clara; más, decisiva. */
const ADVANTAGE_LIMITS = { equal: 50, slight: 150, clear: 300 } as const;

function pawns(centipawns: number): string {
  return (Math.abs(centipawns) / 100).toFixed(1).replace('.', ',');
}

/** Lo que cabe en la barra: "0,4" o "M3", sin signo (se pone del lado de quien va mejor). */
export function barLabel(whiteScore: ScoreRecord): string {
  return 'mate' in whiteScore ? `M${Math.abs(whiteScore.mate)}` : pawns(whiteScore.cp);
}

/** Desde las blancas, como en Lichess y Chess.com: "+0,4", "−1,2" o "+M3". */
export function scoreText(whiteScore: ScoreRecord): string {
  const value = 'mate' in whiteScore ? whiteScore.mate : whiteScore.cp;
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${barLabel(whiteScore)}`;
}

/** Qué quiere decir la evaluación para ti: "igualdad", "ventaja clara tuya", "mate a favor del rival"… */
export function verdictText(whiteScore: ScoreRecord, userColor: Color): string {
  const side = userColor === 'white' ? 1 : -1;
  if ('mate' in whiteScore) return whiteScore.mate * side > 0 ? 'mate a tu favor' : 'mate a favor del rival';
  const yours = whiteScore.cp * side;
  if (Math.abs(yours) < ADVANTAGE_LIMITS.equal) return 'igualdad';
  const owner = yours > 0 ? 'tuya' : 'del rival';
  if (Math.abs(yours) < ADVANTAGE_LIMITS.slight) return `ventaja ligera ${owner}`;
  return Math.abs(yours) < ADVANTAGE_LIMITS.clear ? `ventaja clara ${owner}` : `ventaja decisiva ${owner}`;
}

/** "+0,4 (igualdad)". */
export function evaluationText({ whiteScore, userColor }: LineEvaluation): string {
  return `${scoreText(whiteScore)} (${verdictText(whiteScore, userColor)})`;
}
