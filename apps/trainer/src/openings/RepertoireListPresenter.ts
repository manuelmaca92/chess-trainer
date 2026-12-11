import type { ImportResult, OpeningsTrainer } from '@chess-trainer/core';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import type { RepertoireListView } from './OpeningsPorts';

export interface RepertoireListDependencies {
  readonly trainer: OpeningsTrainer;
  readonly view: RepertoireListView;
  /** Se llama cuando el usuario quiere practicar un repertorio. */
  readonly onTrain: (repertoireId: string) => void;
  /** Se llama cuando el usuario quiere ver las líneas de un repertorio y su nivel. */
  readonly onShowLines: (repertoireId: string) => void;
}

/** Presenter de la lista de tus repertorios y de la importación de PGN (el catálogo lo lleva el explorador). */
export class RepertoireListPresenter {
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: RepertoireListDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showMessage({ kind: 'error', message });
    });
  }

  async start(): Promise<void> {
    const { trainer, view, onTrain, onShowLines } = this.dependencies;
    view.onTrain(onTrain);
    view.onShowLines(onShowLines);
    view.onRemove((id) => void this.runner.run(() => this.remove(id)));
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
    view.showRepertoires(await trainer.list());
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
