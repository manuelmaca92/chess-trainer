import { describe, expect, it } from 'vitest';
import {
  CompositePuzzleCatalog,
  NO_FOCUS,
  RatingWindowSelection,
  WeaknessWeighting,
  createTraining,
  toUciMove,
  type Puzzle,
  type PuzzleAttempt,
  type SelectionContext,
  type Theme,
} from '../../src/index';
import { InMemoryTrainingRepository } from '../support/InMemoryTrainingRepository';

function puzzle(id: string, themes: readonly Theme[] = ['short'], rating = 1500): Puzzle {
  return { id, fen: 'inicio', moves: [toUciMove('e7e5'), toUciMove('d1h5')], rating, themes, source: { gameId: 'g', ply: 1 } };
}

function attempt(themes: readonly Theme[], solved: boolean, rated = true): PuzzleAttempt {
  return { puzzleId: 'x', solved, rated, attemptedAt: '', puzzleRating: 1500, themes, ratingBefore: 1500, ratingAfter: 1500 };
}

const PLAYER = { rating: 1500, deviation: 100, volatility: 0.06 };

describe('WeaknessWeighting', () => {
  it('sube el peso de tus puzzles, de los temas que fallas en partidas y de los que fallas en puzzles', () => {
    const attempts = [
      ...[false, false, false, true].map((solved) => attempt(['endgame'], solved)),
      ...[true, true, true, true].map((solved) => attempt(['mateIn1'], solved)),
      // Poco intentado o sin rating: no cuenta.
      attempt(['opening'], false),
      attempt(['endgame'], false, false),
    ];
    const context: SelectionContext = { player: PLAYER, attempts, focus: { themes: ['middlegame'], ownPuzzleIds: new Set(['propio']) } };

    const weightOf = new WeaknessWeighting().prepare(context);

    // Media de fallos con rating: 4 de 9. En finales fallas 3 de 4: 0,75 − 0,444 = 0,306 por encima.
    expect(weightOf(puzzle('propio', ['endgame']))).toBeCloseTo(1 + 2 + 0.306 * 5, 2);
    expect(weightOf(puzzle('otro', ['middlegame', 'mateIn1']))).toBe(2);
    expect(weightOf(puzzle('normal', ['opening']))).toBe(1);
  });

  it('sin intentos ni foco, todos pesan igual', () => {
    const weightOf = new WeaknessWeighting().prepare({ player: PLAYER, attempts: [], focus: NO_FOCUS });

    expect(weightOf(puzzle('a', ['endgame']))).toBe(1);
  });
});

describe('RatingWindowSelection con pesos', () => {
  it('elige en proporción al peso dentro de la ventana de rating', () => {
    const near = [puzzle('liviano'), puzzle('pesado')];
    const weighting = { prepare: () => (candidate: Puzzle) => (candidate.id === 'pesado' ? 3 : 1) };
    const context = { player: PLAYER, attempts: [], focus: NO_FOCUS };
    const pick = (value: number): string | undefined => new RatingWindowSelection({ next: () => value }, undefined, weighting).choose(near, context)?.id;

    expect([pick(0), pick(0.2), pick(0.3), pick(0.99)]).toEqual(['liviano', 'liviano', 'pesado', 'pesado']);
  });
});

describe('CompositePuzzleCatalog', () => {
  it('junta los catálogos sin repetir puzzles', async () => {
    const included = { load: () => Promise.resolve([puzzle('a'), puzzle('b')]) };
    const own = { load: () => Promise.resolve([puzzle('b'), puzzle('c')]) };

    const all = await new CompositePuzzleCatalog([included, own]).load();

    expect(all.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('createTraining con el foco de tus partidas', () => {
  it('a igual rating, prefiere los puzzles de tus partidas', async () => {
    const catalog = { load: () => Promise.resolve([puzzle('incluido'), puzzle('propio')]) };
    const pickWith = async (ownPuzzleIds: ReadonlySet<string>): Promise<string | undefined> => {
      const training = createTraining({
        catalog,
        repository: new InMemoryTrainingRepository(),
        clock: { now: () => new Date('2026-12-10T12:00:00Z') },
        random: { next: () => 0.4 },
        focus: { load: () => Promise.resolve({ themes: [], ownPuzzleIds }) },
      });
      await training.start(1500);
      return (await training.nextPuzzle())?.id;
    };

    expect(await pickWith(new Set())).toBe('incluido');
    expect(await pickWith(new Set(['propio']))).toBe('propio');
  });
});
