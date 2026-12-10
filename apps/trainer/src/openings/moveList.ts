import type { LinePly } from '@chess-trainer/core';

/** "1. d4 d5 2. Bf4": la notación habitual, con el número de jugada sacado del FEN de cada posición. */
export function moveListOf(plies: readonly LinePly[]): string {
  return plies.map((ply, index) => numbered(ply, index === 0)).join(' ');
}

function numbered(ply: LinePly, first: boolean): string {
  const [, side, , , , fullMove = '1'] = ply.before.fen.split(' ');
  const san = ply.before.describe(ply.move).san;
  if (side === 'w') return `${fullMove}. ${san}`;
  return first ? `${fullMove}… ${san}` : san;
}
