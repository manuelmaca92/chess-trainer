import type { Color, ImportResult, LibraryEntry, RepertoireSummary } from '@chess-trainer/core';

export interface ImportRequest {
  readonly pgn: string;
  readonly name: string;
  readonly color: Color;
}

export type LibraryMessage =
  | { readonly kind: 'working' }
  | { readonly kind: 'added'; readonly result: ImportResult }
  | { readonly kind: 'removed'; readonly name: string }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View de la lista de repertorios: muestra y avisa; no decide nada. */
export interface RepertoireListView {
  onTrain(handler: (repertoireId: string) => void): void;
  /** La vista pide confirmación antes de avisar: borrar no se puede deshacer. */
  onRemove(handler: (repertoireId: string) => void): void;
  onAddStarter(handler: (entryId: string) => void): void;
  onImport(handler: (request: ImportRequest) => void): void;
  open(): void;
  showRepertoires(repertoires: readonly RepertoireSummary[], starters: readonly LibraryEntry[]): void;
  showMessage(message: LibraryMessage): void;
}

export type DrillStatus =
  | { readonly kind: 'loading' }
  /** Jugada nueva: se muestra con una flecha y hay que jugarla. */
  | { readonly kind: 'learn'; readonly move: string }
  | { readonly kind: 'review' }
  | { readonly kind: 'correct' }
  | { readonly kind: 'wrong'; readonly move: string }
  /** Después de fallar: hay que jugar la correcta (marcada con flecha) para seguir. */
  | { readonly kind: 'retry'; readonly move: string }
  | { readonly kind: 'line-done'; readonly learned: number; readonly remembered: number; readonly forgotten: number }
  | { readonly kind: 'idle'; readonly nextDueAt?: string; readonly newLimitReached: boolean }
  | { readonly kind: 'error'; readonly message: string };

/** Passive View de la práctica de una línea. */
export interface LineDrillView {
  onBack(handler: () => void): void;
  onNextLine(handler: () => void): void;
  onLearnMore(handler: () => void): void;
  open(): void;
  showSummary(summary: RepertoireSummary): void;
  showMoves(moves: string): void;
  showStatus(status: DrillStatus): void;
}
