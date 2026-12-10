import type { PuzzleDraft } from '../PuzzleDraft';
import type { Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

/** 0,8 en la escala de probabilidad equivale a unos +6 peones. */
const DEFAULT_CRUSHING_WIN_CHANCES = 0.8;

export class AdvantageThemeDetector implements ThemeDetector {
  constructor(private readonly crushingWinChances = DEFAULT_CRUSHING_WIN_CHANCES) {}

  detect(draft: PuzzleDraft): readonly Theme[] {
    if (draft.solution.kind !== 'advantage') {
      return [];
    }
    return [draft.solution.finalWinChances >= this.crushingWinChances ? 'crushing' : 'advantage'];
  }
}
