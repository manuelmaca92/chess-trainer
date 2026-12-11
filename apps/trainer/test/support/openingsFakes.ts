import { ChessJsPositionFactory, PgnRepertoireParser } from '@chess-trainer/adapters';
import {
  STANDARD_START_FEN,
  createOpeningsTrainer,
  positionKey,
  type AnalyzedPosition,
  type CardProgress,
  type Fen,
  type LibraryEntry,
  type LiveScore,
  type LiveScoreListener,
  type NamedOpening,
  type OpeningAnalysisSource,
  type OpeningCatalogSource,
  type OpeningsTrainer,
  type Repertoire,
  type RepertoireLibrary,
  type RepertoireRepository,
  type ReviewRepository,
  type UciMove,
} from '@chess-trainer/core';
import type { BoardState, BoardView } from '../../src/board/BoardView';
import type { LiveEvaluator } from '../../src/openings/OpeningsPorts';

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

export class StaticAnalysis implements OpeningAnalysisSource {
  constructor(private readonly positions: readonly AnalyzedPosition[]) {}

  load(): Promise<readonly AnalyzedPosition[]> {
    return Promise.resolve(this.positions);
  }
}

const uciMoves = (text: string): UciMove[] => text.split(' ').filter((move) => move !== '') as UciMove[];

/** La posición tras `moves`, en UCI desde el inicio. */
export function fenAfter(moves: string): Fen {
  let position = new ChessJsPositionFactory().fromFen(STANDARD_START_FEN);
  for (const move of uciMoves(moves)) position = position.play(move);
  return position.fen;
}

/** Lo que "dijo Stockfish" de la posición tras `moves` (UCI desde el inicio): su evaluación desde quien mueve y su mejor línea. */
export function analyzedAfter(moves: string, cp: number, best: string, book = ''): AnalyzedPosition {
  return { key: positionKey(fenAfter(moves)), score: { cp }, line: uciMoves(best), bookMoves: uciMoves(book) };
}

/** 1.e4 e5 2.Nf3 f6?? (la defensa Damiano), un error grave que se castiga con 3.Nxe5! fxe5 4.Qh5+ Ke7 5.Qxe5+. */
export const DAMIANO_ANALYSIS = new StaticAnalysis([
  analyzedAfter('', 30, 'e2e4'),
  analyzedAfter('e2e4', -30, 'e7e5'),
  analyzedAfter('e2e4 e7e5', 30, 'g1f3'),
  analyzedAfter('e2e4 e7e5 g1f3', -30, 'b8c6', 'b8c6 f7f6'),
  analyzedAfter('e2e4 e7e5 g1f3 f7f6', 250, 'f3e5 f6e5 d1h5 e8e7 h5e5'),
]);

export interface TrainerSources {
  readonly library?: RepertoireLibrary;
  readonly catalog?: OpeningCatalogSource;
  readonly analysis?: OpeningAnalysisSource;
}

/** El entrenador real (núcleo, chess.js y lector de PGN) con almacenamiento en memoria. */
export function openingsTrainer(clock: FakeClock, sources: TrainerSources = {}): OpeningsTrainer {
  const store = new MemoryStore();
  return createOpeningsTrainer({
    repertoires: store,
    reviews: store,
    parser: new PgnRepertoireParser(),
    library: sources.library ?? new StaticLibrary(),
    catalog: sources.catalog ?? new StaticCatalog(),
    analysis: sources.analysis,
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

/** El motor del celular, a mano: la prueba decide qué "ve" y cuándo, como si pensara. */
export class FakeLiveEvaluator implements LiveEvaluator {
  readonly asked: Fen[] = [];
  private listener: LiveScoreListener | undefined;

  get thinking(): boolean {
    return this.listener !== undefined;
  }

  evaluate(fen: Fen, listener: LiveScoreListener): void {
    this.asked.push(fen);
    this.listener = listener;
  }

  stop(): void {
    this.listener = undefined;
  }

  /** El motor dice algo de la última posición pedida (si aún le interesa a alguien). */
  says(score: LiveScore | undefined): void {
    this.listener?.(score);
  }
}
