import type { MoveDetails } from '../../chess/ChessPosition';
import { solverMoveDetailsOf, type PuzzleDraft } from '../PuzzleDraft';
import type { Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

/** Alguna jugada de la solución corona un peón. */
export class PromotionThemeDetector implements ThemeDetector {
  detect(draft: PuzzleDraft): readonly Theme[] {
    return solverMoveDetailsOf(draft.solution).some((details) => details.promotion) ? ['promotion'] : [];
  }
}

/** La primera jugada no captura, no da jaque ni corona: son las más difíciles de ver. */
export class QuietMoveThemeDetector implements ThemeDetector {
  detect(draft: PuzzleDraft): readonly Theme[] {
    const [firstMove] = solverMoveDetailsOf(draft.solution);
    return firstMove && isQuiet(firstMove) ? ['quietMove'] : [];
  }
}

function isQuiet(details: MoveDetails): boolean {
  return details.captured === undefined && details.promotion === undefined && !details.givesCheck;
}
