import type { OpeningAnalysisSource } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import type { LinesMessage, LinesOverview, RepertoireLinesView } from '../src/openings/OpeningsPorts';
import { RepertoireLinesPresenter } from '../src/openings/RepertoireLinesPresenter';
import { DAMIANO_ANALYSIS, FakeClock, openingsTrainer, settle } from './support/openingsFakes';

class FakeLinesView implements RepertoireLinesView {
  overview: LinesOverview | undefined;
  message: LinesMessage | undefined;
  back: () => void = () => undefined;
  exam: (lineIndex: number) => void = () => undefined;

  onBack(handler: () => void): void {
    this.back = handler;
  }

  onExam(handler: (lineIndex: number) => void): void {
    this.exam = handler;
  }

  open(): void {
    this.overview = undefined;
  }

  showLines(overview: LinesOverview): void {
    this.overview = overview;
  }

  showMessage(message: LinesMessage): void {
    this.message = message;
  }
}

async function setup(pgn = '1. d4 d5 (1... Nf6 2. Bf4) 2. Bf4 *', analysis?: OpeningAnalysisSource) {
  const trainer = openingsTrainer(new FakeClock(), { analysis });
  const { summary } = await trainer.importPgn(pgn, { color: 'white' });
  const view = new FakeLinesView();
  const events: string[] = [];
  const presenter = new RepertoireLinesPresenter({
    trainer,
    view,
    onExam: (id, lineIndex) => events.push(`exam:${id}:${lineIndex}`),
    onClose: () => events.push('close'),
  });
  presenter.start();
  return { presenter, trainer, view, events, id: summary.id };
}

describe('RepertoireLinesPresenter', () => {
  it('muestra cada línea con sus jugadas, su nivel y su jugada más fallada', async () => {
    const { presenter, trainer, view, id } = await setup();
    const assignment = await trainer.nextLine(id);
    if (assignment.kind !== 'drill') throw new Error('Se esperaba una línea');
    const outcomes = assignment.drill.line.plies.filter((ply) => ply.byUser).map((ply) => ({ key: ply.key, grade: 'learned' as const }));
    await trainer.record(id, assignment.drill.line.index, outcomes);

    await presenter.open(id);

    expect(view.overview?.summary.lineLevels).toMatchObject({ seen: 1, new: 1 });
    expect(view.overview?.lines).toEqual([
      { index: 0, moves: '1. d4 d5 2. Bf4', level: 'seen', userMoves: 2, due: 0, weakest: undefined },
      { index: 1, moves: '1. d4 Nf6 2. Bf4', level: 'new', userMoves: 2, due: 0, weakest: undefined },
    ]);
  });

  it('marca las jugadas dudosas y dice cómo queda la línea según Stockfish', async () => {
    const { presenter, view, id } = await setup('1. e4 e5 2. Nf3 f6 *', DAMIANO_ANALYSIS);

    await presenter.open(id);

    expect(view.overview?.lines[0]).toMatchObject({
      moves: '1. e4 e5 2. Nf3 f6?? 3. Nxe5 fxe5 4. Qh5+ Ke7 5. Qxe5+',
      evaluation: { whiteScore: { cp: 250 }, userColor: 'white' },
    });
  });

  it('avisa a la app al elegir una línea para examinarse y al volver', async () => {
    const { presenter, view, events, id } = await setup();
    await presenter.open(id);

    view.exam(1);
    view.back();
    await settle();

    expect(events).toEqual([`exam:${id}:1`, 'close']);
  });
});
