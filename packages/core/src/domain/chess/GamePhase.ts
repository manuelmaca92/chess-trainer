export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export const GAME_PHASES: readonly GamePhase[] = ['opening', 'middlegame', 'endgame'];

export interface GamePhaseLimits {
  /** Las jugadas antes de este ply (la jugada 10) son de apertura. */
  readonly openingPlies: number;
  /** Con este material sin peones o menos (de ambos bandos, en peones) la posición es un final. */
  readonly endgameMaxNonPawnMaterial: number;
}

export const DEFAULT_GAME_PHASE_LIMITS: GamePhaseLimits = { openingPlies: 20, endgameMaxNonPawnMaterial: 26 };

/** Fase de la partida según el número de jugada y el material sin peones que queda en el tablero. */
export function gamePhaseOf(ply: number, nonPawnMaterial: number, limits: GamePhaseLimits = DEFAULT_GAME_PHASE_LIMITS): GamePhase {
  if (ply < limits.openingPlies) return 'opening';
  return nonPawnMaterial <= limits.endgameMaxNonPawnMaterial ? 'endgame' : 'middlegame';
}
