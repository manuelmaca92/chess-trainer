/** Temas con los mismos nombres que usa Lichess, para poder mezclar fuentes de puzzles. */
export const THEMES = [
  'mate',
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'mateIn4',
  'mateIn5',
  'advantage',
  'crushing',
  'oneMove',
  'short',
  'long',
  'veryLong',
  'promotion',
  'sacrifice',
  'quietMove',
  'opening',
  'middlegame',
  'endgame',
  // Motivos tácticos y tipos de final de Lichess: los trae su base de puzzles; el generador no los detecta.
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'doubleCheck',
  'hangingPiece',
  'trappedPiece',
  'attraction',
  'deflection',
  'interference',
  'clearance',
  'capturingDefender',
  'intermezzo',
  'xRayAttack',
  'zugzwang',
  'defensiveMove',
  'exposedKing',
  'kingsideAttack',
  'queensideAttack',
  'advancedPawn',
  'backRankMate',
  'smotheredMate',
  'underPromotion',
  'enPassant',
  'castling',
  'equality',
  'pawnEndgame',
  'rookEndgame',
  'bishopEndgame',
  'knightEndgame',
  'queenEndgame',
  'queenRookEndgame',
] as const;

export type Theme = (typeof THEMES)[number];

const MATE_IN_THEMES: readonly Theme[] = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'];

export function mateInTheme(solverMoves: number): Theme | undefined {
  return MATE_IN_THEMES[solverMoves - 1];
}
