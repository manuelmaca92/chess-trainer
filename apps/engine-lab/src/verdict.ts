import type { WorkloadEstimate } from '@chess-trainer/core';

export type VerdictLevel = 'good' | 'fair' | 'poor';

export interface Verdict {
  readonly level: VerdictLevel;
  readonly title: string;
  readonly detail: string;
}

/** Segundos por partida hasta los que analizar en el teléfono resulta cómodo o, al menos, tolerable. */
const COMFORTABLE_SCAN_SECONDS = 30;
const TOLERABLE_SCAN_SECONDS = 120;

/** Traduce la estimación técnica a una decisión de producto para la fase 4. */
export function verdictFor(estimate: WorkloadEstimate): Verdict {
  const scanSeconds = estimate.secondsPerGameScan ?? Number.POSITIVE_INFINITY;
  const perGame = `Analizar una partida tardaría ~${Math.round(scanSeconds)} s.`;
  if (scanSeconds <= COMFORTABLE_SCAN_SECONDS) {
    return {
      level: 'good',
      title: 'Viable en el teléfono',
      detail: `${perGame} Se pueden generar puzzles de tus partidas en segundo plano.`,
    };
  }
  if (scanSeconds <= TOLERABLE_SCAN_SECONDS) {
    return {
      level: 'fair',
      title: 'Viable con límites',
      detail: `${perGame} Conviene analizar pocas partidas por vez o bajar los nodos.`,
    };
  }
  return {
    level: 'poor',
    title: 'Mejor generar fuera del teléfono',
    detail: `${perGame} El análisis de partidas debería hacerse en el PC o en un servidor.`,
  };
}
