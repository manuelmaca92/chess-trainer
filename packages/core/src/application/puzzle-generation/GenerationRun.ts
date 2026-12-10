import type { GameRecord } from '../../domain/chess/GameRecord';
import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { MistakeCandidate } from '../../domain/puzzle/PuzzleDraft';
import { NEVER_CANCELLED, type CancellationToken } from '../ports/CancellationToken';
import type { GameSource } from '../ports/GameSource';
import type { GenerationObserver, GenerationSummary } from '../ports/GenerationObserver';
import type { PuzzleSink } from '../ports/PuzzleSink';

export interface GenerationLimits {
  readonly maxGames?: number;
  readonly maxPuzzles?: number;
  /** Evita que una sola partida caótica llene el banco de puzzles parecidos. */
  readonly maxPuzzlesPerGame: number;
}

export interface GenerationRequest {
  readonly source: GameSource;
  readonly sink: PuzzleSink;
  readonly limits: GenerationLimits;
  readonly observer?: GenerationObserver;
  readonly cancellation?: CancellationToken;
}

/** Estado de una ejecución: contadores, límites, duplicados y avisos al observer. */
export class GenerationRun {
  private gamesProcessed = 0;
  private gamesFailed = 0;
  private candidatesFound = 0;
  private puzzlesCreated = 0;
  private readonly rejections = new Map<string, number>();
  private readonly publishedIds = new Set<string>();

  constructor(private readonly request: GenerationRequest) {}

  get limits(): GenerationLimits {
    return this.request.limits;
  }

  get cancellation(): CancellationToken {
    return this.request.cancellation ?? NEVER_CANCELLED;
  }

  shouldStop(): boolean {
    const { maxGames } = this.request.limits;
    return this.cancellation.isCancellationRequested || this.reachedPuzzleLimit() || this.gamesProcessed >= (maxGames ?? Infinity);
  }

  reachedPuzzleLimit(): boolean {
    return this.puzzlesCreated >= (this.request.limits.maxPuzzles ?? Infinity);
  }

  gameScanned(game: GameRecord, candidates: number): void {
    this.gamesProcessed++;
    this.candidatesFound += candidates;
    this.request.observer?.gameScanned?.(game, this.gamesProcessed, candidates);
  }

  gameFailed(game: GameRecord, error: Error): void {
    this.gamesProcessed++;
    this.gamesFailed++;
    this.request.observer?.gameFailed?.(game, error);
  }

  reject(candidate: MistakeCandidate, reason: string): void {
    this.rejections.set(reason, (this.rejections.get(reason) ?? 0) + 1);
    this.request.observer?.candidateRejected?.(candidate, reason);
  }

  isDuplicate(puzzle: Puzzle): boolean {
    return this.publishedIds.has(puzzle.id);
  }

  async publish(puzzle: Puzzle): Promise<void> {
    await this.request.sink.save(puzzle);
    this.publishedIds.add(puzzle.id);
    this.puzzlesCreated++;
    this.request.observer?.puzzleCreated?.(puzzle);
  }

  summary(): GenerationSummary {
    return {
      gamesProcessed: this.gamesProcessed,
      gamesFailed: this.gamesFailed,
      candidatesFound: this.candidatesFound,
      puzzlesCreated: this.puzzlesCreated,
      rejections: Object.fromEntries(this.rejections),
      cancelled: this.cancellation.isCancellationRequested,
    };
  }
}
