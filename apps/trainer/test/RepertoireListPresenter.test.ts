import type { RepertoireSummary } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import type { ImportRequest, LibraryMessage, RepertoireListView } from '../src/openings/OpeningsPorts';
import { RepertoireListPresenter } from '../src/openings/RepertoireListPresenter';
import { FakeClock, openingsTrainer, settle } from './support/openingsFakes';

class FakeListView implements RepertoireListView {
  repertoires: readonly RepertoireSummary[] = [];
  message: LibraryMessage | undefined;
  train: (id: string) => void = () => undefined;
  lines: (id: string) => void = () => undefined;
  remove: (id: string) => void = () => undefined;
  import: (request: ImportRequest) => void = () => undefined;

  onTrain(handler: (id: string) => void): void {
    this.train = handler;
  }

  onShowLines(handler: (id: string) => void): void {
    this.lines = handler;
  }

  onRemove(handler: (id: string) => void): void {
    this.remove = handler;
  }

  onImport(handler: (request: ImportRequest) => void): void {
    this.import = handler;
  }

  open(): void {
    this.message = undefined;
  }

  showRepertoires(repertoires: readonly RepertoireSummary[]): void {
    this.repertoires = repertoires;
  }

  showMessage(message: LibraryMessage): void {
    this.message = message;
  }
}

async function setup() {
  const view = new FakeListView();
  const trained: string[] = [];
  const shown: string[] = [];
  const presenter = new RepertoireListPresenter({
    trainer: openingsTrainer(new FakeClock()),
    view,
    onTrain: (id) => trained.push(id),
    onShowLines: (id) => shown.push(id),
  });
  await presenter.start();
  return { presenter, view, trained, shown };
}

describe('RepertoireListPresenter', () => {
  it('importa un PGN pegado con el nombre y el color elegidos', async () => {
    const { view } = await setup();
    expect(view.repertoires).toEqual([]);

    view.import({ pgn: '1. e4 c6 2. d4 d5 *', name: 'Mi Caro-Kann', color: 'black' });
    await settle();

    expect(view.repertoires).toEqual([expect.objectContaining({ name: 'Mi Caro-Kann', color: 'black', moves: 2 })]);
    expect(view.message).toMatchObject({ kind: 'added', result: { summary: { lines: 1, moves: 2 } } });
  });

  it('muestra el motivo si el PGN no se puede leer', async () => {
    const { view } = await setup();

    view.import({ pgn: '1. e4 e5 2. Ke3 *', name: '', color: 'white' });
    await settle();

    expect(view.message).toEqual({ kind: 'error', message: expect.stringContaining('"Ke3"') as string });
    expect(view.repertoires).toEqual([]);
  });

  it('elimina un repertorio y avisa a la app cuando quieres practicarlo o ver sus líneas', async () => {
    const { view, trained, shown } = await setup();
    view.import({ pgn: '1. d4 d5 2. Bf4 *', name: 'Sistema Londres', color: 'white' });
    await settle();
    const id = view.repertoires[0]?.id ?? '';
    expect(view.repertoires[0]?.lineLevels).toMatchObject({ new: 1 });

    view.train(id);
    view.lines(id);
    view.remove(id);
    await settle();

    expect(trained).toEqual([id]);
    expect(shown).toEqual([id]);
    expect(view.repertoires).toEqual([]);
    expect(view.message).toEqual({ kind: 'removed', name: 'Sistema Londres' });
  });
});
