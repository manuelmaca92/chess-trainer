import { Score, type Color, type Fen, type ScoreRecord } from '@chess-trainer/core';
import type { EvaluationBar, LineDrillView, LiveEvaluator, ShownEvaluation } from './OpeningsPorts';

/** La barra que toca en la posición que se ve. */
export interface EvaluationSpot {
  readonly fen: Fen;
  /** Lo que ya dijo Stockfish en el análisis previo; sin eso, la evalúa el motor del celular. */
  readonly whiteScore: ScoreRecord | undefined;
  readonly orientation: Color;
}

export function shownEvaluationOf(whiteScore: ScoreRecord): ShownEvaluation {
  return { whiteScore, whiteShare: (Score.fromRecord(whiteScore).winChances() + 1) / 2 };
}

function barOf(whiteScore: ScoreRecord, orientation: Color, thinking: boolean): EvaluationBar {
  return { evaluation: shownEvaluationOf(whiteScore), orientation, thinking };
}

/**
 * Alimenta la barra de evaluación. Con lo que Stockfish ya analizó, al instante; si la posición no está
 * en el análisis, con el motor del celular, que la va ajustando mientras piensa, como en Chess.com.
 * Mientras empieza a pensar, la barra se queda donde estaba en lugar de desaparecer.
 */
export class EvaluationFeed {
  private shown: EvaluationBar | undefined;

  constructor(
    private readonly view: Pick<LineDrillView, 'showEvaluation'>,
    private readonly evaluator?: LiveEvaluator,
  ) {}

  /** La barra de esta posición; sin posición (no toca mostrarla), se oculta y el motor deja de pensar. */
  show(spot: EvaluationSpot | undefined): void {
    this.evaluator?.stop();
    if (spot?.whiteScore !== undefined) this.display(barOf(spot.whiteScore, spot.orientation, false));
    else if (spot === undefined || this.evaluator === undefined) this.display(undefined);
    else this.think(this.evaluator, spot);
  }

  private think(evaluator: LiveEvaluator, spot: EvaluationSpot): void {
    this.display(this.shown === undefined ? undefined : { ...this.shown, thinking: true });
    evaluator.evaluate(spot.fen, (live) => {
      this.display(live === undefined ? undefined : barOf(live.whiteScore, spot.orientation, !live.final));
    });
  }

  private display(bar: EvaluationBar | undefined): void {
    this.shown = bar;
    this.view.showEvaluation(bar);
  }
}
