import type { ChessPosition } from '../../domain/chess/ChessPosition';
import type { GameRecord } from '../../domain/chess/GameRecord';
import { nonPawnMaterial } from '../../domain/chess/material';
import type { ChessEngine } from '../../domain/engine/ChessEngine';
import type { GameAnalysis, PositionEvaluation } from '../../domain/games/MoveAssessment';
import { toGameRecord, type PlayerGame } from '../../domain/games/PlayerGame';
import { MistakeDetector } from '../../domain/puzzle/MistakeDetector';
import type { Puzzle } from '../../domain/puzzle/Puzzle';
import { GameEvaluator, type EvaluatedPosition } from '../analysis/GameEvaluator';
import { throwIfCancelled, type CancellationToken } from '../ports/CancellationToken';
import { createPuzzleCrafter } from '../puzzle-generation/createPuzzleGenerator';
import type { PuzzleCrafter } from '../puzzle-generation/PuzzleCrafter';
import { candidateAt } from '../puzzle-generation/ScanGameForMistakes';
import type { GamesContext } from './GamesContext';

export interface AnalyzedGame {
  readonly analysis: GameAnalysis;
  readonly puzzles: readonly Puzzle[];
}

/**
 * Analiza una partida con un motor ya arrancado: evalúa cada posición y convierte los errores más
 * claros (tuyos o del rival) en puzzles verificados.
 */
export class GameAnalyst {
  private readonly evaluator: GameEvaluator;
  private readonly detector: MistakeDetector;
  private readonly crafter: PuzzleCrafter;

  constructor(
    engine: ChessEngine,
    private readonly context: GamesContext,
  ) {
    const { positions, settings } = context;
    this.evaluator = new GameEvaluator(engine, positions, settings.evaluation);
    this.detector = new MistakeDetector(settings.generator.mistakes);
    this.crafter = createPuzzleCrafter(engine, settings.generator);
  }

  async analyse(game: PlayerGame, cancellation: CancellationToken): Promise<AnalyzedGame> {
    const record = toGameRecord(game);
    const timeline = this.evaluator.replay(record);
    const evaluated = await this.evaluator.evaluate(timeline, cancellation);
    const puzzles = await this.puzzlesFrom(record, timeline, evaluated, cancellation);
    return {
      analysis: {
        gameId: game.id,
        analyzedAt: this.context.clock.now().toISOString(),
        evaluations: evaluated.map(toEvaluation),
        puzzleIds: puzzles.map((puzzle) => puzzle.id),
      },
      puzzles,
    };
  }

  /** Los errores que más cambian la partida primero, hasta el máximo de puzzles por partida. */
  private async puzzlesFrom(
    record: GameRecord,
    timeline: readonly ChessPosition[],
    evaluated: readonly EvaluatedPosition[],
    cancellation: CancellationToken,
  ): Promise<Puzzle[]> {
    const { generator, maxPuzzlesPerGame } = this.context.settings;
    const mistakes = this.detector
      .detect(evaluated.map((entry) => entry.score))
      .filter((mistake) => mistake.ply >= generator.scan.skipFirstPlies)
      .sort((a, b) => b.swing - a.swing);
    const puzzles: Puzzle[] = [];
    for (const mistake of mistakes) {
      if (puzzles.length >= maxPuzzlesPerGame) break;
      throwIfCancelled(cancellation);
      const crafted = await this.crafter.craft(candidateAt(record, timeline, mistake.ply));
      if (crafted.ok) puzzles.push(crafted.value);
    }
    return puzzles;
  }
}

function toEvaluation({ position, score, bestMove }: EvaluatedPosition): PositionEvaluation {
  const evaluation = { score: score.toRecord(), material: nonPawnMaterial(position) };
  return bestMove === undefined ? evaluation : { ...evaluation, bestMove };
}
