import { ChessJsPositionFactory, PgnRepertoireParser } from '@chess-trainer/adapters';
import {
  createOpeningsTrainer,
  type CardProgress,
  type LibraryEntry,
  type NamedOpening,
  type OpeningCatalogSource,
  type OpeningsTrainer,
  type Repertoire,
  type RepertoireLibrary,
  type RepertoireRepository,
  type ReviewRepository,
  type UciMove,
} from '@chess-trainer/core';
import type { BoardState, BoardView } from '../../src/board/BoardView';

class MemoryStore implements RepertoireRepository, ReviewRepository {
  private readonly repertoires = new Map<string, Repertoire>();
  private readonly progress = new Map<string, CardProgress>();

  list(): Promise<readonly Repertoire[]> {
    return Promise.resolve([...this.repertoires.values()]);
  }

  get(id: string): Promise<Repertoire | undefined> {
    return Promise.resolve(this.repertoires.get(id));
  }

  save(repertoire: Repertoire): Promise<void> {
    this.repertoires.set(repertoire.id, repertoire);
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.repertoires.delete(id);
    return Promise.resolve();
  }

  progressOf(repertoireId: string): Promise<readonly CardProgress[]> {
    return Promise.resolve([...this.progress.values()].filter((entry) => entry.repertoireId === repertoireId));
  }

  saveProgress(entries: readonly CardProgress[]): Promise<void> {
    for (const entry of entries) this.progress.set(`${entry.repertoireId}|${entry.key}`, entry);
    return Promise.resolve();
  }
}

export class FakeClock {
  current = new Date('2026-12-10T12:00:00.000Z');

  now(): Date {
    return this.current;
  }

  advanceHours(hours: number): void {
    this.current = new Date(this.current.getTime() + hours * 3_600_000);
  }
}

export class StaticLibrary implements RepertoireLibrary {
  constructor(private readonly entries: readonly (LibraryEntry & { readonly pgn: string })[] = []) {}

  list(): Promise<readonly LibraryEntry[]> {
    return Promise.resolve(this.entries.map(({ id, name, color, description }) => ({ id, name, color, description })));
  }

  pgnOf(entryId: string): Promise<string> {
    const entry = this.entries.find((candidate) => candidate.id === entryId);
    return entry === undefined ? Promise.reject(new Error(`No existe ${entryId}`)) : Promise.resolve(entry.pgn);
  }
}

export class StaticCatalog implements OpeningCatalogSource {
  constructor(private readonly openings: readonly NamedOpening[] = []) {}

  list(): Promise<readonly NamedOpening[]> {
    return Promise.resolve(this.openings);
  }
}

/** El entrenador real (núcleo, chess.js y lector de PGN) con almacenamiento en memoria. */
export function openingsTrainer(
  clock: FakeClock,
  library: RepertoireLibrary = new StaticLibrary(),
  catalog: OpeningCatalogSource = new StaticCatalog(),
): OpeningsTrainer {
  const store = new MemoryStore();
  return createOpeningsTrainer({
    repertoires: store,
    reviews: store,
    parser: new PgnRepertoireParser(),
    library,
    catalog,
    positions: new ChessJsPositionFactory(),
    clock,
  });
}

export class FakeBoard implements BoardView {
  readonly states: BoardState[] = [];
  private handler: (move: UciMove) => void = () => undefined;

  get current(): BoardState | undefined {
    return this.states.at(-1);
  }

  render(state: BoardState): void {
    this.states.push(state);
  }

  onMove(handler: (move: UciMove) => void): void {
    this.handler = handler;
  }

  play(move: string): void {
    this.handler(move as UciMove);
  }
}

/** Deja que terminen las promesas pendientes (las pausas de la prueba resuelven al instante). */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) await Promise.resolve();
}
