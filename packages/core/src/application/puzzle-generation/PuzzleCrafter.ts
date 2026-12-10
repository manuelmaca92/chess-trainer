import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { MistakeCandidate } from '../../domain/puzzle/PuzzleDraft';
import type { PuzzleFactory } from '../../domain/puzzle/PuzzleFactory';
import { firstUnsatisfied, type PuzzleSpecification } from '../../domain/puzzle/PuzzleSpecification';
import { failure, success, type Result } from '../../domain/shared/Result';
import type { SolutionBuilder } from './GeneratePuzzles';

export interface PuzzleCraftingServices {
  readonly solver: SolutionBuilder;
  readonly specifications: readonly PuzzleSpecification[];
  readonly factory: PuzzleFactory;
}

/**
 * Convierte un error candidato en puzzle: verifica la solución con el motor, aplica las reglas de
 * calidad y crea el puzzle. Lo usan el generador del CLI y el análisis de tus partidas.
 */
export class PuzzleCrafter {
  constructor(private readonly services: PuzzleCraftingServices) {}

  /** El puzzle, o el motivo por el que se descartó. */
  async craft(candidate: MistakeCandidate): Promise<Result<Puzzle, string>> {
    const solution = await this.services.solver.execute(candidate.positionAfter);
    if (!solution.ok) return failure(solution.error);
    const draft = { candidate, solution: solution.value };
    const unmet = firstUnsatisfied(this.services.specifications, draft);
    return unmet ? failure(unmet.name) : success(this.services.factory.create(draft));
  }
}
