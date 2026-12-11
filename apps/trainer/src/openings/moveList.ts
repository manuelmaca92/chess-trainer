import type { ChessPosition, LinePly, UciMove } from '@chess-trainer/core';

/** "1. d4 d5 2. Bf4": la notación habitual, con el número de jugada sacado del FEN de cada posición. */
export function moveListOf(plies: readonly LinePly[]): string {
  return plies.map((ply, index) => numbered(ply, index === 0)).join(' ');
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
