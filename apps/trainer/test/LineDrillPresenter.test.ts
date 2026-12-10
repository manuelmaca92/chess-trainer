import type { RepertoireSummary } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { LineDrillPresenter } from '../src/openings/LineDrillPresenter';
import type { DrillStatus, LineDrillView } from '../src/openings/OpeningsPorts';
import { FakeBoard, FakeClock, openingsTrainer, settle } from './support/openingsFakes';

class FakeDrillView implements LineDrillView {
  readonly statuses: DrillStatus[] = [];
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

  open(): void {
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
  let closed = false;
  const presenter = new LineDrillPresenter({ trainer, view, board, pause: () => Promise.resolve(), onClose: () => (closed = true) });
  presenter.start();
  return { presenter, view, board, clock, id: summary.id, wasClosed: () => closed };
}

async function play(board: FakeBoard, move: string): Promise<void> {
  board.play(move);
  await settle();
}

describe('LineDrillPresenter', () => {
  it('enseña las jugadas nuevas con una flecha y la app juega las del rival', async () => {
    const { presenter, view, board, id } = await setup('1. d4 d5 2. Bf4 Nf6 3. e3 *');

    await presenter.open(id);
    expect(view.status).toEqual({ kind: 'learn', move: 'd4' });
    expect(board.current).toMatchObject({ orientation: 'white', hint: 'd2d4' });
    expect(board.current?.legalMoves).toContain('d2d4');

    await play(board, 'd2d4');
    expect(view.status).toEqual({ kind: 'learn', move: 'Bf4' });
    expect(view.moves).toBe('1. d4 d5');
    expect(board.current?.lastMove).toBe('d7d5');

    await play(board, 'c1f4');
    await play(board, 'e2e3');
    expect(view.status).toEqual({ kind: 'line-done', learned: 3, remembered: 0, forgotten: 0 });
    expect(view.summary).toMatchObject({ learned: 3, fresh: 0 });
    expect(view.moves).toBe('1. d4 d5 2. Bf4 Nf6 3. e3');
  });

  it('al aprender, una jugada distinta solo pide jugar la marcada', async () => {
    const { presenter, view, board, id } = await setup('1. d4 d5 2. Bf4 *');
    await presenter.open(id);

    await play(board, 'e2e4');

    expect(view.statuses.slice(-2)).toEqual([
      { kind: 'wrong', move: 'e4' },
      { kind: 'learn', move: 'd4' },
    ]);
    expect(board.current).toMatchObject({ fen: expect.stringContaining('PPPPPPPP') as string, hint: 'd2d4' });
  });

  it('al repasar no hay flecha; un fallo la muestra y obliga a repetir la correcta', async () => {
    const { presenter, view, board, clock, id } = await setup('1. d4 d5 2. Bf4 *');
    await presenter.open(id);
    await play(board, 'd2d4');
    await play(board, 'c1f4');
    clock.advanceHours(5);

    view.next();
    await settle();
    expect(view.status).toEqual({ kind: 'review' });
    expect(board.current?.hint).toBeUndefined();

    await play(board, 'd2d4');
    await play(board, 'g1f3');
    expect(view.status).toEqual({ kind: 'retry', move: 'Bf4' });
    expect(board.current?.hint).toBe('c1f4');

    await play(board, 'c1f4');
    expect(view.status).toEqual({ kind: 'line-done', learned: 0, remembered: 1, forgotten: 1 });
  });

  it('con negras el tablero se gira y empieza jugando la app', async () => {
    const { presenter, view, board, id } = await setup('1. e4 c6 2. d4 d5 *', 'black');

    await presenter.open(id);

    expect(board.current).toMatchObject({ orientation: 'black', lastMove: 'e2e4', hint: 'c7c6' });
    expect(view.status).toEqual({ kind: 'learn', move: 'c6' });
  });

  it('cuando no queda nada pendiente lo dice, con la hora del próximo repaso', async () => {
    const { presenter, view, board, id } = await setup('1. d4 d5 2. Bf4 *');
    await presenter.open(id);
    await play(board, 'd2d4');
    await play(board, 'c1f4');

    view.next();
    await settle();

    expect(view.status).toEqual({ kind: 'idle', nextDueAt: '2026-12-10T16:00:00.000Z', newLimitReached: false });
  });

  it('volver avisa para mostrar la lista y deja de jugar la línea', async () => {
    const { presenter, view, board, id, wasClosed } = await setup('1. e4 c6 2. d4 d5 *', 'black');
    await presenter.open(id);
    const rendered = board.states.length;

    view.back();
    await play(board, 'c7c6');

    expect(wasClosed()).toBe(true);
    expect(board.states).toHaveLength(rendered);
  });
});
