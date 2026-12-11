import type { OpeningAnalysisSource, RepertoireSummary } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { LineDrillPresenter } from '../src/openings/LineDrillPresenter';
import type { DrillSessionKind, DrillStatus, EvaluationBar, LineDrillView } from '../src/openings/OpeningsPorts';
import { DAMIANO_ANALYSIS, FakeBoard, FakeClock, FakeLiveEvaluator, fenAfter, openingsTrainer, settle } from './support/openingsFakes';

class FakeDrillView implements LineDrillView {
  readonly statuses: DrillStatus[] = [];
  session: DrillSessionKind | undefined;
  summary: RepertoireSummary | undefined;
  moves = '';
  evaluation: EvaluationBar | undefined;
  back: () => void = () => undefined;
  next: () => void = () => undefined;
  learnMore: () => void = () => undefined;

  get status(): DrillStatus | undefined {
    return this.statuses.at(-1);
  }

  onBack(handler: () => void): void {
    this.back = handler;
  }

  onNextLine(handler: () => void): void {
    this.next = handler;
  }

  onLearnMore(handler: () => void): void {
    this.learnMore = handler;
  }

  open(session: DrillSessionKind): void {
    this.session = session;
    this.statuses.length = 0;
  }

  showSummary(summary: RepertoireSummary): void {
    this.summary = summary;
  }

  showMoves(moves: string): void {
    this.moves = moves;
  }

  showEvaluation(bar: EvaluationBar | undefined): void {
    this.evaluation = bar;
  }

  showStatus(status: DrillStatus): void {
    this.statuses.push(status);
  }
}

async function setup(pgn: string, color: 'white' | 'black' = 'white', analysis?: OpeningAnalysisSource, evaluator?: FakeLiveEvaluator) {
  const clock = new FakeClock();
  const trainer = openingsTrainer(clock, { analysis });
  const { summary } = await trainer.importPgn(pgn, { color });
  const view = new FakeDrillView();
  const board = new FakeBoard();
  const closed: string[] = [];
  const presenter = new LineDrillPresenter({
    trainer,
    view,
    board,
    pause: () => Promise.resolve(),
    onClose: (id, session) => closed.push(`${session}:${id}`),
    evaluator,
  });
  presenter.start();
  return { presenter, view, board, clock, trainer, id: summary.id, closed };
}

async function play(board: FakeBoard, ...moves: readonly string[]): Promise<void> {
  for (const move of moves) {
    board.play(move);
    await settle();
  }
}

const LONDON = '1. d4 d5 2. Bf4 *';

describe('LineDrillPresenter', () => {
  it('enseña las jugadas nuevas con flecha y luego pide la línea entera de memoria', async () => {
    const { presenter, view, board, id } = await setup('1. d4 d5 2. Bf4 Nf6 3. e3 *');

    await presenter.open(id);
    expect(view.session).toBe('practice');
    expect(view.status).toEqual({ kind: 'learn', move: 'd4' });
    expect(board.current).toMatchObject({ orientation: 'white', hint: 'd2d4' });
    expect(board.current?.legalMoves).toContain('d2d4');

    await play(board, 'd2d4');
    expect(view.status).toEqual({ kind: 'learn', move: 'Bf4' });
    expect(view.moves).toBe('1. d4 d5');
    expect(board.current?.lastMove).toBe('d7d5');

    await play(board, 'c1f4', 'e2e3');
    expect(view.statuses).toContainEqual({ kind: 'recall-start' });
    expect(view.status).toEqual({ kind: 'recall' });
    expect(board.current?.hint).toBeUndefined();
    expect(board.current?.legalMoves).toContain('d2d4');
    expect(view.moves).toBe('');
    expect(view.summary).toMatchObject({ learned: 0, fresh: 0 });

    await play(board, 'd2d4', 'c1f4', 'e2e3');
    expect(view.status).toEqual({
      kind: 'line-done',
      result: { learned: 3, remembered: 0, forgotten: 0, recallRounds: 1, level: 'learned' },
    });
    expect(view.summary).toMatchObject({ learned: 3, fresh: 0 });
    expect(view.moves).toBe('1. d4 d5 2. Bf4 Nf6 3. e3');
  });

  it('al aprender, una jugada distinta solo pide jugar la marcada', async () => {
    const { presenter, view, board, id } = await setup(LONDON);
    await presenter.open(id);

    await play(board, 'e2e4');

    expect(view.statuses.slice(-2)).toEqual([
      { kind: 'wrong', move: 'e4' },
      { kind: 'learn', move: 'd4' },
    ]);
    expect(board.current).toMatchObject({ fen: expect.stringContaining('PPPPPPPP') as string, hint: 'd2d4' });
  });

  it('un fallo en el repaso de memoria obliga a repetir la línea desde el principio', async () => {
    const { presenter, view, board, id } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4');

    await play(board, 'g1f3');
    expect(view.status).toEqual({ kind: 'retry', move: 'Bf4' });
    await play(board, 'c1f4');
    expect(view.statuses).toContainEqual({ kind: 'recall-again', mistakes: 1 });
    expect(view.status).toEqual({ kind: 'recall' });
    expect(view.moves).toBe('');

    await play(board, 'd2d4', 'c1f4');
    expect(view.status).toMatchObject({ kind: 'line-done', result: { recallRounds: 2, level: 'learned' } });
  });

  it('al repasar no hay flecha; un fallo la muestra, obliga a repetirla y luego a repasar la línea de memoria', async () => {
    const { presenter, view, board, clock, id } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');
    clock.advanceHours(5);

    view.next();
    await settle();
    expect(view.status).toEqual({ kind: 'review' });
    expect(board.current?.hint).toBeUndefined();

    await play(board, 'd2d4', 'g1f3');
    expect(view.status).toEqual({ kind: 'retry', move: 'Bf4' });
    expect(board.current?.hint).toBe('c1f4');

    await play(board, 'c1f4');
    expect(view.status).toEqual({ kind: 'recall' });
    await play(board, 'd2d4', 'c1f4');
    expect(view.status).toEqual({
      kind: 'line-done',
      result: { learned: 0, remembered: 1, forgotten: 1, recallRounds: 1, level: 'learned' },
    });
  });

  it('un repaso sin fallos termina la línea sin repetirla', async () => {
    const { presenter, view, board, clock, id } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');
    clock.advanceHours(5);
    view.next();
    await settle();
    view.statuses.length = 0;

    await play(board, 'd2d4', 'c1f4');

    expect(view.statuses).not.toContainEqual({ kind: 'recall-start' });
    expect(view.status).toEqual({ kind: 'line-done', result: { learned: 0, remembered: 2, forgotten: 0, level: 'learned' } });
  });

  it('el examen pregunta todas tus jugadas sin flecha y, al terminar, vuelve a las líneas', async () => {
    const { presenter, view, board, id, closed } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');

    await presenter.exam(id, 0);
    expect(view.session).toBe('exam');
    expect(view.status).toEqual({ kind: 'review' });
    expect(board.current?.hint).toBeUndefined();
    await play(board, 'd2d4', 'c1f4');

    expect(view.status).toEqual({
      kind: 'line-done',
      result: { learned: 0, remembered: 2, forgotten: 0, level: 'learned', exam: { asked: 2, correct: 2, failed: [] } },
    });
    view.next();
    expect(closed).toEqual([`exam:${id}`]);
  });

  it('en el examen, lo fallado se apunta y la línea se repite de memoria', async () => {
    const { presenter, view, board, id } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');
    await presenter.exam(id, 0);

    await play(board, 'd2d4', 'g1f3', 'c1f4');
    expect(view.status).toEqual({ kind: 'recall' });
    await play(board, 'd2d4', 'c1f4');

    expect(view.status).toEqual({
      kind: 'line-done',
      result: { learned: 0, remembered: 1, forgotten: 1, recallRounds: 1, level: 'learned', exam: { asked: 2, correct: 1, failed: ['2. Bf4'] } },
    });
  });

  it('aprender una línea nueva elegida en la lista no cuenta como examen', async () => {
    const { presenter, view, board, id } = await setup(LONDON);

    await presenter.exam(id, 0);
    expect(view.status).toEqual({ kind: 'learn', move: 'd4' });
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');

    expect(view.status).toEqual({
      kind: 'line-done',
      result: { learned: 2, remembered: 0, forgotten: 0, recallRounds: 1, level: 'learned' },
    });
  });

  it('con negras el tablero se gira y empieza jugando la app', async () => {
    const { presenter, view, board, id } = await setup('1. e4 c6 2. d4 d5 *', 'black');

    await presenter.open(id);

    expect(board.current).toMatchObject({ orientation: 'black', lastMove: 'e2e4', hint: 'c7c6' });
    expect(view.status).toEqual({ kind: 'learn', move: 'c6' });
  });

  it('cuando no queda nada pendiente lo dice, con la hora del próximo repaso', async () => {
    const { presenter, view, board, id } = await setup(LONDON);
    await presenter.open(id);
    await play(board, 'd2d4', 'c1f4', 'd2d4', 'c1f4');

    view.next();
    await settle();

    expect(view.status).toEqual({ kind: 'idle', nextDueAt: '2026-12-10T16:00:00.000Z', newLimitReached: false });
  });

  it('volver avisa para mostrar la lista y deja de jugar la línea', async () => {
    const { presenter, view, board, id, closed } = await setup('1. e4 c6 2. d4 d5 *', 'black');
    await presenter.open(id);
    const rendered = board.states.length;

    view.back();
    await play(board, 'c7c6');

    expect(closed).toEqual([`practice:${id}`]);
    expect(board.states).toHaveLength(rendered);
  });
});

describe('LineDrillPresenter con el análisis de Stockfish', () => {
  // La línea del catálogo termina en 2…f6??: la app añade cómo castigarlo.
  const DAMIANO = '1. e4 e5 2. Nf3 f6 *';
  const PUNISHMENT = ['f3e5', 'd1h5', 'h5e5'] as const;

  it('al aprender muestra la barra de evaluación y avisa de castigar el error del rival', async () => {
    const { presenter, view, board, id } = await setup(DAMIANO, 'white', DAMIANO_ANALYSIS);

    await presenter.open(id);
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 30 } }, orientation: 'white' });
    expect(view.evaluation?.evaluation.whiteShare).toBeCloseTo(0.528, 3);

    await play(board, 'e2e4', 'g1f3');
    expect(view.status).toEqual({ kind: 'learn', move: 'Nxe5', punish: { move: '2… f6', judgement: 'blunder' } });
    expect(view.moves).toBe('1. e4 e5 2. Nf3 f6??');
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 250 } } });
    expect(board.current?.hint).toBe('f3e5');
  });

  it('al repetir de memoria no hay barra ni marcas; al terminar vuelven y el resumen dice la evaluación', async () => {
    const { presenter, view, board, id } = await setup(DAMIANO, 'white', DAMIANO_ANALYSIS);
    await presenter.open(id);
    await play(board, 'e2e4', 'g1f3', ...PUNISHMENT);

    expect(view.status).toEqual({ kind: 'recall' });
    expect(view.evaluation).toBeUndefined();
    await play(board, 'e2e4', 'g1f3');
    expect(view.moves).toBe('1. e4 e5 2. Nf3 f6');
    expect(view.evaluation).toBeUndefined();

    await play(board, ...PUNISHMENT);
    expect(view.status).toMatchObject({ kind: 'line-done', result: { evaluation: { whiteScore: { cp: 250 }, userColor: 'white' } } });
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 250 } } });
    expect(view.moves).toBe('1. e4 e5 2. Nf3 f6?? 3. Nxe5 fxe5 4. Qh5+ Ke7 5. Qxe5+');
  });

  it('en un examen la barra se oculta hasta terminar la línea', async () => {
    const { presenter, view, board, id } = await setup(DAMIANO, 'white', DAMIANO_ANALYSIS);
    await presenter.open(id);
    await play(board, 'e2e4', 'g1f3', ...PUNISHMENT, 'e2e4', 'g1f3', ...PUNISHMENT);

    await presenter.exam(id, 0);
    expect(view.status).toEqual({ kind: 'review' });
    expect(view.evaluation).toBeUndefined();
    await play(board, 'e2e4', 'g1f3', ...PUNISHMENT);

    expect(view.status).toMatchObject({ kind: 'line-done' });
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 250 } } });
  });

  it('donde no llega el análisis, la barra la calcula el motor del celular y se ajusta mientras piensa', async () => {
    const evaluator = new FakeLiveEvaluator();
    const { presenter, view, board, id } = await setup('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 *', 'white', DAMIANO_ANALYSIS, evaluator);
    await presenter.open(id);
    await play(board, 'e2e4', 'g1f3');
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 30 } }, thinking: false });
    expect(evaluator.asked).toEqual([]);

    await play(board, 'f1c4');

    expect(evaluator.asked.at(-1)).toBe(fenAfter('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'));
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 30 } }, thinking: true });
    evaluator.says({ whiteScore: { cp: 45 }, depth: 8, final: false });
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 45 } }, thinking: true });
    evaluator.says({ whiteScore: { cp: 52 }, depth: 20, final: true });
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 52 } }, thinking: false });
  });

  it('al preguntar de memoria el motor del celular no piensa: no daría pistas', async () => {
    const evaluator = new FakeLiveEvaluator();
    const { presenter, view, board, id } = await setup('1. e4 e5 2. Nf3 Nc6 3. Bc4 *', 'white', DAMIANO_ANALYSIS, evaluator);
    await presenter.open(id);

    await play(board, 'e2e4', 'g1f3', 'f1c4', 'e2e4', 'g1f3');
    expect(view.status).toEqual({ kind: 'recall' });
    expect(view.evaluation).toBeUndefined();
    expect(evaluator.thinking).toBe(false);

    await play(board, 'f1c4');
    expect(view.status).toMatchObject({ kind: 'line-done' });
    expect(evaluator.asked.at(-1)).toBe(fenAfter('e2e4 e7e5 g1f3 b8c6 f1c4'));
    evaluator.says({ whiteScore: { cp: 40 }, depth: 20, final: true });
    expect(view.evaluation).toMatchObject({ evaluation: { whiteScore: { cp: 40 } }, thinking: false });
  });

  it('si el motor del celular falla, la barra se oculta', async () => {
    const evaluator = new FakeLiveEvaluator();
    const { presenter, view, board, id } = await setup('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 *', 'white', DAMIANO_ANALYSIS, evaluator);
    await presenter.open(id);
    await play(board, 'e2e4', 'g1f3', 'f1c4');

    evaluator.says(undefined);

    expect(view.evaluation).toBeUndefined();
  });

  it('sin análisis no hay barra', async () => {
    const { presenter, view, id } = await setup(LONDON);

    await presenter.open(id);

    expect(view.evaluation).toBeUndefined();
    expect(view.status).toEqual({ kind: 'learn', move: 'd4' });
  });
});
