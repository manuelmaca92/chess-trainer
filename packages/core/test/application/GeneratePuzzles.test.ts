import { describe, expect, it } from 'vitest';
import {
  GeneratePuzzles,
  PuzzleFactory,
  failure,
  success,
  toUciMove,
  type CancellationToken,
  type GameRecord,
  type GameSource,
  type MistakeCandidate,
  type MistakeScanner,
  type Puzzle,
  type PuzzleSink,
  type PuzzleSolution,
  type PuzzleSpecification,
  type SolutionBuilder,
} from '../../src/index';
import { ScriptedBoard } from '../support/ScriptedBoard';

const board = new ScriptedBoard();

function game(id: string): GameRecord {
  return { id, initialFen: 'inicio', moves: [], headers: {} };
}

function candidate(gameRecord: GameRecord, mistake: string): MistakeCandidate {
  return {
    game: gameRecord,
    ply: 10,
    mistake: toUciMove(mistake),
    positionBefore: board.fromFen(gameRecord.id),
    positionAfter: board.fromFen(`${gameRecord.id} ${mistake}`),
  };
}

class ArrayGameSource implements GameSource {
  constructor(private readonly records: readonly GameRecord[]) {}

  async *games(): AsyncIterable<GameRecord> {
    for (const record of this.records) {
      await Promise.resolve();
      yield record;
    }
  }
}

class MemorySink implements PuzzleSink {
  readonly puzzles: Puzzle[] = [];

  save(puzzle: Puzzle): Promise<void> {
    this.puzzles.push(puzzle);
    return Promise.resolve();
  }
}

/** Devuelve para cada partida los candidatos indicados. */
class FakeScanner implements MistakeScanner {
  constructor(private readonly byGame: Readonly<Record<string, readonly string[] | Error>>) {}

  execute(gameRecord: GameRecord): Promise<MistakeCandidate[]> {
    const entry = this.byGame[gameRecord.id] ?? [];
    if (entry instanceof Error) {
      return Promise.reject(entry);
    }
    return Promise.resolve(entry.map((mistake) => candidate(gameRecord, mistake)));
  }
}

/** Resuelve cualquier posición con una jugada; las que terminan en "x" se descartan. */
class FakeSolver implements SolutionBuilder {
  execute(start: ReturnType<ScriptedBoard['fromFen']>) {
    if (start.fen.endsWith('h7h8q')) {
      return Promise.resolve(failure('no-unique-first-move'));
    }
    const solution: PuzzleSolution = {
      kind: 'advantage',
      moves: [toUciMove('a2a4')],
      positions: [start, start.play(toUciMove('a2a4'))],
      settledPosition: start,
      finalWinChances: 0.9,
      firstMoveStableFromDepth: 3,
    };
    return Promise.resolve(success(solution));
  }
}

const rejectsPawnMistakes: PuzzleSpecification = {
  name: 'regla-de-prueba',
  isSatisfiedBy: (draft) => draft.candidate.mistake !== 'b7b5',
};

function createGenerator(scanner: MistakeScanner, specifications: PuzzleSpecification[] = []): GeneratePuzzles {
  return new GeneratePuzzles({
    scanner,
    solver: new FakeSolver(),
    specifications,
    factory: new PuzzleFactory({ detect: () => ['advantage'] }, { estimate: () => 1500 }),
  });
}

describe('GeneratePuzzles', () => {
  it('convierte los candidatos válidos en puzzles con el error del rival como primera jugada', async () => {
    const sink = new MemorySink();
    const summary = await createGenerator(new FakeScanner({ g1: ['e7e5'] })).execute({
      source: new ArrayGameSource([game('g1')]),
      sink,
      limits: { maxPuzzlesPerGame: 2 },
    });

    expect(summary).toMatchObject({ gamesProcessed: 1, candidatesFound: 1, puzzlesCreated: 1, cancelled: false });
    expect(sink.puzzles[0]).toMatchObject({ fen: 'g1', moves: ['e7e5', 'a2a4'], rating: 1500, source: { gameId: 'g1', ply: 10 } });
  });

  it('cuenta los descartes del verificador y de las reglas de calidad', async () => {
    const sink = new MemorySink();
    const summary = await createGenerator(new FakeScanner({ g1: ['h7h8q', 'b7b5', 'e7e5'] }), [rejectsPawnMistakes]).execute({
      source: new ArrayGameSource([game('g1')]),
      sink,
      limits: { maxPuzzlesPerGame: 5 },
    });

    expect(summary.puzzlesCreated).toBe(1);
    expect(summary.rejections).toEqual({ 'no-unique-first-move': 1, 'regla-de-prueba': 1 });
  });

  it('respeta el máximo de puzzles por partida y el total', async () => {
    const sink = new MemorySink();
    const summary = await createGenerator(new FakeScanner({ g1: ['e7e5', 'd7d5', 'c7c5'], g2: ['e7e5', 'd7d5'] })).execute({
      source: new ArrayGameSource([game('g1'), game('g2')]),
      sink,
      limits: { maxPuzzlesPerGame: 2, maxPuzzles: 3 },
    });

    expect(sink.puzzles.map((puzzle) => puzzle.fen)).toEqual(['g1', 'g1', 'g2']);
    expect(summary.puzzlesCreated).toBe(3);
  });

  it('omite las partidas que fallan y sigue con las demás', async () => {
    const failures: string[] = [];
    const summary = await createGenerator(new FakeScanner({ g1: new Error('jugada ilegal'), g2: ['e7e5'] })).execute({
      source: new ArrayGameSource([game('g1'), game('g2')]),
      sink: new MemorySink(),
      limits: { maxPuzzlesPerGame: 1 },
      observer: { gameFailed: (_, error) => failures.push(error.message) },
    });

    expect(summary).toMatchObject({ gamesProcessed: 2, gamesFailed: 1, puzzlesCreated: 1 });
    expect(failures).toEqual(['jugada ilegal']);
  });

  it('no guarda dos veces el mismo puzzle', async () => {
    const sink = new MemorySink();
    const summary = await createGenerator(new FakeScanner({ g1: ['e7e5', 'e7e5'] })).execute({
      source: new ArrayGameSource([game('g1')]),
      sink,
      limits: { maxPuzzlesPerGame: 5 },
    });

    expect(sink.puzzles).toHaveLength(1);
    expect(summary.rejections).toEqual({ duplicate: 1 });
  });

  it('se detiene de forma ordenada al cancelar', async () => {
    const cancellation: { isCancellationRequested: boolean } & CancellationToken = { isCancellationRequested: false };
    const sink = new MemorySink();
    const summary = await createGenerator(new FakeScanner({ g1: ['e7e5'], g2: ['e7e5'] })).execute({
      source: new ArrayGameSource([game('g1'), game('g2')]),
      sink,
      limits: { maxPuzzlesPerGame: 1 },
      cancellation,
      observer: { puzzleCreated: () => (cancellation.isCancellationRequested = true) },
    });

    expect(summary).toMatchObject({ cancelled: true, gamesProcessed: 1, puzzlesCreated: 1 });
  });
});
