import type { RepertoireSummary } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { LineDrillPresenter } from '../src/openings/LineDrillPresenter';
import type { DrillSessionKind, DrillStatus, LineDrillView } from '../src/openings/OpeningsPorts';
import { FakeBoard, FakeClock, openingsTrainer, settle } from './support/openingsFakes';

class FakeDrillView implements LineDrillView {
  readonly statuses: DrillStatus[] = [];
  session: DrillSessionKind | undefined;
  summary: RepertoireSummary | undefined;
  moves = '';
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

  showStatus(status: DrillStatus): void {
    this.statuses.push(status);
  }
}

async function setup(pgn: string, color: 'white' | 'black' = 'white') {
  const clock = new FakeClock();
  const trainer = openingsTrainer(clock);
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
