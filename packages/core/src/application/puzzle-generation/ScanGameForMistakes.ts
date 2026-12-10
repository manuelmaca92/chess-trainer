import type { ChessPosition, ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { GameRecord } from '../../domain/chess/GameRecord';
import type { ChessEngine } from '../../domain/engine/ChessEngine';
import type { MistakeDetector } from '../../domain/puzzle/MistakeDetector';
import type { MistakeCandidate } from '../../domain/puzzle/PuzzleDraft';
import { requireAt } from '../../domain/shared/collections';
import { GameEvaluator } from '../analysis/GameEvaluator';
import { NEVER_CANCELLED, type CancellationToken } from '../ports/CancellationToken';
import type { MistakeScanner } from './GeneratePuzzles';
import type { ScanSettings } from './GeneratorSettings';

/** Caso de uso: recorre una partida con una evaluación rápida y devuelve los errores candidatos a puzzle. */
export class ScanGameForMistakes implements MistakeScanner {
  private readonly evaluator: GameEvaluator;

  constructor(
    engine: ChessEngine,
    positions: ChessPositionFactory,
    private readonly detector: MistakeDetector,
    private readonly settings: ScanSettings,
  ) {
    this.evaluator = new GameEvaluator(engine, positions, settings.limit);
  }

  async execute(game: GameRecord, cancellation: CancellationToken = NEVER_CANCELLED): Promise<MistakeCandidate[]> {
    const timeline = this.evaluator.replay(game);
    const firstPly = Math.min(this.settings.skipFirstPlies, timeline.length - 1);
    const evaluated = await this.evaluator.evaluate(timeline.slice(firstPly), cancellation);
    return this.detector
      .detect(evaluated.map((entry) => entry.score), firstPly)
      .map((mistake) => candidateAt(game, timeline, mistake.ply));
  }
}

/** El error jugado en `ply`, con la posición de antes y la de después. */
export function candidateAt(game: GameRecord, timeline: readonly ChessPosition[], ply: number): MistakeCandidate {
  return {
    game,
    ply,
    mistake: requireAt(game.moves, ply),
    positionBefore: requireAt(timeline, ply),
    positionAfter: requireAt(timeline, ply + 1),
  };
}
