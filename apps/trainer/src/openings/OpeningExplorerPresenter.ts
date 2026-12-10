import {
  STANDARD_START_FEN,
  type ChessPositionFactory,
  type Color,
  type ImportResult,
  type LibraryEntry,
  type OpeningCatalog,
  type OpeningGroup,
  type OpeningsTrainer,
} from '@chess-trainer/core';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import { playLine } from './moveList';
import { matchesSearch, openingLabel, searchAliasesOf, searchableText } from './openingNames';
import type { OpeningExplorerView, OpeningItem, OpeningPreview } from './OpeningsPorts';

export interface OpeningExplorerDependencies {
  readonly trainer: OpeningsTrainer;
  readonly positions: ChessPositionFactory;
  readonly view: OpeningExplorerView;
  /** Se llama con el repertorio recién armado, para empezar a practicarlo. */
  readonly onTrain: (repertoireId: string) => void;
  /** Se llama al volver de la ficha de una apertura a la lista. */
  readonly onClose: () => void;
}

/** Al buscar, cuántas aperturas se muestran como mucho: más no caben en una pantalla de celular. */
export const MAX_SEARCH_RESULTS = 50;

interface LoadedCatalog {
  readonly catalog: OpeningCatalog;
  /** Texto de búsqueda de cada apertura: su nombre en español, el del catálogo, sus palabras en español y su ECO. */
  readonly searchable: ReadonlyMap<string, string>;
}

/**
 * Presenter del explorador: todas las aperturas del catálogo por color o buscando por nombre, y la ficha de
 * cada una, desde donde se aprende con blancas o con negras.
 */
export class OpeningExplorerPresenter {
  private color: Color = 'white';
  private query = '';
  /** Las fichas abiertas, de la primera a la actual: "Atrás" vuelve a la anterior. */
  private trail: string[] = [];
  private loaded: LoadedCatalog | undefined;
  private starters: readonly LibraryEntry[] = [];
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: OpeningExplorerDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showMessage({ kind: 'error', message });
    });
  }

  async start(): Promise<void> {
    const { trainer, view } = this.dependencies;
    view.onColorChange((color) => {
      this.filter(color, this.query);
    });
    view.onSearch((query) => {
      this.filter(this.color, query);
    });
    view.onOpen((name) => {
      this.open(name);
    });
    view.onBack(() => {
      this.back();
    });
    view.onLearn((name, color) => void this.runner.run(() => this.learn(() => trainer.addOpening(name, color))));
    view.onLearnStarter((entryId) => void this.runner.run(() => this.learn(() => trainer.addFromLibrary(entryId))));
    view.showMessage({ kind: 'loading' });
    await this.runner.run(() => this.load());
  }

  private async load(): Promise<void> {
    const { trainer, view } = this.dependencies;
    const [catalog, starters] = await Promise.all([trainer.catalog(), this.loadStarters()]);
    const searchable = new Map(catalog.all().map((group) => [group.name, searchTextOf(group)]));
    this.loaded = { catalog, searchable };
    this.starters = starters;
    view.showMessage({ kind: 'ready' });
    this.showList();
  }

  /** Sin la biblioteca de repertorios listos se puede seguir usando el catálogo. */
  private async loadStarters(): Promise<readonly LibraryEntry[]> {
    try {
      return await this.dependencies.trainer.library();
    } catch {
      return [];
    }
  }

  private filter(color: Color, query: string): void {
    this.color = color;
    this.query = query;
    this.showList();
  }

  private showList(): void {
    if (this.loaded === undefined) return;
    const searching = this.query.trim() !== '';
    const groups = searching ? this.search(this.loaded) : this.loaded.catalog.families().filter((group) => group.color === this.color);
    this.dependencies.view.showList({
      color: this.color,
      query: this.query,
      starters: searching ? [] : this.starters.filter((entry) => entry.color === this.color),
      items: groups.slice(0, searching ? MAX_SEARCH_RESULTS : undefined).map(itemOf),
      total: groups.length,
    });
  }

  private search({ catalog, searchable }: LoadedCatalog): OpeningGroup[] {
    return catalog.all().filter((group) => matchesSearch(searchable.get(group.name) ?? '', this.query));
  }

  private open(name: string): void {
    this.trail.push(name);
    this.showPreview(name);
  }

  private back(): void {
    this.trail.pop();
    const previous = this.trail.at(-1);
    if (previous !== undefined) {
      this.showPreview(previous);
      return;
    }
    this.showList();
    this.dependencies.onClose();
  }

  private showPreview(name: string): void {
    const catalog = this.loaded?.catalog;
    const group = catalog?.get(name);
    if (catalog === undefined || group === undefined) return;
    this.dependencies.view.showPreview(this.previewOf(group, catalog));
  }

  private previewOf(group: OpeningGroup, catalog: OpeningCatalog): OpeningPreview {
    const start = this.dependencies.positions.fromFen(STANDARD_START_FEN);
    const { text, position } = playLine(start, group.main.moves);
    const lastMove = group.main.moves.at(-1) ?? group.main.moves[0];
    if (lastMove === undefined) throw new Error(`La apertura "${group.name}" no tiene jugadas`);
    return { item: itemOf(group), fen: position.fen, lastMove, moves: text, variations: catalog.variationsOf(group.name).map(itemOf) };
  }

  private async learn(action: () => Promise<ImportResult>): Promise<void> {
    this.dependencies.view.showMessage({ kind: 'working' });
    const { summary } = await action();
    this.trail = [];
    this.dependencies.view.showMessage({ kind: 'ready' });
    this.showList();
    this.dependencies.onTrain(summary.id);
  }
}

function searchTextOf({ name, main }: OpeningGroup): string {
  return searchableText(`${openingLabel(name)} ${name} ${searchAliasesOf(name)} ${main.eco}`);
}

function itemOf(group: OpeningGroup): OpeningItem {
  return { name: group.name, label: openingLabel(group.name), eco: group.main.eco, lines: group.openings.length, color: group.color };
}
