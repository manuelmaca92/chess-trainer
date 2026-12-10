import type { GameStatus, PlayerProfile } from '@chess-trainer/core';

export type GamesMessage =
  | { readonly kind: 'importing'; readonly username: string }
  | { readonly kind: 'imported'; readonly added: number; readonly total: number }
  | { readonly kind: 'starting-engine' }
  | { readonly kind: 'analyzing'; readonly current: number; readonly total: number; readonly puzzles: number }
  | { readonly kind: 'pausing' }
  | { readonly kind: 'analyzed'; readonly analyzed: number; readonly puzzles: number; readonly remaining: number }
  | { readonly kind: 'error'; readonly message: string };

/** Vista pasiva de "Mi juego": muestra lo que le dan y avisa de lo que hace el usuario. */
export interface GamesView {
  onImport(handler: (username: string) => void): void;
  onAnalyze(handler: () => void): void;
  onPause(handler: () => void): void;
  showStatus(status: GameStatus, analyzing: boolean): void;
  showMessage(message: GamesMessage): void;
  /** undefined: aún no hay partidas. */
  showProfile(profile: PlayerProfile | undefined): void;
}

/** Puerto: mantener la pantalla encendida mientras se analiza (si se apaga, el navegador frena el motor). */
export interface KeepAwake {
  acquire(): Promise<void>;
  release(): Promise<void>;
}
