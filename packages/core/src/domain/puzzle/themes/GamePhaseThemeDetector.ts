import { DEFAULT_GAME_PHASE_LIMITS, gamePhaseOf, type GamePhaseLimits } from '../../chess/GamePhase';
import { nonPawnMaterial } from '../../chess/material';
import type { PuzzleDraft } from '../PuzzleDraft';
import type { Theme } from '../Theme';
import type { ThemeDetector } from './ThemeDetector';

/** Etiqueta el puzzle con la fase en que se cometió el error (apertura, medio juego o final). */
export class GamePhaseThemeDetector implements ThemeDetector {
  constructor(private readonly limits: GamePhaseLimits = DEFAULT_GAME_PHASE_LIMITS) {}

  detect(draft: PuzzleDraft): readonly Theme[] {
    const { ply, positionAfter } = draft.candidate;
    return [gamePhaseOf(ply, nonPawnMaterial(positionAfter), this.limits)];
  }
}
