import type { ChessPosition, ChessPositionFactory } from '../chess/ChessPosition';
import type { Color } from '../chess/Color';
import type { Fen } from '../chess/Fen';
import type { UciMove } from '../chess/UciMove';
import { positionKey } from './Repertoire';
import type { RepertoireBook } from './RepertoireBook';

/** Lo que hace falta de una partida para compararla con tus repertorios. */
export interface DeviationCandidate {
  readonly userColor: Color;
  readonly initialFen: Fen;
  readonly moves: readonly UciMove[];
}

/** Una posición de tu repertorio en la que, en la partida, jugaste otra cosa. */
export interface RepertoireDeviation {
  readonly repertoireId: string;
  readonly repertoireName: string;
  readonly key: string;
  readonly ply: number;
  readonly played: UciMove;
  readonly playedSan: string;
  readonly expected: UciMove;
  readonly expectedSan: string;
}

/** Más allá de la jugada 20 ya casi nunca se sigue un repertorio. */
const DEFAULT_MAX_PLIES = 40;

type BookCheck = { readonly kind: 'followed' } | { readonly kind: 'deviated'; readonly deviation: RepertoireDeviation };

/**
 * Primera posición de la partida en la que te saliste de alguno de tus repertorios de ese color.
 * Solo cuenta si antes ya habías jugado alguna jugada del repertorio: cambiar de apertura desde tu
 * primera jugada (1.e4 cuando tu repertorio empieza con 1.d4) es una elección, no un olvido.
 */
export function findRepertoireDeviation(
  game: DeviationCandidate,
  books: readonly RepertoireBook[],
  positions: ChessPositionFactory,
  maxPlies = DEFAULT_MAX_PLIES,
): RepertoireDeviation | undefined {
  const ownBooks = books.filter((book) => book.repertoire.color === game.userColor);
  let followed = false;
  for (const check of bookChecks(game, ownBooks, positions, maxPlies)) {
    if (check.kind === 'deviated') return followed ? check.deviation : undefined;
    followed = true;
  }
  return undefined;
}

/** Iterator: cómo se compara con el repertorio cada jugada tuya en una posición que está en él. */
function* bookChecks(
  game: DeviationCandidate,
  books: readonly RepertoireBook[],
  positions: ChessPositionFactory,
  maxPlies: number,
): Generator<BookCheck> {
  if (books.length === 0) return;
  let position = positions.fromFen(game.initialFen);
  for (const [ply, move] of game.moves.slice(0, maxPlies).entries()) {
    const check = position.sideToMove === game.userColor ? checkMove(position, ply, move, books) : undefined;
    if (check !== undefined) yield check;
    position = position.play(move);
  }
}

/** undefined si la posición no está en ningún repertorio. */
function checkMove(position: ChessPosition, ply: number, played: UciMove, books: readonly RepertoireBook[]): BookCheck | undefined {
  const key = positionKey(position.fen);
  const book = books.find((candidate) => candidate.cards.has(key));
  const expected = book?.cards.get(key);
  if (book === undefined || expected === undefined) return undefined;
  if (expected === played) return { kind: 'followed' };
  const deviation = {
    repertoireId: book.repertoire.id,
    repertoireName: book.repertoire.name,
    key,
    ply,
    played,
    playedSan: position.describe(played).san,
    expected,
    expectedSan: position.describe(expected).san,
  };
  return { kind: 'deviated', deviation };
}
