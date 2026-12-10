import type { Color, Puzzle, RatingChange, TrainingSummary } from '@chess-trainer/core';
import type { HistoryStep, MoveNavigation } from '../board/PositionHistory';

export interface StartingLevel {
  readonly label: string;
  readonly description: string;
  readonly rating: number;
}

export type TrainerStatus =
  | { readonly kind: 'loading' }
  | { readonly kind: 'your-turn'; readonly color: Color }
  | { readonly kind: 'correct' }
  /**
   * No era esa jugada: el tablero vuelve a la posición y se sigue buscando, sin pulsar nada.
   * `change` llega con el primer error, que es el que cuenta para el rating.
   */
  | { readonly kind: 'wrong'; readonly change: RatingChange | undefined }
  /** Resuelto. Sin `change` si antes hubo un error: ese ya contó como fallo. */
  | { readonly kind: 'solved'; readonly change: RatingChange | undefined; readonly puzzle: Puzzle }
  /** Se pidió la solución. Sin `change` si ya se había fallado antes. */
  | { readonly kind: 'solution'; readonly change: RatingChange | undefined; readonly puzzle: Puzzle }
  | { readonly kind: 'exhausted' }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View: muestra lo que le indica el presenter y le avisa de lo que hace el usuario. */
export interface TrainerView {
  onLevelChosen(handler: (rating: number) => void): void;
  onNext(handler: () => void): void;
  onShowSolution(handler: () => void): void;
  /** Las flechas de la barra de jugadas (y las del teclado). */
  onNavigate(handler: (step: HistoryStep) => void): void;
  showOnboarding(levels: readonly StartingLevel[]): void;
  showSummary(summary: TrainingSummary): void;
  showStatus(status: TrainerStatus): void;
  /** La barra de jugadas; `undefined` la oculta (no hay puzzle en pantalla). */
  showNavigation(navigation: MoveNavigation | undefined): void;
}
