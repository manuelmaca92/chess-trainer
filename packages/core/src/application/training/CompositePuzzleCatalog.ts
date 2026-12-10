import type { Puzzle } from '../../domain/puzzle/Puzzle';
import type { PuzzleCatalog } from '../ports/TrainingPorts';

/**
 * Composite: varios catálogos (los puzzles incluidos en la app y los de tus partidas) vistos como uno.
 * Si un puzzle aparece en dos, cuenta una vez.
 */
export class CompositePuzzleCatalog implements PuzzleCatalog {
  constructor(private readonly catalogs: readonly PuzzleCatalog[]) {}

  async load(): Promise<readonly Puzzle[]> {
    const lists = await Promise.all(this.catalogs.map((catalog) => catalog.load()));
    const byId = new Map(lists.flat().map((puzzle) => [puzzle.id, puzzle]));
    return [...byId.values()];
  }
}
