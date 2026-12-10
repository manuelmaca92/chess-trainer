import { materialBalance } from '../chess/material';
import { destinationSquare } from '../chess/UciMove';
import { solverColorOf, solverMoveDetailsOf, solverMovesOf, type PuzzleDraft } from './PuzzleDraft';

/** Patrón Specification: cada regla de calidad es un objeto independiente y combinable. */
export interface PuzzleSpecification {
  /** Se usa como motivo de descarte en los informes. */
  readonly name: string;
  isSatisfiedBy(draft: PuzzleDraft): boolean;
}

export function firstUnsatisfied(
  specifications: readonly PuzzleSpecification[],
  draft: PuzzleDraft,
): PuzzleSpecification | undefined {
  return specifications.find((specification) => !specification.isSatisfiedBy(draft));
}

/** Un puzzle de ventaja debe ganar material de verdad (o coronar, o dar mate); si no, es solo "posicional". */
export class ConvertsAdvantageSpecification implements PuzzleSpecification {
  readonly name = 'converts-advantage';

  constructor(private readonly minMaterialGain: number) {}

  isSatisfiedBy(draft: PuzzleDraft): boolean {
    const { solution } = draft;
    if (solution.kind === 'mate' || solution.settledPosition.isCheckmate()) {
      return true;
    }
    if (solverMoveDetailsOf(solution).some((details) => details.promotion)) {
      return true;
    }
    const solver = solverColorOf(draft);
    const gain =
      materialBalance(solution.settledPosition, solver) - materialBalance(draft.candidate.positionAfter, solver);
    return gain >= this.minMaterialGain;
  }
}

/** Descarta los de una sola jugada que consisten en recapturar la pieza que el rival acaba de comer. */
export class NotTrivialRecaptureSpecification implements PuzzleSpecification {
  readonly name = 'trivial-recapture';

  isSatisfiedBy(draft: PuzzleDraft): boolean {
    const solverMoves = solverMovesOf(draft.solution);
    const [onlyMove] = solverMoves;
    if (solverMoves.length !== 1 || !onlyMove) {
      return true;
    }
    const { positionBefore, mistake } = draft.candidate;
    const mistakeWasCapture = positionBefore.describe(mistake).captured !== undefined;
    return !(mistakeWasCapture && destinationSquare(onlyMove) === destinationSquare(mistake));
  }
}
