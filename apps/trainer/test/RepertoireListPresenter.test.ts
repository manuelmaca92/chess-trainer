import type { LibraryEntry, RepertoireSummary } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import type { ImportRequest, LibraryMessage, RepertoireListView } from '../src/openings/OpeningsPorts';
import { RepertoireListPresenter } from '../src/openings/RepertoireListPresenter';
import { FakeClock, StaticLibrary, openingsTrainer, settle } from './support/openingsFakes';

class FakeListView implements RepertoireListView {
  repertoires: readonly RepertoireSummary[] = [];
  starters: readonly LibraryEntry[] = [];
  message: LibraryMessage | undefined;
  train: (id: string) => void = () => undefined;
  remove: (id: string) => void = () => undefined;
  addStarter: (id: string) => void = () => undefined;
  import: (request: ImportRequest) => void = () => undefined;

  onTrain(handler: (id: string) => void): void {
    this.train = handler;
  }

  onRemove(handler: (id: string) => void): void {
    this.remove = handler;
  }

  onAddStarter(handler: (id: string) => void): void {
    this.addStarter = handler;
  }

  onImport(handler: (request: ImportRequest) => void): void {
    this.import = handler;
  }

  open(): void {
    this.message = undefined;
  }

  showRepertoires(repertoires: readonly RepertoireSummary[], starters: readonly LibraryEntry[]): void {
    this.repertoires = repertoires;
    this.starters = starters;
  }

  showMessage(message: LibraryMessage): void {
    this.message = message;
  }
}

const LIBRARY = new StaticLibrary([
  { id: 'londres', name: 'Sistema Londres', color: 'white', description: 'Con blancas', pgn: '1. d4 d5 2. Bf4 *' },
]);

async function setup() {
  const view = new FakeListView();
  const trained: string[] = [];
  const presenter = new RepertoireListPresenter({ trainer: openingsTrainer(new FakeClock(), LIBRARY), view, onTrain: (id) => trained.push(id) });
  await presenter.start();
  return { presenter, view, trained };
}

describe('RepertoireListPresenter', () => {
  it('ofrece los repertorios de ejemplo y deja de ofrecer los ya añadidos', async () => {
    const { view } = await setup();
    expect(view.starters.map((entry) => entry.id)).toEqual(['londres']);

    view.addStarter('londres');
    await settle();

    expect(view.repertoires.map((repertoire) => repertoire.name)).toEqual(['Sistema Londres']);
    expect(view.starters).toEqual([]);
    expect(view.message).toMatchObject({ kind: 'added', result: { summary: { lines: 1, moves: 2 } } });
  });

  it('importa un PGN pegado con el nombre y el color elegidos', async () => {
    const { view } = await setup();

    view.import({ pgn: '1. e4 c6 2. d4 d5 *', name: 'Mi Caro-Kann', color: 'black' });
    await settle();

    expect(view.repertoires).toEqual([expect.objectContaining({ name: 'Mi Caro-Kann', color: 'black', moves: 2 })]);
  });

  it('muestra el motivo si el PGN no se puede leer', async () => {
    const { view } = await setup();

    view.import({ pgn: '1. e4 e5 2. Ke3 *', name: '', color: 'white' });
    await settle();

    expect(view.message).toEqual({ kind: 'error', message: expect.stringContaining('"Ke3"') as string });
    expect(view.repertoires).toEqual([]);
  });

  it('elimina un repertorio y avisa a la app cuando quieres practicarlo', async () => {
    const { view, trained } = await setup();
    view.addStarter('londres');
    await settle();
    const id = view.repertoires[0]?.id ?? '';

    view.train(id);
    view.remove(id);
    await settle();

    expect(trained).toEqual([id]);
    expect(view.repertoires).toEqual([]);
    expect(view.message).toEqual({ kind: 'removed', name: 'Sistema Londres' });
  });
});
