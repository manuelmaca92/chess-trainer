import type { ImportResult, LibraryEntry, OpeningsTrainer } from '@chess-trainer/core';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import type { RepertoireListView } from './OpeningsPorts';

export interface RepertoireListDependencies {
  readonly trainer: OpeningsTrainer;
  readonly view: RepertoireListView;
  /** Se llama cuando el usuario quiere practicar un repertorio. */
  readonly onTrain: (repertoireId: string) => void;
}

/** Presenter de la lista de repertorios: tus repertorios, los de ejemplo y la importación de PGN. */
export class RepertoireListPresenter {
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: RepertoireListDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showMessage({ kind: 'error', message });
    });
  }

  async start(): Promise<void> {
    const { trainer, view, onTrain } = this.dependencies;
    view.onTrain(onTrain);
    view.onRemove((id) => void this.runner.run(() => this.remove(id)));
    view.onAddStarter((entryId) => void this.runner.run(() => this.add(() => trainer.addFromLibrary(entryId))));
    view.onImport(
      (request) => void this.runner.run(() => this.add(() => trainer.importPgn(request.pgn, { name: request.name, color: request.color }))),
    );
    await this.show();
  }

  /** Muestra la lista con los números al día (por ejemplo, al volver de practicar). */
  show(): Promise<void> {
    this.dependencies.view.open();
    return this.runner.run(() => this.refresh());
  }

  private async refresh(): Promise<void> {
    const { trainer, view } = this.dependencies;
    const [repertoires, starters] = await Promise.all([trainer.list(), this.starters()]);
    const added = new Set(repertoires.map((repertoire) => repertoire.name));
    view.showRepertoires(repertoires, starters.filter((entry) => !added.has(entry.name)));
  }

  /** Sin la biblioteca (por ejemplo, sin conexión antes de la primera visita) se pueden seguir usando los repertorios propios. */
  private async starters(): Promise<readonly LibraryEntry[]> {
    try {
      return await this.dependencies.trainer.library();
    } catch {
      return [];
    }
  }

  private async add(action: () => Promise<ImportResult>): Promise<void> {
    this.dependencies.view.showMessage({ kind: 'working' });
    const result = await action();
    await this.refresh();
    this.dependencies.view.showMessage({ kind: 'added', result });
  }

  private async remove(id: string): Promise<void> {
    const { trainer, view } = this.dependencies;
    const name = (await trainer.list()).find((repertoire) => repertoire.id === id)?.name ?? '';
    await trainer.remove(id);
    await this.refresh();
    view.showMessage({ kind: 'removed', name });
  }
}
