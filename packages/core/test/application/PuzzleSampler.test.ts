import { describe, expect, it } from 'vitest';
import { PuzzleSampler, toUciMove, type PuzzleCandidate, type SampleSettings } from '../../src/index';

const SETTINGS: SampleSettings = {
  bucketWidth: 100,
  perBucket: 3,
  minRating: 600,
  maxRating: 1000,
  minPlays: 100,
  minPopularity: 80,
  maxRatingDeviation: 80,
};

function candidate(id: string, rating: number, quality: Partial<Omit<PuzzleCandidate, 'puzzle'>> = {}): PuzzleCandidate {
  return {
    puzzle: {
      id,
      fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
      moves: [toUciMove('a1a2'), toUciMove('h1h2')],
      rating,
      themes: [],
      source: { gameId: id, ply: 0 },
    },
    popularity: 95,
    plays: 1000,
    ratingDeviation: 75,
    ...quality,
  };
}

const ids = (sampler: PuzzleSampler): string[] => sampler.result().map((puzzle) => puzzle.id);

describe('PuzzleSampler', () => {
  it('descarta los puzzles poco jugados, mal valorados, con rating poco fiable o fuera de rango', () => {
    const sampler = new PuzzleSampler(SETTINGS);
    const offered = [
      candidate('bueno', 700),
      candidate('poco-jugado', 700, { plays: 99 }),
      candidate('impopular', 700, { popularity: 79 }),
      candidate('incierto', 700, { ratingDeviation: 81 }),
      candidate('muy-facil', 599),
      candidate('muy-dificil', 1000),
    ].map((entry) => sampler.offer(entry));

    expect(offered).toEqual([true, false, false, false, false, false]);
    expect(sampler.acceptedCount).toBe(1);
    expect(ids(sampler)).toEqual(['bueno']);
  });

  it('deja como mucho perBucket puzzles por tramo de rating, para cubrir todos los niveles', () => {
    const sampler = new PuzzleSampler(SETTINGS);
    for (let index = 0; index < 50; index++) sampler.offer(candidate(`fácil-${index}`, 650 + (index % 50)));
    sampler.offer(candidate('difícil', 950));

    const ratings = sampler.result().map((puzzle) => puzzle.rating);
    expect(ratings).toHaveLength(4);
    expect(ratings.filter((rating) => rating < 700)).toHaveLength(3);
    expect(ratings.at(-1)).toBe(950);
    expect(ratings).toEqual([...ratings].sort((first, second) => first - second));
  });

  it('la muestra no depende del orden de lectura: el mismo archivo da siempre la misma app', () => {
    const entries = Array.from({ length: 40 }, (_, index) => candidate(`p${index}`, 600 + ((index * 37) % 400)));
    const forward = new PuzzleSampler(SETTINGS);
    const backward = new PuzzleSampler(SETTINGS);
    entries.forEach((entry) => forward.offer(entry));
    [...entries].reverse().forEach((entry) => backward.offer(entry));

    expect(ids(forward)).toEqual(ids(backward));
    expect(ids(forward)).toHaveLength(12);
  });
});
