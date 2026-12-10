import type { ChessPosition } from '../../domain/chess/ChessPosition';
import type { GameRecord } from '../../domain/chess/GameRecord';
import type { MistakeCandidate, PuzzleSolution } from '../../domain/puzzle/PuzzleDraft';
import type { Result } from '../../domain/shared/Result';
import { OperationCancelledError, throwIfCancelled, type CancellationToken } from '../ports/CancellationToken';
import type { GenerationSummary } from '../ports/GenerationObserver';
import { GenerationRun, type GenerationRequest } from './GenerationRun';
import { PuzzleCrafter, type PuzzleCraftingServices } from './PuzzleCrafter';

/** Abstracción de la pasada rápida (la implementa ScanGameForMistakes). */
export interface MistakeScanner {
  execute(game: GameRecord, cancellation: CancellationToken): Promise<MistakeCandidate[]>;
}

/** Abstracción de la verificación profunda (la implementa BuildPuzzleSolution). */
export interface SolutionBuilder {
  execute(start: ChessPosition): Promise<Result<PuzzleSolution, string>>;
}

export interface PuzzleGenerationServices extends PuzzleCraftingServices {
  readonly scanner: MistakeScanner;
}

/**
 * Caso de uso principal (fachada del proceso): partidas → candidatos → solución verificada
 * → reglas de calidad → puzzle. No sabe de dónde vienen las partidas ni adónde van los puzzles.
 */
export class GeneratePuzzles {
  private readonly crafter: PuzzleCrafter;

  constructor(private readonly services: PuzzleGenerationServices) {
    this.crafter = new PuzzleCrafter(services);
  }

  async execute(request: GenerationRequest): Promise<GenerationSummary> {
    const run = new GenerationRun(request);
    try {
      for await (const game of request.source.games()) {
        if (run.shouldStop()) {
          break;
        }
        await this.processGame(game, run);
      }
    } catch (error) {
      if (!(error instanceof OperationCancelledError)) {
        throw error;
      }
    }
    return run.summary();
  }

  private async processGame(game: GameRecord, run: GenerationRun): Promise<void> {
    try {
      const candidates = await this.services.scanner.execute(game, run.cancellation);
      run.gameScanned(game, candidates.length);
      await this.processCandidates(candidates, run);
    } catch (error) {
      if (error instanceof OperationCancelledError || run.cancellation.isCancellationRequested) {
        throw new OperationCancelledError();
      }
      run.gameFailed(game, error instanceof Error ? error : new Error(String(error)));
    }
  }

  private async processCandidates(candidates: readonly MistakeCandidate[], run: GenerationRun): Promise<void> {
    let createdInGame = 0;
    for (const candidate of candidates) {
      if (createdInGame >= run.limits.maxPuzzlesPerGame || run.reachedPuzzleLimit()) {
        return;
      }
      throwIfCancelled(run.cancellation);
      if (await this.tryCreatePuzzle(candidate, run)) {
        createdInGame++;
      }
    }
  }

  private async tryCreatePuzzle(candidate: MistakeCandidate, run: GenerationRun): Promise<boolean> {
    const crafted = await this.crafter.craft(candidate);
    if (!crafted.ok) {
      run.reject(candidate, crafted.error);
      return false;
    }
    const puzzle = crafted.value;
    if (run.isDuplicate(puzzle)) {
      run.reject(candidate, 'duplicate');
      return false;
    }
    await run.publish(puzzle);
    return true;
  }
}
