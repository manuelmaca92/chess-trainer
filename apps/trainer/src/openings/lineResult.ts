import type { DrillGrade, LineDrill, MasteryLevel } from '@chess-trainer/core';
import { moveLabel } from './moveList';
import type { ExamResult, LineEvaluation, LineResult } from './OpeningsPorts';

/** Lo que hace falta para resumir una línea terminada. */
export interface FinishedLine {
  /** La pasada por la línea, sin el repaso inmediato de memoria. */
  readonly pass: LineDrill;
  readonly level: MasteryLevel;
  /** Vueltas del repaso inmediato (0 si no hizo falta). */
  readonly recallRounds: number;
  readonly exam: boolean;
  /** Lo que da Stockfish al final de la línea, si se conoce. */
  readonly evaluation?: LineEvaluation;
}

export function lineResultOf({ pass, level, recallRounds, exam, evaluation }: FinishedLine): LineResult {
  const result: LineResult = {
    learned: countOf(pass, 'learned'),
    remembered: countOf(pass, 'remembered', 'recalled'),
    forgotten: countOf(pass, 'forgotten'),
    recallRounds: recallRounds > 0 ? recallRounds : undefined,
    level,
    evaluation,
  };
  return exam && result.remembered + result.forgotten > 0 ? { ...result, exam: examOf(pass, result) } : result;
}

function countOf(drill: LineDrill, ...grades: readonly DrillGrade[]): number {
  return drill.outcomes.filter((outcome) => grades.includes(outcome.grade)).length;
}

/**
 * En el examen cuentan las jugadas preguntadas sin flecha: las nuevas se enseñan y no puntúan. Si
 * todas eran nuevas (al aprender una línea elegida en la lista), no hubo examen.
 */
function examOf(pass: LineDrill, { remembered, forgotten }: LineResult): ExamResult {
  const forgottenKeys = new Set(pass.outcomes.filter((outcome) => outcome.grade === 'forgotten').map((outcome) => outcome.key));
  const failed = pass.line.plies.filter((ply) => ply.byUser && forgottenKeys.has(ply.key)).map(moveLabel);
  return { asked: remembered + forgotten, correct: remembered, failed };
}
