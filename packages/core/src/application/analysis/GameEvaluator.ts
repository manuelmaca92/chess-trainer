import type { ChessPosition, ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { GameRecord } from '../../domain/chess/GameRecord';
import type { UciMove } from '../../domain/chess/UciMove';
import type { AnalysisLimit } from '../../domain/engine/AnalysisLimit';
import type { ChessEngine } from '../../domain/engine/ChessEngine';
import { Score } from '../../domain/engine/Score';
import { NEVER_CANCELLED, throwIfCancelled, type CancellationToken } from '../ports/CancellationToken';

export interface EvaluatedPosition {
  readonly position: ChessPosition;
  /** Desde el punto de vista de quien mueve. */
  readonly score: Score;
  readonly bestMove?: UciMove;
}

/** Evalúa con el motor, una a una, las posiciones de una partida. */
export class GameEvaluator {
  constructor(
    private readonly engine: ChessEngine,
    private readonly positions: ChessPositionFactory,
    private readonly limit: AnalysisLimit,
  ) {}

  /** La posición inicial y la resultante de cada jugada. */
  replay(game: GameRecord): ChessPosition[] {
    let position = this.positions.fromFen(game.initialFen);
    const timeline = [position];
    for (const move of game.moves) {
      position = position.play(move);
      timeline.push(position);
    }
    return timeline;
  }

  async evaluate(timeline: readonly ChessPosition[], cancellation: CancellationToken = NEVER_CANCELLED): Promise<EvaluatedPosition[]> {
    const evaluated: EvaluatedPosition[] = [];
    for (const position of timeline) {
      throwIfCancelled(cancellation);
      evaluated.push(await this.evaluateOne(position));
    }
    return evaluated;
  }

  private async evaluateOne(position: ChessPosition): Promise<EvaluatedPosition> {
    if (position.isCheckmate()) return { position, score: Score.checkmated() };
    if (position.isGameOver()) return { position, score: Score.centipawns(0) };
    const analysis = await this.engine.analyse({ fen: position.fen, limit: this.limit, multiPv: 1 });
    const best = analysis.lines[0];
    return { position, score: best?.score ?? Score.centipawns(0), bestMove: best?.moves[0] };
  }
}
