import type { ChessPosition, LinePly, MoveJudgement, UciMove } from '@chess-trainer/core';

/** Las marcas habituales de los comentarios de ajedrez: ?! dudosa, ? error, ?? error grave. */
const MARKS: Readonly<Record<MoveJudgement, string>> = { good: '', inaccuracy: '?!', mistake: '?', blunder: '??' };

export function judgementMark(judgement: MoveJudgement | undefined): string {
  return judgement === undefined ? '' : MARKS[judgement];
}

/**
 * "1. d4 d5 2. Bf4": la notación habitual, con el número de jugada sacado del FEN de cada posición. Con
 * `judgements` (la calificación de cada jugada), las dudosas llevan su marca: "3… f5?!".
 */
export function moveListOf(plies: readonly LinePly[], judgements: readonly (MoveJudgement | undefined)[] = []): string {
  return plies.map((ply, index) => `${numbered(ply, index === 0)}${judgementMark(judgements[index])}`).join(' ');
}

/** Una jugada suelta con su número: "2. Bf4" o "7… Bb4". */
export function moveLabel(ply: LinePly): string {
  return numbered(ply, true);
}

function numbered(ply: LinePly, first: boolean): string {
  const [, side, , , , fullMove = '1'] = ply.before.fen.split(' ');
  const san = ply.before.describe(ply.move).san;
  if (side === 'w') return `${fullMove}. ${san}`;
  return first ? `${fullMove}… ${san}` : san;
}

/** Juega una línea desde `start` y devuelve su notación y la posición final. */
export function playLine(start: ChessPosition, moves: readonly UciMove[]): { readonly text: string; readonly position: ChessPosition } {
  const plies: LinePly[] = [];
  let position = start;
  for (const move of moves) {
    plies.push({ move, before: position, key: '', byUser: false });
    position = position.play(move);
  }
  return { text: moveListOf(plies), position };
}
