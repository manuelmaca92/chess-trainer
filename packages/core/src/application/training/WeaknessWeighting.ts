import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { Theme } from '../../domain/puzzle/Theme';
import type { PuzzleAttempt } from '../../domain/training/Training';
import type { PuzzleWeighting, SelectionContext } from './PuzzleSelection';

export interface WeaknessWeights {
  /** Extra para los puzzles sacados de tus partidas. */
  readonly ownPuzzle: number;
  /** Extra por cada tema en el que fallas en tus partidas. */
  readonly focusTheme: number;
  /** Extra por cada punto de fallo por encima de tu media en un tema de puzzles (0,2 → 0,2 × esto). */
  readonly failureExcess: number;
  /** Intentos mínimos de un tema para fiarse de su tasa de fallo. */
  readonly minAttemptsPerTheme: number;
}

export const DEFAULT_WEAKNESS_WEIGHTS: WeaknessWeights = { ownPuzzle: 2, focusTheme: 1, failureExcess: 5, minAttemptsPerTheme: 4 };

/**
 * Pesa cada puzzle según tus debilidades: los de tus partidas, los de los temas que fallas en ellas
 * y los de los temas de puzzles que fallas más que la media salen con más frecuencia.
 */
export class WeaknessWeighting implements PuzzleWeighting {
  constructor(private readonly weights: WeaknessWeights = DEFAULT_WEAKNESS_WEIGHTS) {}

  prepare(context: SelectionContext): (puzzle: Puzzle) => number {
    const { ownPuzzle, focusTheme, failureExcess } = this.weights;
    const focus = new Set(context.focus.themes);
    const excess = this.failureExcessByTheme(context.attempts);
    return (puzzle) => {
      const own = context.focus.ownPuzzleIds.has(puzzle.id) ? ownPuzzle : 0;
      const themes = puzzle.themes.reduce(
        (sum, theme) => sum + (focus.has(theme) ? focusTheme : 0) + (excess.get(theme) ?? 0) * failureExcess,
        0,
      );
      return 1 + own + themes;
    };
  }

  /** Por tema, cuánto más fallas que tu media (solo lo que supera la media). */
  private failureExcessByTheme(attempts: readonly PuzzleAttempt[]): Map<Theme, number> {
    const rated = attempts.filter((attempt) => attempt.rated);
    if (rated.length === 0) return new Map();
    const average = rated.filter((attempt) => !attempt.solved).length / rated.length;
    const byTheme = new Map<Theme, { tries: number; failures: number }>();
    for (const attempt of rated) {
      for (const theme of attempt.themes) {
        const known = byTheme.get(theme) ?? { tries: 0, failures: 0 };
        byTheme.set(theme, { tries: known.tries + 1, failures: known.failures + (attempt.solved ? 0 : 1) });
      }
    }
    const excess = [...byTheme].flatMap(([theme, { tries, failures }]): [Theme, number][] =>
      tries >= this.weights.minAttemptsPerTheme && failures / tries > average ? [[theme, failures / tries - average]] : [],
    );
    return new Map(excess);
  }
}
