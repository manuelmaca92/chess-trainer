import { solverMovesOf, type PuzzleDraft } from '../PuzzleDraft';
import { mateInTheme, type Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

export class MateThemeDetector implements ThemeDetector {
  detect(draft: PuzzleDraft): readonly Theme[] {
    if (draft.solution.kind !== 'mate') {
      return [];
    }
    const mateIn = mateInTheme(solverMovesOf(draft.solution).length);
    return mateIn ? ['mate', mateIn] : ['mate'];
  }
}
