import { describe, expect, it } from 'vitest';
import {
  NO_FOCUS,
  RatingWindowSelection,
  TrainingNotStartedError,
  createTraining,
  summarizeTraining,
  toUciMove,
  type Puzzle,
  type PuzzleAttempt,
  type Training,
} from '../../src/index';
import { InMemoryTrainingRepository } from '../support/InMemoryTrainingRepository';

function puzzle(id: string, rating: number): Puzzle {
  return {
    id,
    fen: 'inicio',
    moves: [toUciMove('e7e5'), toUciMove('d1h5')],
    rating,
    themes: ['oneMove'],
    source: { gameId: 'g', ply: 1 },
  };
}

const CATALOG = [puzzle('facil', 900), puzzle('cerca-a', 1450), puzzle('cerca-b', 1530), puzzle('dificil', 2100)];
const NOW = new Date('2026-12-10T12:00:00Z');

function setUp(catalog: readonly Puzzle[] = CATALOG): { training: Training; repository: InMemoryTrainingRepository } {
  const repository = new InMemoryTrainingRepository();
  const training = createTraining({
    catalog: { load: () => Promise.resolve(catalog) },
    repository,
    clock: { now: () => NOW },
    random: { next: () => 0 },
  });
  return { training, repository };
}

describe('Entrenamiento', () => {
  it('sin perfil no hay resumen ni puzzles', async () => {
    const { training } = setUp();

    expect(await training.summary()).toBeUndefined();
    await expect(training.nextPuzzle()).rejects.toBeInstanceOf(TrainingNotStartedError);
  });

  it('empieza con el nivel elegido y una incertidumbre alta', async () => {
    const { training } = setUp();

    await training.start(1500);

    expect(await training.summary()).toEqual({ rating: 1500, deviation: 350, provisional: true, attempts: 0, solved: 0, streak: 0 });
    await expect(training.start(50)).rejects.toBeInstanceOf(RangeError);
  });

  it('propone puzzles cercanos al rating que aún no has intentado', async () => {
    const { training } = setUp();
    await training.start(1500);

    const first = await training.nextPuzzle();
    await training.record(first!, true);
    const second = await training.nextPuzzle();

    expect(first?.id).toBe('cerca-a');
    expect(second?.id).toBe('cerca-b');
  });

  it('resolver sube el rating y fallar lo baja; el intento queda en el historial', async () => {
    const { training, repository } = setUp();
    await training.start(1500);

    const win = await training.record(puzzle('cerca-b', 1530), true);
    const loss = await training.record(puzzle('cerca-a', 1450), false);

    expect(win.after.rating).toBeGreaterThan(win.before.rating);
    expect(loss.after.rating).toBeLessThan(loss.before.rating);
    expect(repository.attempts[0]).toMatchObject({
      puzzleId: 'cerca-b',
      solved: true,
      rated: true,
      attemptedAt: NOW.toISOString(),
      puzzleRating: 1530,
      ratingBefore: 1500,
    });
  });

  it('repetir un puzzle no cambia el rating', async () => {
    const { training } = setUp();
    await training.start(1500);
    await training.record(puzzle('cerca-a', 1450), false);

    const retry = await training.record(puzzle('cerca-a', 1450), true);

    expect(retry.rated).toBe(false);
    expect(retry.after).toEqual(retry.before);
  });

  it('cuando no quedan puzzles nuevos repasa los fallados, y al final no queda ninguno', async () => {
    const { training } = setUp([puzzle('a', 1500), puzzle('b', 1500)]);
    await training.start(1500);
    await training.record(puzzle('a', 1500), true);
    await training.record(puzzle('b', 1500), false);

    expect((await training.nextPuzzle())?.id).toBe('b');
    await training.record(puzzle('b', 1500), true);
    expect(await training.nextPuzzle()).toBeUndefined();
  });
});

describe('RatingWindowSelection', () => {
  it('amplía la ventana y, si hace falta, toma el más cercano', () => {
    const selection = new RatingWindowSelection({ next: () => 0.99 }, [100]);
    const player = { player: { rating: 1500, deviation: 100, volatility: 0.06 }, attempts: [], focus: NO_FOCUS };

    expect(selection.choose(CATALOG, player)?.id).toBe('cerca-b');
    expect(selection.choose([puzzle('lejos', 2600), puzzle('menos-lejos', 2000)], player)?.id).toBe('menos-lejos');
    expect(selection.choose([], player)).toBeUndefined();
  });
});

describe('summarizeTraining', () => {
  it('cuenta la racha desde el último fallo', () => {
    const attempt = (solved: boolean): PuzzleAttempt => ({
      puzzleId: 'x',
      solved,
      rated: true,
      attemptedAt: NOW.toISOString(),
      puzzleRating: 1500,
      themes: [],
      ratingBefore: 1500,
      ratingAfter: 1500,
    });
    const profile = { rating: { rating: 1612.4, deviation: 80, volatility: 0.06 }, createdAt: NOW.toISOString() };

    const summary = summarizeTraining(profile, [attempt(true), attempt(false), attempt(true), attempt(true)]);

    expect(summary).toEqual({ rating: 1612, deviation: 80, provisional: false, attempts: 4, solved: 3, streak: 2 });
  });
});
