import { clamp } from '../shared/numbers';

/** Rating Glicko-2 en la escala habitual (1500 ± 350 al empezar), la misma de Lichess. */
export interface Glicko2Rating {
  readonly rating: number;
  /** Incertidumbre: cuanto más alta, más se mueve el rating con cada resultado. */
  readonly deviation: number;
  /** Cuán irregular es el rendimiento del jugador. */
  readonly volatility: number;
}

export interface RatedOpponent {
  readonly rating: number;
  readonly deviation: number;
}

export interface RatedResult {
  readonly opponent: RatedOpponent;
  /** 1 si ganó, 0,5 si fueron tablas, 0 si perdió. */
  readonly score: number;
}

export interface Glicko2Settings {
  /** Cuánto puede cambiar la volatilidad entre períodos (Glickman sugiere entre 0,3 y 1,2). */
  readonly tau: number;
  readonly minDeviation: number;
  readonly maxDeviation: number;
  readonly maxVolatility: number;
}

/** Límites al estilo de Lichess: la desviación nunca baja de 45 y la volatilidad no pasa de 0,1. */
export const DEFAULT_GLICKO2_SETTINGS: Glicko2Settings = {
  tau: 0.75,
  minDeviation: 45,
  maxDeviation: 350,
  maxVolatility: 0.1,
};

const BASE_RATING = 1500;
/** Factor entre la escala Glicko-2 y la escala de rating habitual. */
const SCALE = 173.7178;
const CONVERGENCE_TOLERANCE = 0.000001;

interface ScaledResult {
  readonly impact: number;
  readonly expected: number;
  readonly score: number;
}

interface VolatilityInputs {
  readonly phi: number;
  readonly sigma: number;
  readonly variance: number;
  readonly delta: number;
  readonly tau: number;
}

/**
 * Sistema Glicko-2 de Mark Glickman ("Example of the Glicko-2 system", pasos 2 a 8).
 * Cada llamada a `rate` es un período de rating con los resultados dados.
 */
export class Glicko2Calculator {
  constructor(private readonly settings: Glicko2Settings = DEFAULT_GLICKO2_SETTINGS) {}

  rate(player: Glicko2Rating, results: readonly RatedResult[]): Glicko2Rating {
    const mu = (player.rating - BASE_RATING) / SCALE;
    const phi = player.deviation / SCALE;
    if (results.length === 0) {
      return this.bounded(player.rating, Math.hypot(phi, player.volatility) * SCALE, player.volatility);
    }
    const scaled = results.map((result) => scaleResult(mu, result));
    const variance = 1 / sum(scaled.map(({ impact, expected }) => impact ** 2 * expected * (1 - expected)));
    const improvement = sum(scaled.map(({ impact, expected, score }) => impact * (score - expected)));
    const volatility = newVolatility({
      phi,
      sigma: player.volatility,
      variance,
      delta: variance * improvement,
      tau: this.settings.tau,
    });
    const phiPrime = 1 / Math.sqrt(1 / (phi ** 2 + volatility ** 2) + 1 / variance);
    const muPrime = mu + phiPrime ** 2 * improvement;
    return this.bounded(muPrime * SCALE + BASE_RATING, phiPrime * SCALE, volatility);
  }

  private bounded(rating: number, deviation: number, volatility: number): Glicko2Rating {
    const { minDeviation, maxDeviation, maxVolatility } = this.settings;
    return {
      rating,
      deviation: clamp(deviation, minDeviation, maxDeviation),
      volatility: Math.min(volatility, maxVolatility),
    };
  }
}

/** Pasos 2 a 4: pasa el resultado a la escala Glicko-2 y calcula el resultado esperado. */
function scaleResult(mu: number, { opponent, score }: RatedResult): ScaledResult {
  const opponentMu = (opponent.rating - BASE_RATING) / SCALE;
  const opponentPhi = opponent.deviation / SCALE;
  const impact = 1 / Math.sqrt(1 + (3 * opponentPhi ** 2) / Math.PI ** 2);
  return { impact, expected: 1 / (1 + Math.exp(-impact * (mu - opponentMu))), score };
}

/** Paso 5: nueva volatilidad con el método de Illinois. */
function newVolatility(inputs: VolatilityInputs): number {
  const target = volatilityEquation(inputs);
  let lower = Math.log(inputs.sigma ** 2);
  let upper = initialUpperBound(inputs, target);
  let lowerValue = target(lower);
  let upperValue = target(upper);
  while (Math.abs(upper - lower) > CONVERGENCE_TOLERANCE) {
    const candidate = lower + ((lower - upper) * lowerValue) / (upperValue - lowerValue);
    const candidateValue = target(candidate);
    if (candidateValue * upperValue <= 0) {
      lower = upper;
      lowerValue = upperValue;
    } else {
      lowerValue /= 2;
    }
    upper = candidate;
    upperValue = candidateValue;
  }
  return Math.exp(lower / 2);
}

function volatilityEquation({ phi, sigma, variance, delta, tau }: VolatilityInputs): (x: number) => number {
  const a = Math.log(sigma ** 2);
  return (x) => {
    const ex = Math.exp(x);
    return (ex * (delta ** 2 - phi ** 2 - variance - ex)) / (2 * (phi ** 2 + variance + ex) ** 2) - (x - a) / tau ** 2;
  };
}

function initialUpperBound(inputs: VolatilityInputs, target: (x: number) => number): number {
  const { phi, sigma, variance, delta, tau } = inputs;
  if (delta ** 2 > phi ** 2 + variance) {
    return Math.log(delta ** 2 - phi ** 2 - variance);
  }
  const a = Math.log(sigma ** 2);
  let k = 1;
  while (target(a - k * tau) < 0) k += 1;
  return a - k * tau;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
