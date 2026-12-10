import type { Puzzle } from '../../domain/puzzle/Puzzle';
import { Glicko2Calculator, DEFAULT_GLICKO2_SETTINGS, type Glicko2Rating, type Glicko2Settings } from '../../domain/rating/Glicko2';
import { summarizeTraining, type TrainingProfile, type TrainingSummary } from '../../domain/training/Training';
import type { Clock, PuzzleCatalog, TrainingRepository } from '../ports/TrainingPorts';
import type { PuzzleSelectionStrategy, TrainingFocusSource } from './PuzzleSelection';

export interface TrainingSettings {
  readonly glicko: Glicko2Settings;
  readonly initialDeviation: number;
  readonly initialVolatility: number;
  /** Incertidumbre del rating de un puzzle; el de los generados aún es una estimación sin calibrar. */
  readonly puzzleDeviation: number;
  readonly minStartingRating: number;
  readonly maxStartingRating: number;
}

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  glicko: DEFAULT_GLICKO2_SETTINGS,
  initialDeviation: 350,
  initialVolatility: 0.06,
  puzzleDeviation: 100,
  minStartingRating: 400,
  maxStartingRating: 3000,
};

export interface RatingChange {
  readonly before: Glicko2Rating;
  readonly after: Glicko2Rating;
  readonly rated: boolean;
}

export class TrainingNotStartedError extends Error {
  constructor() {
    super('Todavía no hay un perfil de entrenamiento: primero hay que elegir el nivel inicial');
    this.name = 'TrainingNotStartedError';
  }
}

async function requireProfile(repository: TrainingRepository): Promise<TrainingProfile> {
  const profile = await repository.loadProfile();
  if (profile === undefined) throw new TrainingNotStartedError();
  return profile;
}

/** Crea el perfil con el nivel que elige el jugador; la desviación alta deja que el rating se ajuste rápido. */
export class StartTraining {
  constructor(
    private readonly repository: TrainingRepository,
    private readonly clock: Clock,
    private readonly settings: TrainingSettings,
  ) {}

  async execute(startingRating: number): Promise<void> {
    const { minStartingRating, maxStartingRating, initialDeviation, initialVolatility } = this.settings;
    if (!Number.isFinite(startingRating) || startingRating < minStartingRating || startingRating > maxStartingRating) {
      throw new RangeError(`El rating inicial debe estar entre ${minStartingRating} y ${maxStartingRating}`);
    }
    await this.repository.saveProfile({
      rating: { rating: startingRating, deviation: initialDeviation, volatility: initialVolatility },
      createdAt: this.clock.now().toISOString(),
    });
  }
}

export class GetTrainingSummary {
  constructor(private readonly repository: TrainingRepository) {}

  async execute(): Promise<TrainingSummary | undefined> {
    const [profile, attempts] = await Promise.all([this.repository.loadProfile(), this.repository.listAttempts()]);
    return profile === undefined ? undefined : summarizeTraining(profile, attempts);
  }
}

/** Siguiente puzzle: primero los que nunca has intentado; agotados esos, repasa los que fallaste. */
export class PickNextPuzzle {
  constructor(
    private readonly catalog: PuzzleCatalog,
    private readonly repository: TrainingRepository,
    private readonly selection: PuzzleSelectionStrategy,
    private readonly focus: TrainingFocusSource,
  ) {}

  async execute(): Promise<Puzzle | undefined> {
    const [puzzles, profile, attempts, focus] = await Promise.all([
      this.catalog.load(),
      requireProfile(this.repository),
      this.repository.listAttempts(),
      this.focus.load(),
    ]);
    const context = { player: profile.rating, attempts, focus };
    const attempted = new Set(attempts.map((attempt) => attempt.puzzleId));
    const unseen = puzzles.filter((puzzle) => !attempted.has(puzzle.id));
    if (unseen.length > 0) return this.selection.choose(unseen, context);
    const solved = new Set(attempts.filter((attempt) => attempt.solved).map((attempt) => attempt.puzzleId));
    return this.selection.choose(
      puzzles.filter((puzzle) => !solved.has(puzzle.id)),
      context,
    );
  }
}

/** Registra el intento y actualiza el rating con Glicko-2, tratando el puzzle como un rival. */
export class RecordPuzzleResult {
  private readonly calculator: Glicko2Calculator;

  constructor(
    private readonly repository: TrainingRepository,
    private readonly clock: Clock,
    private readonly settings: TrainingSettings,
  ) {
    this.calculator = new Glicko2Calculator(settings.glicko);
  }

  async execute(puzzle: Puzzle, solved: boolean): Promise<RatingChange> {
    const [profile, attempts] = await Promise.all([requireProfile(this.repository), this.repository.listAttempts()]);
    const rated = !attempts.some((attempt) => attempt.puzzleId === puzzle.id);
    const after = rated ? this.rate(profile.rating, puzzle, solved) : profile.rating;
    const attempt = {
      puzzleId: puzzle.id,
      solved,
      rated,
      attemptedAt: this.clock.now().toISOString(),
      puzzleRating: puzzle.rating,
      themes: puzzle.themes,
      ratingBefore: profile.rating.rating,
      ratingAfter: after.rating,
    };
    await this.repository.recordAttempt(attempt, { ...profile, rating: after });
    return { before: profile.rating, after, rated };
  }

  private rate(player: Glicko2Rating, puzzle: Puzzle, solved: boolean): Glicko2Rating {
    const opponent = { rating: puzzle.rating, deviation: this.settings.puzzleDeviation };
    return this.calculator.rate(player, [{ opponent, score: solved ? 1 : 0 }]);
  }
}
