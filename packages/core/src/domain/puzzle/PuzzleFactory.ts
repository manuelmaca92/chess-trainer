import { createStableId } from '../shared/stableId';
import type { DifficultyEstimator } from './DifficultyEstimator';
import type { Puzzle } from './Puzzle';
import type { PuzzleDraft } from './PuzzleDraft';
import type { ThemeDetector } from './themes/ThemeDetector';

/** Factory: convierte un borrador validado en el puzzle definitivo (temas, rating e id estable). */
export class PuzzleFactory {
  constructor(
    private readonly themeDetector: ThemeDetector,
    private readonly difficultyEstimator: DifficultyEstimator,
  ) {}

  create(draft: PuzzleDraft): Puzzle {
    const { candidate, solution } = draft;
    const moves = [candidate.mistake, ...solution.moves];
    const themes = this.themeDetector.detect(draft);
    return {
      id: createStableId(`${candidate.positionBefore.fen}|${moves.join(' ')}`),
      fen: candidate.positionBefore.fen,
      moves,
      rating: this.difficultyEstimator.estimate(draft, themes),
      themes,
      source: { gameId: candidate.game.id, gameUrl: candidate.game.url, ply: candidate.ply },
    };
  }
}
