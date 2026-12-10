import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { Theme } from '../../domain/puzzle/Theme';
import type { Glicko2Rating } from '../../domain/rating/Glicko2';
import type { PuzzleAttempt } from '../../domain/training/Training';
import type { RandomSource } from '../ports/TrainingPorts';

/** Lo que conviene entrenar según tus partidas (fase 4). */
export interface TrainingFocus {
  /** Temas en los que fallas más en tus partidas, por ejemplo "endgame". */
  readonly themes: readonly Theme[];
  /** Puzzles sacados de tus propias partidas. */
  readonly ownPuzzleIds: ReadonlySet<string>;
}

export const NO_FOCUS: TrainingFocus = { themes: [], ownPuzzleIds: new Set() };

/** Puerto: de dónde sale el foco (el perfil de tus partidas, o nada si aún no lo hay). */
export interface TrainingFocusSource {
  load(): Promise<TrainingFocus>;
}

export interface SelectionContext {
  readonly player: Glicko2Rating;
  /** Del más antiguo al más reciente. */
  readonly attempts: readonly PuzzleAttempt[];
  readonly focus: TrainingFocus;
}

/** Strategy: cómo elegir el siguiente puzzle entre los disponibles. */
export interface PuzzleSelectionStrategy {
  choose(candidates: readonly Puzzle[], context: SelectionContext): Puzzle | undefined;
}

/** Strategy: cuánto conviene un puzzle (1 es lo normal; más, más probable que salga). */
export interface PuzzleWeighting {
  prepare(context: SelectionContext): (puzzle: Puzzle) => number;
}

export const UNIFORM_WEIGHTING: PuzzleWeighting = { prepare: () => () => 1 };

/** Anchos de ventana alrededor del rating, de más estrecho a más amplio. */
const DEFAULT_WINDOWS = [100, 200, 400] as const;

/**
 * Elige al azar un puzzle cercano a tu rating, con más probabilidad para los que más te convienen;
 * si no hay ninguno cerca, amplía la ventana y, como último recurso, toma el más cercano.
 */
export class RatingWindowSelection implements PuzzleSelectionStrategy {
  constructor(
    private readonly random: RandomSource,
    private readonly windows: readonly number[] = DEFAULT_WINDOWS,
    private readonly weighting: PuzzleWeighting = UNIFORM_WEIGHTING,
  ) {}

  choose(candidates: readonly Puzzle[], context: SelectionContext): Puzzle | undefined {
    const { rating } = context.player;
    for (const width of this.windows) {
      const near = candidates.filter((puzzle) => Math.abs(puzzle.rating - rating) <= width);
      if (near.length > 0) return this.weightedPick(near, this.weighting.prepare(context));
    }
    return closestTo(candidates, rating);
  }

  private weightedPick(puzzles: readonly Puzzle[], weightOf: (puzzle: Puzzle) => number): Puzzle | undefined {
    const weights = puzzles.map(weightOf);
    let remaining = this.random.next() * weights.reduce((sum, weight) => sum + weight, 0);
    for (const [index, puzzle] of puzzles.entries()) {
      remaining -= weights[index] ?? 0;
      if (remaining < 0) return puzzle;
    }
    return puzzles.at(-1);
  }
}

function closestTo(candidates: readonly Puzzle[], rating: number): Puzzle | undefined {
  return candidates.reduce<Puzzle | undefined>(
    (best, puzzle) =>
      best === undefined || Math.abs(puzzle.rating - rating) < Math.abs(best.rating - rating) ? puzzle : best,
    undefined,
  );
}
