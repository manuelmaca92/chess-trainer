import { solverMovesOf, type PuzzleDraft } from '../PuzzleDraft';
import type { Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

/** Tema según cuántas jugadas debe encontrar quien resuelve: 1, 2, 3 o más. */
const THEME_BY_SOLVER_MOVES: readonly Theme[] = ['oneMove', 'short', 'long'];

export class LengthThemeDetector implements ThemeDetector {
  detect(draft: PuzzleDraft): readonly Theme[] {
    const solverMoves = solverMovesOf(draft.solution).length;
    return [THEME_BY_SOLVER_MOVES[solverMoves - 1] ?? 'veryLong'];
  }
}
