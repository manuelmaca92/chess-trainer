import type { Color, LineDrill, LineInsight, MoveJudgement } from '@chess-trainer/core';
import type { EvaluationSpot } from './EvaluationFeed';
import { moveLabel, moveListOf } from './moveList';
import type { FlawJudgement, LineEvaluation, NotedMove } from './OpeningsPorts';

export function isFlaw(judgement: MoveJudgement | undefined): judgement is FlawJudgement {
  return judgement !== undefined && judgement !== 'good';
}

/** Para enseñar una jugada nueva: si el rival acaba de equivocarse (la tuya lo castiga) y si la tuya es dudosa. */
export interface LearnNotes {
  readonly punish?: NotedMove;
  readonly flaw?: FlawJudgement;
}

/**
 * Las pistas de Stockfish sobre la línea en práctica: la barra de evaluación y las marcas de las jugadas
 * dudosas. Se ven mientras aprendes con flechas y al terminar la línea; si la línea te pide jugadas de
 * memoria (un repaso, un examen o el repaso inmediato), hasta el final no: serían una ayuda.
 */
export class DrillHints {
  constructor(
    private readonly insight: LineInsight,
    /** Tu color: el que está abajo en el tablero. */
    private readonly userColor: Color,
  ) {}

  /** La posición que se ve y lo que Stockfish ya dijo de ella; undefined si la barra no toca. */
  spot(drill: LineDrill, finished: boolean): EvaluationSpot | undefined {
    if (!this.visible(drill, finished)) return undefined;
    return { fen: drill.position.fen, whiteScore: this.insight.whiteScores[drill.playedMoves.length], orientation: this.userColor };
  }

  /** Las jugadas ya hechas, con las marcas de Stockfish cuando se pueden ver. */
  moves(drill: LineDrill, finished: boolean): string {
    const plies = drill.line.plies.slice(0, drill.playedMoves.length);
    return moveListOf(plies, this.visible(drill, finished) ? this.insight.judgements : []);
  }

  /**
   * Al enseñar una jugada nueva (con flecha, así que no delata nada): si castiga un error del rival y si
   * Stockfish la ve dudosa aunque sea la de la apertura.
   */
  learnNotes(drill: LineDrill): LearnNotes {
    const index = drill.playedMoves.length;
    const previous = drill.line.plies[index - 1];
    const rival = this.insight.judgements[index - 1];
    const own = this.insight.judgements[index];
    const punish = previous !== undefined && !previous.byUser && isFlaw(rival) ? { move: moveLabel(previous), judgement: rival } : undefined;
    return { punish, flaw: isFlaw(own) ? own : undefined };
  }

  /** Lo que da Stockfish al final de la línea, para el resumen. */
  finalEvaluation(): LineEvaluation | undefined {
    const whiteScore = this.insight.whiteScores.at(-1);
    return whiteScore === undefined ? undefined : { whiteScore, userColor: this.userColor };
  }

  private visible(drill: LineDrill, finished: boolean): boolean {
    return finished || !drill.testsMemory;
  }
}
