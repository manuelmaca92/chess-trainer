import { ChessJsPositionFactory } from '@chess-trainer/adapters';
import { toUciMove, type Puzzle, type RatingChange, type Training, type TrainingSummary, type UciMove } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { TrainerPresenter } from '../src/training/TrainerPresenter';
import type { BoardState, BoardView } from '../src/board/BoardView';
import type { HistoryStep, MoveNavigation } from '../src/board/PositionHistory';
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
  navigate: (step: HistoryStep) => void = () => undefined;
  navigation: MoveNavigation | undefined;

  onLevelChosen = (handler: (rating: number) => void): void => void (this.chooseLevel = handler);
  onNext = (handler: () => void): void => void (this.next = handler);
  onShowSolution = (handler: () => void): void => void (this.solution = handler);
  onNavigate = (handler: (step: HistoryStep) => void): void => void (this.navigate = handler);
  showOnboarding = (levels: readonly StartingLevel[]): void => void (this.levels = levels);
  showSummary = (): void => undefined;
  showStatus = (status: TrainerStatus): void => void this.statuses.push(status);
  showNavigation = (navigation: MoveNavigation | undefined): void => void (this.navigation = navigation);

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
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white' });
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
    expect(view.last).toMatchObject({ kind: 'solved', change: { rated: true } });
    expect(board.last).toMatchObject({ lastMove: 'f5g7', check: true, legalMoves: [] });
    expect(training.recorded).toEqual([true]);
  });

  it('una jugada equivocada avisa y vuelve a la posición, lista para probar otra sin pulsar nada', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);

    board.play('a3a4');
    await settle();

    expect(view.last).toMatchObject({ kind: 'wrong', change: { rated: true } });
    expect(board.renders.at(-2)).toMatchObject({ lastMove: 'a3a4', legalMoves: [] });
    expect(board.last).toMatchObject({ lastMove: 'c8d7', turn: 'white' });
    expect(board.last?.legalMoves).toContain('d6f5');
    expect(training.recorded).toEqual([false]);
  });

  it('solo el primer error cuenta para el rating, aunque después se resuelva', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();

    board.play('b2b3');
    await settle();
    expect(view.last).toEqual({ kind: 'wrong', change: undefined });
    board.play('d6f5');
    await settle();
    board.play('f5g7');
    await settle();

    expect(view.last).toMatchObject({ kind: 'solved', change: undefined });
    expect(training.recorded).toEqual([false]);
  });

  it('un error a mitad del puzzle deja en el tablero lo ya acertado', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('d6f5');
    await settle();

    board.play('a3a4');
    await settle();

    expect(board.last).toMatchObject({ lastMove: 'e7e8', turn: 'white' });
    expect(board.last?.legalMoves).toContain('f5g7');
    board.play('f5g7');
    await settle();
    expect(view.last).toMatchObject({ kind: 'solved' });
  });

  it('la solución se puede ver después de un error sin volver a contar el fallo', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();

    view.solution();
    await settle();

    expect(board.renders.slice(-3).map((state) => state.lastMove)).toEqual(['d6f5', 'e7e8', 'f5g7']);
    expect(board.last?.legalMoves).toEqual([]);
    expect(view.last).toMatchObject({ kind: 'solution', change: undefined });
    expect(training.recorded).toEqual([false]);
  });

  it('pedir la solución sin haber jugado cuenta como fallo', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view } = await startTrainer(training);

    view.solution();
    await settle();

    expect(training.recorded).toEqual([false]);
    expect(view.last).toMatchObject({ kind: 'solution', change: { rated: true } });
  });

  it('avisa cuando no quedan puzzles y muestra los errores', async () => {
    const { view } = await startTrainer(new FakeTraining([]));
    expect(view.last).toEqual({ kind: 'exhausted' });

    const broken = { ...MATE_IN_TWO, moves: [toUciMove('a1a8'), toUciMove('d6f5')] };
    const withError = await startTrainer(new FakeTraining([broken]));
    expect(withError.view.last).toMatchObject({ kind: 'error' });
  });

  it('las flechas recorren las jugadas y solo se juega en la última posición', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    expect(view.navigation).toEqual({ move: '15… Bd7', canGoBack: true, canGoForward: false });

    view.navigate('previous');
    await settle();
    expect(view.navigation).toEqual({ move: undefined, canGoBack: false, canGoForward: true });
    expect(board.last).toMatchObject({ fen: MATE_IN_TWO.fen, lastMove: undefined, legalMoves: [] });
    board.play('d6f5');
    await settle();
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white' });

    view.navigate('last');
    await settle();
    board.play('d6f5');
    await settle();
    expect(view.navigation).toEqual({ move: '16… Ke8', canGoBack: true, canGoForward: false });
    view.navigate('first');
    await settle();
    view.navigate('next');
    await settle();
    view.navigate('next');
    await settle();
    expect(view.navigation?.move).toBe('16. Nf5+');
    expect(board.last).toMatchObject({ lastMove: 'd6f5', legalMoves: [] });
  });

  it('al terminar se repasa el puzzle entero, sin poder mover', async () => {
    const training = new FakeTraining([MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    view.solution();
    await settle();
    expect(view.navigation).toEqual({ move: '17. Nxg7#', canGoBack: true, canGoForward: false });

    view.navigate('previous');
    await settle();

    expect(view.navigation?.move).toBe('16… Ke8');
    expect(board.last).toMatchObject({ lastMove: 'e7e8', legalMoves: [] });
  });

  it('el siguiente puzzle empieza de cero y vuelve a contar para el rating', async () => {
    const training = new FakeTraining([MATE_IN_TWO, MATE_IN_TWO]);
    const { view, board } = await startTrainer(training);
    board.play('a3a4');
    await settle();

    view.next();
    await settle();
    expect(view.last).toEqual({ kind: 'your-turn', color: 'white' });
    expect(view.navigation).toEqual({ move: '15… Bd7', canGoBack: true, canGoForward: false });
    board.play('d6f5');
    await settle();
    board.play('f5g7');
    await settle();

    expect(view.last).toMatchObject({ kind: 'solved', change: { rated: true } });
    expect(training.recorded).toEqual([false, true]);
  });
});
