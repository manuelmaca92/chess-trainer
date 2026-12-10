import type { Puzzle } from '../../domain/puzzle/Puzzle';

/** Un puzzle de una base externa, con lo que dicen de él quienes ya lo jugaron. */
export interface PuzzleCandidate {
  readonly puzzle: Puzzle;
  /** Cuánto gustó, de −100 a 100. */
  readonly popularity: number;
  readonly plays: number;
  /** Incertidumbre de su rating: más baja, más fiable. */
  readonly ratingDeviation: number;
}

export interface SampleSettings {
  /** Ancho de cada tramo de rating. */
  readonly bucketWidth: number;
  /** Puzzles por tramo. */
  readonly perBucket: number;
  readonly minRating: number;
  readonly maxRating: number;
  readonly minPlays: number;
  readonly minPopularity: number;
  readonly maxRatingDeviation: number;
}

/** Unos 10 mil puzzles: de 400 a 3000, 200 por cada tramo de 50 puntos. */
export const DEFAULT_SAMPLE_SETTINGS: SampleSettings = {
  bucketWidth: 50,
  perBucket: 200,
  minRating: 400,
  maxRating: 3000,
  minPlays: 500,
  minPopularity: 80,
  maxRatingDeviation: 80,
};

interface Ranked {
  readonly puzzle: Puzzle;
  readonly priority: number;
}

/**
 * Elige una muestra de una base enorme leyéndola una sola vez: descarta los puzzles poco jugados,
 * mal valorados o con rating poco fiable, y en cada tramo de rating se queda con una muestra al azar
 * (pero repetible: el azar sale del id) para que haya puzzles de todos los niveles y de todos los temas.
 */
export class PuzzleSampler {
  private readonly buckets = new Map<number, Ranked[]>();
  private accepted = 0;

  constructor(private readonly settings: SampleSettings = DEFAULT_SAMPLE_SETTINGS) {}

  /** true si el puzzle pasó los filtros de calidad (aunque luego no quede en la muestra). */
  offer(candidate: PuzzleCandidate): boolean {
    if (!this.isGoodEnough(candidate)) return false;
    const bucket = Math.floor(candidate.puzzle.rating / this.settings.bucketWidth);
    const ranked = this.buckets.get(bucket) ?? [];
    ranked.push({ puzzle: candidate.puzzle, priority: hashOf(candidate.puzzle.id) });
    if (ranked.length >= this.settings.perBucket * 2) this.trim(ranked);
    this.buckets.set(bucket, ranked);
    this.accepted++;
    return true;
  }

  get acceptedCount(): number {
    return this.accepted;
  }

  /** La muestra, ordenada por rating. */
  result(): Puzzle[] {
    return [...this.buckets.values()]
      .flatMap((ranked) => this.trim(ranked).map((entry) => entry.puzzle))
      .sort((first, second) => first.rating - second.rating || first.id.localeCompare(second.id));
  }

  private isGoodEnough({ puzzle, popularity, plays, ratingDeviation }: PuzzleCandidate): boolean {
    const { minRating, maxRating, minPlays, minPopularity, maxRatingDeviation } = this.settings;
    const inRange = puzzle.rating >= minRating && puzzle.rating < maxRating;
    return inRange && plays >= minPlays && popularity >= minPopularity && ratingDeviation <= maxRatingDeviation;
  }

  /** Bottom-k: quedarse con las k prioridades más bajas equivale a una muestra al azar uniforme. */
  private trim(ranked: Ranked[]): Ranked[] {
    ranked.sort((first, second) => first.priority - second.priority);
    ranked.length = Math.min(ranked.length, this.settings.perBucket);
    return ranked;
  }
}

/** FNV-1a de 32 bits: reparte bien ids parecidos y no depende de la plataforma. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
