import { ChessJsPositionFactory } from '@chess-trainer/adapters';
import { toUciMove, type Puzzle, type RatingChange, type Training, type TrainingSummary, type UciMove } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { TrainerPresenter } from '../src/training/TrainerPresenter';
import type { BoardState, BoardView } from '../src/board/BoardView';
import type { StartingLevel, TrainerStatus, TrainerView } from '../src/training/TrainerPorts';

/** Mate en 2 real, sacado de una partida: tras 15...Ad7?, 16.Cf5+ Re8 17.Cxg7#. */
const MATE_IN_TWO: Puzzle = {
  id: '1waxyma039xlbo',
  fen: 'r1bb3r/pp2kppp/3Npn2/2B5/4p3/P4P2/1PPR2PP/2K2B1R b - - 4 15',
  moves: ['c8d7', 'd6f5', 'e7e8', 'f5g7'].map(toUciMove),
  rating: 880,
  themes: ['mate', 'mateIn2'],
  source: { gameId: 'g', ply: 29 },
};

const SUMMARY: TrainingSummary = { rating: 1500, deviation: 350, provisional: true, attempts: 0, solved: 0, streak: 0 };

class FakeTraining implements Training {
  started: number | undefined;
  readonly recorded: boolean[] = [];

  constructor(
    private readonly puzzles: Puzzle[],
    private hasProfile = true,
  ) {}

  summary(): Promise<TrainingSummary | undefined> {
    return Promise.resolve(this.hasProfile ? SUMMARY : undefined);
  }

  start(startingRating: number): Promise<void> {
    this.started = startingRating;
    this.hasProfile = true;
    return Promise.resolve();
  }

  nextPuzzle(): Promise<Puzzle | undefined> {
    return Promise.resolve(this.puzzles.shift());
  }

  record(_puzzle: Puzzle, solved: boolean): Promise<RatingChange> {
    this.recorded.push(solved);
    const before = { rating: 1500, deviation: 350, volatility: 0.06 };
    return Promise.resolve({ before, after: { ...before, rating: solved ? 1510 : 1490 }, rated: true });
  }
}

class FakeView implements TrainerView {
  readonly statuses: TrainerStatus[] = [];
  levels: readonly StartingLevel[] = [];
  chooseLevel: (rating: number) => void = () => undefined;
  next: () => void = () => undefined;
  solution: () => void = () => undefined;
  retry: () => void = () => undefined;

  onLevelChosen = (handler: (rating: number) => void): void => void (this.chooseLevel = handler);
  onNext = (handler: () => void): void => void (this.next = handler);
  onShowSolution = (handler: () => void): void => void (this.solution = handler);
  onRetry = (handler: () => void): void => void (this.retry = handler);
  showOnboarding = (levels: readonly StartingLevel[]): void => void (this.levels = levels);
  showSummary = (): void => undefined;
  showStatus = (status: TrainerStatus): void => void this.statuses.push(status);

  get last(): TrainerStatus | undefined {
    return this.statuses.at(-1);
  }
}

class FakeBoard implements BoardView {
  readonly renders: BoardState[] = [];
  private handler: (move: UciMove) => void = () => undefined;

  render = (state: BoardState): void => void this.renders.push(state);
  onMove = (handler: (move: UciMove) => void): void => void (this.handler = handler);

  play(move: string): void {
    this.handler(toUciMove(move));
  }

  get last(): BoardState | undefined {
    return this.renders.at(-1);
  }
}

/** Deja correr las promesas pendientes (las pausas de las pruebas no esperan nada). */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function startTrainer(training: FakeTraining): Promise<{ view: FakeView; board: FakeBoard }> {
  const view = new FakeView();
  const board = new FakeBoard();
  const pause = (): Promise<void> => Promise.resolve();
  await new TrainerPresenter({ training, positions: new ChessJsPositionFactory(), view, board, pause }).start();
  return { view, board };
}

describe('TrainerPresenter', () => {
  it('la primera vez pide el nivel y después plantea un puzzle', async () => {
    const training = new FakeTraining([MATE_IN_TWO], false);
    const { view, board } = await startTrainer(training);

    expect(view.levels.length).toBeGreaterThan(0);
    view.chooseLevel(1200);
    await settle();

    expect(training.started).toBe(1200);
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white', retry: false });
    expect(board.last).toMatchObject({ orientation: 'white', lastMove: 'c8d7', turn: 'white' });
    expect(board.last?.legalMoves).toContain('d6f5');
  });

  it('resuelve el puzzle jugada a jugada: el rival responde solo', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);

    board.play('d6f5');
    await settle();
    expect(view.last).toEqual({ kind: 'correct' });
    expect(board.last).toMatchObject({ lastMove: 'e7e8', check: false });

    board.play('f5g7');
    await settle();
    expect(view.last).toMatchObject({ kind: 'finished', solved: true });
    expect(board.last).toMatchObject({ lastMove: 'f5g7', check: true, legalMoves: [] });
    expect(training.recorded).toEqual([true]);
  });

  it('una jugada equivocada cuenta como fallo y la solución se puede ver después', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);

    board.play('a3a4');
    await settle();
    expect(view.last).toMatchObject({ kind: 'finished', solved: false });
    expect(board.last).toMatchObject({ lastMove: undefined, legalMoves: [] });

    view.solution();
    await settle();
    expect(board.renders.slice(-3).map((state) => state.lastMove)).toEqual(['d6f5', 'e7e8', 'f5g7']);
    expect(view.last).toMatchObject({ kind: 'solution' });
    expect(training.recorded).toEqual([false]);
  });

  it('pedir la solución sin haber jugado cuenta como fallo', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view } = await startTrainer(training);

    view.solution();
    await settle();

    expect(training.recorded).toEqual([false]);
    expect(view.last).toMatchObject({ kind: 'solution' });
  });

  it('avisa cuando no quedan puzzles y muestra los errores', async () => {
    const { view } = await startTrainer(new FakeTraining([]));
    expect(view.last).toEqual({ kind: 'exhausted' });

    const broken = { ...MATE_IN_TWO, moves: [toUciMove('a1a8'), toUciMove('d6f5')] };
    const withError = await startTrainer(new FakeTraining([broken]));
    expect(withError.view.last).toMatchObject({ kind: 'error' });
  });

  it('un puzzle fallado se puede reintentar al momento sin que cuente para el rating', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();

    view.retry();
    await settle();
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white', retry: true });
    expect(board.last).toMatchObject({ lastMove: 'c8d7', turn: 'white' });

    board.play('d6f5');
    await settle();
    board.play('f5g7');
    await settle();
    expect(view.last).toMatchObject({ kind: 'retry-finished', solved: true });
    expect(training.recorded).toEqual([false]);
  });

  it('se puede reintentar después de ver la solución, y otra vez si se vuelve a fallar', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();
    view.solution();
    await settle();

    view.retry();
    await settle();
    board.play('a3a4');
    await settle();
    expect(view.last).toMatchObject({ kind: 'retry-finished', solved: false });

    view.retry();
    await settle();
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white', retry: true });
    expect(training.recorded).toEqual([false]);
  });

  it('no se reintenta un puzzle resuelto, y el siguiente vuelve a contar para el rating', async () => {
    const training = new FakeTraining([MATE_IN_TWO, MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();
    view.retry();
    await settle();
    board.play('d6f5');
    await settle();
    board.play('f5g7');
    await settle();

    view.retry();
    await settle();
    expect(view.last).toMatchObject({ kind: 'retry-finished', solved: true });

    view.next();
    await settle();
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white', retry: false });
    board.play('d6f5');
    await settle();
    board.play('f5g7');
    await settle();
    expect(training.recorded).toEqual([false, true]);
  });
});
