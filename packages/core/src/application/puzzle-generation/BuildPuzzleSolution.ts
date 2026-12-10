import type { ChessPosition } from '../../domain/chess/ChessPosition';
import type { UciMove } from '../../domain/chess/UciMove';
import type { ChessEngine, EngineAnalysis, EngineLine } from '../../domain/engine/ChessEngine';
import type { PuzzleKind } from '../../domain/puzzle/Puzzle';
import type { PuzzleSolution } from '../../domain/puzzle/PuzzleDraft';
import type { SolverMovePolicy } from '../../domain/puzzle/SolverMovePolicy';
import { failure, success, type Result } from '../../domain/shared/Result';
import type { SolutionBuilder } from './GeneratePuzzles';
import type { SolveSettings } from './GeneratorSettings';
import { SolutionWalk } from './SolutionWalk';

export type SolutionRejection = 'not-winning-on-deep-check' | 'no-unique-first-move' | 'ambiguous-mate';

export type SolverMovePolicies = Readonly<Record<PuzzleKind, SolverMovePolicy>>;

/**
 * Caso de uso: desde la posición tras el error, construye la solución con análisis profundo.
 * En cada turno de quien resuelve exige una jugada única (según la política del tipo de puzzle);
 * en cada turno del rival toma su mejor defensa.
 */
export class BuildPuzzleSolution implements SolutionBuilder {
  constructor(
    private readonly engine: ChessEngine,
    private readonly settings: SolveSettings,
    private readonly policies: SolverMovePolicies,
  ) {}

  async execute(start: ChessPosition): Promise<Result<PuzzleSolution, SolutionRejection>> {
    const opening = await this.analyse(start, 2);
    const kind = this.classify(opening);
    if (!kind) {
      return failure('not-winning-on-deep-check');
    }
    const walk = await this.walk(start, opening, this.policies[kind]);
    return this.toSolution(kind, walk, opening);
  }

  private classify(analysis: EngineAnalysis): PuzzleKind | undefined {
    const score = analysis.lines[0]?.score;
    if (!score) {
      return undefined;
    }
    const movesToMate = score.isForcedMateForSideToMove() ? score.movesToMate() : undefined;
    if (movesToMate !== undefined && movesToMate <= this.settings.maxMateIn) {
      return 'mate';
    }
    return score.winChances() >= this.settings.minWinChances ? 'advantage' : undefined;
  }

  private async walk(start: ChessPosition, opening: EngineAnalysis, policy: SolverMovePolicy): Promise<SolutionWalk> {
    const walk = new SolutionWalk(start);
    let next = acceptedBestLine(opening, policy);
    while (next) {
      walk.addSolverMove(requireFirstMove(next), next.score.winChances());
      next = await this.continueAfterSolverMove(walk, policy);
    }
    return walk;
  }

  /** Juega la mejor defensa y devuelve la siguiente jugada de quien resuelve, si es única. */
  private async continueAfterSolverMove(walk: SolutionWalk, policy: SolverMovePolicy): Promise<EngineLine | undefined> {
    if (walk.lastPosition.isGameOver()) {
      return undefined;
    }
    const defence = (await this.analyse(walk.lastPosition, 1)).lines[0]?.moves[0];
    if (!defence) {
      return undefined;
    }
    walk.proposeDefence(defence);
    if (walk.solverMoveCount >= this.settings.maxSolverMoves) {
      return undefined;
    }
    return acceptedBestLine(await this.analyse(walk.frontier, 2), policy);
  }

  private toSolution(
    kind: PuzzleKind,
    walk: SolutionWalk,
    opening: EngineAnalysis,
  ): Result<PuzzleSolution, SolutionRejection> {
    if (walk.solverMoveCount === 0) {
      return failure(kind === 'mate' ? 'ambiguous-mate' : 'no-unique-first-move');
    }
    if (kind === 'mate' && !walk.lastPosition.isCheckmate()) {
      return failure('ambiguous-mate');
    }
    return success({
      kind,
      moves: walk.confirmedMoves(),
      positions: walk.confirmedPositions(),
      settledPosition: walk.frontier,
      finalWinChances: walk.finalWinChances,
      firstMoveStableFromDepth: opening.bestMoveStableFromDepth,
    });
  }

  private analyse(position: ChessPosition, multiPv: number): Promise<EngineAnalysis> {
    return this.engine.analyse({ fen: position.fen, limit: this.settings.limit, multiPv });
  }
}

function acceptedBestLine(analysis: EngineAnalysis, policy: SolverMovePolicy): EngineLine | undefined {
  const [best, runnerUp] = analysis.lines;
  return best && policy.accepts(best, runnerUp) ? best : undefined;
}

function requireFirstMove(line: EngineLine): UciMove {
  const [move] = line.moves;
  if (!move) {
    throw new Error('El motor devolvió una variante sin jugadas');
  }
  return move;
}
