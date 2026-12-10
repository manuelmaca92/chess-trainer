import type { GameRecord } from '../../domain/chess/GameRecord';
import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { MistakeCandidate } from '../../domain/puzzle/PuzzleDraft';

/**
 * Observer: la capa de presentación (consola, barra de progreso en la PWA...) se entera del avance
 * sin que el caso de uso sepa cómo se muestra. Todos los métodos son opcionales.
 */
export interface GenerationObserver {
  gameScanned?(game: GameRecord, gameNumber: number, candidates: number): void;
  gameFailed?(game: GameRecord, error: Error): void;
  candidateRejected?(candidate: MistakeCandidate, reason: string): void;
  puzzleCreated?(puzzle: Puzzle): void;
}

export interface GenerationSummary {
  readonly gamesProcessed: number;
  readonly gamesFailed: number;
  readonly candidatesFound: number;
  readonly puzzlesCreated: number;
  /** Motivo de descarte → cantidad. */
  readonly rejections: Readonly<Record<string, number>>;
  readonly cancelled: boolean;
}
