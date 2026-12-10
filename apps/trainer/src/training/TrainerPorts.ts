import type { Color, Puzzle, RatingChange, TrainingSummary } from '@chess-trainer/core';

export interface StartingLevel {
  readonly label: string;
  readonly description: string;
  readonly rating: number;
}

export type TrainerStatus =
  | { readonly kind: 'loading' }
  | { readonly kind: 'your-turn'; readonly color: Color; readonly retry: boolean }
  | { readonly kind: 'correct' }
  | { readonly kind: 'finished'; readonly solved: boolean; readonly change: RatingChange; readonly puzzle: Puzzle }
  /** Terminó un reintento: no se guarda ni cambia el rating. */
  | { readonly kind: 'retry-finished'; readonly solved: boolean; readonly puzzle: Puzzle }
  | { readonly kind: 'solution'; readonly puzzle: Puzzle }
  | { readonly kind: 'exhausted' }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View: muestra lo que le indica el presenter y le avisa de lo que hace el usuario. */
export interface TrainerView {
  onLevelChosen(handler: (rating: number) => void): void;
  onNext(handler: () => void): void;
  onShowSolution(handler: () => void): void;
  onRetry(handler: () => void): void;
  showOnboarding(levels: readonly StartingLevel[]): void;
  showSummary(summary: TrainingSummary): void;
  showStatus(status: TrainerStatus): void;
}
