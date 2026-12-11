import type { Color, LineOverview, OpeningsTrainer } from '@chess-trainer/core';
import { ExclusiveRunner } from '../shared/ExclusiveRunner';
import { moveLabel, moveListOf } from './moveList';
import type { LineItem, RepertoireLinesView } from './OpeningsPorts';

export interface RepertoireLinesDependencies {
  readonly trainer: OpeningsTrainer;
  readonly view: RepertoireLinesView;
  /** Se llama al elegir una línea para examinarse (o aprenderla, si es nueva). */
  readonly onExam: (repertoireId: string, lineIndex: number) => void;
  /** Se llama al volver a la lista de repertorios. */
  readonly onClose: () => void;
}

/**
 * Presenter de las líneas de un repertorio: cada una con su nivel, lo que toca repasar, su punto flojo y lo
 * que dice Stockfish (las jugadas dudosas marcadas y la evaluación al final).
 */
export class RepertoireLinesPresenter {
  private repertoireId: string | undefined;
  private readonly runner: ExclusiveRunner;

  constructor(private readonly dependencies: RepertoireLinesDependencies) {
    this.runner = new ExclusiveRunner((message) => {
      dependencies.view.showMessage({ kind: 'error', message });
    });
  }

  start(): void {
    const { view, onExam, onClose } = this.dependencies;
    view.onBack(onClose);
    view.onExam((lineIndex) => {
      if (this.repertoireId !== undefined) onExam(this.repertoireId, lineIndex);
    });
  }

  open(repertoireId: string): Promise<void> {
    this.repertoireId = repertoireId;
    this.dependencies.view.open();
    return this.runner.run(() => this.refresh(repertoireId));
  }

  private async refresh(repertoireId: string): Promise<void> {
    const { trainer, view } = this.dependencies;
    view.showMessage({ kind: 'loading' });
    const { summary, lines } = await trainer.lines(repertoireId);
    view.showLines({ summary, lines: lines.map((line) => lineItemOf(line, summary.color)) });
  }
}

function lineItemOf({ line, level, moves, due, weakest, insight }: LineOverview, userColor: Color): LineItem {
  const whiteScore = insight.whiteScores.at(-1);
  return {
    index: line.index,
    moves: moveListOf(line.plies, insight.judgements),
    level,
    userMoves: moves,
    due,
    weakest: weakest === undefined ? undefined : { move: moveLabel(weakest.ply), lapses: weakest.lapses },
    evaluation: whiteScore === undefined ? undefined : { whiteScore, userColor },
  };
}
