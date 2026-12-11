import { toUciMove, type Color, type NamedOpening } from '@chess-trainer/core';
import { ChessJsPositionFactory } from '@chess-trainer/adapters';
import { describe, expect, it } from 'vitest';
import { MAX_SEARCH_RESULTS, OpeningExplorerPresenter } from '../src/openings/OpeningExplorerPresenter';
import type { ExplorerList, ExplorerMessage, OpeningExplorerView, OpeningPreview } from '../src/openings/OpeningsPorts';
import { FakeClock, StaticCatalog, StaticLibrary, openingsTrainer, settle } from './support/openingsFakes';

class FakeExplorerView implements OpeningExplorerView {
  list: ExplorerList | undefined;
  preview: OpeningPreview | undefined;
  message: ExplorerMessage | undefined;
  color: (color: Color) => void = () => undefined;
  search: (query: string) => void = () => undefined;
  open: (name: string) => void = () => undefined;
  learn: (name: string, color: Color) => void = () => undefined;
  learnStarter: (entryId: string) => void = () => undefined;
  back: () => void = () => undefined;

  onColorChange(handler: (color: Color) => void): void {
    this.color = handler;
  }

  onSearch(handler: (query: string) => void): void {
    this.search = handler;
  }

  onOpen(handler: (name: string) => void): void {
    this.open = handler;
  }

  onLearn(handler: (name: string, color: Color) => void): void {
    this.learn = handler;
  }

  onLearnStarter(handler: (entryId: string) => void): void {
    this.learnStarter = handler;
  }

  onBack(handler: () => void): void {
    this.back = handler;
  }

  showList(list: ExplorerList): void {
    this.list = list;
    this.preview = undefined;
  }

  showPreview(preview: OpeningPreview): void {
    this.preview = preview;
  }

  showMessage(message: ExplorerMessage): void {
    this.message = message;
  }
}

function opening(eco: string, name: string, moves: string): NamedOpening {
  return { eco, name, moves: moves.split(' ').map(toUciMove) };
}

const CATALOG = [
  opening('B20', 'Sicilian Defense', 'e2e4 c7c5'),
  opening('B22', 'Sicilian Defense: Alapin Variation', 'e2e4 c7c5 c2c3'),
  opening('B90', 'Sicilian Defense: Najdorf Variation', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6'),
  opening('C50', 'Italian Game', 'e2e4 e7e5 g1f3 b8c6 f1c4'),
  opening('A04', 'Réti Opening', 'g1f3 d7d5 c2c4'),
];
const LIBRARY = new StaticLibrary([
  { id: 'caro-kann', name: 'Caro-Kann', color: 'black', description: 'Con negras contra 1.e4', pgn: '1. e4 c6 2. d4 d5 *' },
]);

async function setup(openings: readonly NamedOpening[] = CATALOG) {
  const view = new FakeExplorerView();
  const trained: string[] = [];
  let closed = 0;
  const presenter = new OpeningExplorerPresenter({
    trainer: openingsTrainer(new FakeClock(), { library: LIBRARY, catalog: new StaticCatalog(openings) }),
    positions: new ChessJsPositionFactory(),
    view,
    onTrain: (id) => trained.push(id),
    onClose: () => closed++,
  });
  await presenter.start();
  return { view, trained, closed: () => closed };
}

describe('OpeningExplorerPresenter', () => {
  it('muestra las familias que se eligen con el color elegido, con su nombre en español', async () => {
    const { view } = await setup();
    expect(view.message).toEqual({ kind: 'ready' });
    expect(view.list?.items.map((item) => item.label)).toEqual(['Apertura Italiana', 'Apertura Réti']);
    expect(view.list?.starters).toEqual([]);

    view.color('black');

    expect(view.list?.items).toEqual([{ name: 'Sicilian Defense', label: 'Defensa Siciliana', eco: 'B20', lines: 3, color: 'black' }]);
    expect(view.list?.starters.map((entry) => entry.id)).toEqual(['caro-kann']);
  });

  it('busca en todas las aperturas, en español o en inglés, sin importar tildes ni el color', async () => {
    const { view } = await setup();

    view.search('siciliana najdorf');
    expect(view.list?.items.map((item) => item.name)).toEqual(['Sicilian Defense: Najdorf Variation']);
    view.search('reti');
    expect(view.list?.items.map((item) => item.name)).toEqual(['Réti Opening']);
    view.search('defensa siciliana variante alapin');
    expect(view.list?.items.map((item) => item.name)).toEqual(['Sicilian Defense: Alapin Variation']);
    view.search('B22');
    expect(view.list?.items.map((item) => item.label)).toEqual(['Defensa Siciliana: Alapin Variation']);
    expect(view.list?.starters).toEqual([]);
  });

  it('al buscar muestra solo las primeras, y dice cuántas coinciden', async () => {
    const many = Array.from({ length: MAX_SEARCH_RESULTS + 5 }, (_, index) => opening('A00', `Test Opening ${index}`, 'e2e4'));
    const { view } = await setup(many);

    view.search('test');

    expect(view.list?.items).toHaveLength(MAX_SEARCH_RESULTS);
    expect(view.list?.total).toBe(MAX_SEARCH_RESULTS + 5);
  });

  it('la ficha muestra la posición, las jugadas y las variantes; "Atrás" vuelve paso a paso', async () => {
    const { view, closed } = await setup();

    view.open('Sicilian Defense');
    expect(view.preview).toMatchObject({ moves: '1. e4 c5', lastMove: 'c7c5', item: { lines: 3, color: 'black' } });
    expect(view.preview?.fen).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
    expect(view.preview?.variations.map((item) => item.name)).toEqual(['Sicilian Defense: Alapin Variation', 'Sicilian Defense: Najdorf Variation']);

    view.open('Sicilian Defense: Najdorf Variation');
    view.back();
    expect(view.preview?.item.name).toBe('Sicilian Defense');
    view.back();
    expect(closed()).toBe(1);
    expect(view.list).toBeDefined();
  });

  it('aprender una apertura arma el repertorio con el color elegido y lo abre para practicar', async () => {
    const { view, trained } = await setup();
    view.open('Sicilian Defense');

    view.learn('Sicilian Defense', 'white');
    await settle();

    expect(trained).toHaveLength(1);
    expect(view.message).toEqual({ kind: 'ready' });
  });

  it('los repertorios listos también se aprenden desde aquí', async () => {
    const { view, trained } = await setup();

    view.learnStarter('caro-kann');
    await settle();

    expect(trained).toHaveLength(1);
  });
});
