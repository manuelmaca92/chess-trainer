import type { ChessPosition, ChessPositionFactory } from '../../domain/chess/ChessPosition';
import type { Fen } from '../../domain/chess/Fen';
import type { CostlyMistake } from '../../domain/games/GameStatistics';
import type { PlayerGame } from '../../domain/games/PlayerGame';
import type { WeaknessProfile } from '../../domain/games/WeaknessFindings';

/** Un error caro listo para mostrar: la posición y las jugadas en notación algebraica. */
export interface DescribedMistake extends CostlyMistake {
  /** La posición antes de tu jugada. */
  readonly fen: Fen;
  /** El número de jugada, como en la planilla ("12." con blancas, "12..." con negras). */
  readonly moveNumber: number;
  readonly playedSan: string;
  readonly bestSan?: string;
}

/** Tu perfil de debilidades, con los errores caros descritos para mostrarlos. */
export type PlayerProfile = Omit<WeaknessProfile, 'costliestMistakes'> & {
  readonly costliestMistakes: readonly DescribedMistake[];
};

export function describeMistakes(
  mistakes: readonly CostlyMistake[],
  games: readonly PlayerGame[],
  positions: ChessPositionFactory,
): DescribedMistake[] {
  const byId = new Map(games.map((game) => [game.id, game]));
  return mistakes.flatMap((mistake) => {
    const game = byId.get(mistake.gameId);
    return game === undefined ? [] : [describe(mistake, positionBefore(game, mistake.assessment.ply, positions))];
  });
}

function describe(mistake: CostlyMistake, position: ChessPosition): DescribedMistake {
  const { move, bestMove } = mistake.assessment;
  const described = {
    ...mistake,
    fen: position.fen,
    moveNumber: Number(position.fen.split(' ')[5] ?? 1),
    playedSan: position.describe(move).san,
  };
  return bestMove === undefined ? described : { ...described, bestSan: position.describe(bestMove).san };
}

function positionBefore(game: PlayerGame, ply: number, positions: ChessPositionFactory): ChessPosition {
  return game.moves.slice(0, ply).reduce((position, move) => position.play(move), positions.fromFen(game.initialFen));
}
