import type { ChessPosition } from '../chess/ChessPosition';
import type { UciMove } from '../chess/UciMove';
import { judgementOf, winChancesLost, type JudgementThresholds, type MoveJudgement } from '../engine/MoveJudgement';
import { Score, type ScoreRecord } from '../engine/Score';
import { lastOf, requireAt } from '../shared/collections';
import type { OpeningAnalysis } from './OpeningAnalysis';
import type { BookLine } from './RepertoireBook';

/** Lo que dice Stockfish de una línea: para la barra de evaluación y para marcar las jugadas dudosas. */
export interface LineInsight {
  /**
   * La evaluación de cada posición de la línea (la inicial y la de después de cada jugada), desde las
   * blancas como en una barra de evaluación, no desde quien mueve. undefined si no se conoce.
   */
  readonly whiteScores: readonly (ScoreRecord | undefined)[];
  /** Cómo es cada jugada de la línea; undefined si no se sabe. */
  readonly judgements: readonly (MoveJudgement | undefined)[];
}

/**
 * Evalúa cada posición de la línea con el análisis del catálogo. Las que no están analizadas pero siguen
 * la mejor continuación de una que sí lo está (como las jugadas que añadió el motor) toman su evaluación.
 */
export function lineInsightOf(line: BookLine, analysis: OpeningAnalysis, thresholds?: JudgementThresholds): LineInsight {
  const last = lastOf(line.plies);
  const positions = [...line.plies.map((ply) => ply.before), last.before.play(last.move)];
  const moves = line.plies.map((ply) => ply.move);
  const scores = positions.map((_, index) => scoreAt(index, positions, moves, analysis));
  return {
    whiteScores: scores.map((score, index) => whiteScoreOf(score, positions[index])),
    judgements: moves.map((_, ply) => judgementBetween(scores[ply], scores[ply + 1], thresholds)),
  };
}

/** Desde quien mueve en esa posición: la suya, o la de la posición anterior más cercana cuya mejor continuación llega aquí. */
function scoreAt(index: number, positions: readonly ChessPosition[], moves: readonly UciMove[], analysis: OpeningAnalysis): Score | undefined {
  for (let start = index; start >= 0; start--) {
    const analyzed = analysis.at(requireAt(positions, start));
    const played = moves.slice(start, index);
    if (analyzed === undefined || !played.every((move, ply) => analyzed.line[ply] === move)) continue;
    const score = Score.fromRecord(analyzed.score);
    return played.length % 2 === 0 ? score : score.fromOpponentPerspective();
  }
  return undefined;
}

function whiteScoreOf(score: Score | undefined, position: ChessPosition | undefined): ScoreRecord | undefined {
  if (score === undefined || position === undefined) return undefined;
  return score.forWhite(position.sideToMove).toRecord();
}

function judgementBetween(before: Score | undefined, after: Score | undefined, thresholds?: JudgementThresholds): MoveJudgement | undefined {
  return before === undefined || after === undefined ? undefined : judgementOf(winChancesLost(before, after), thresholds);
}
