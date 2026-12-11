import { describe, expect, it } from 'vitest';
import {
  AnalysisLimit,
  AnalyzeOpeningCatalog,
  CatalogAnalysis,
  EmptyRepertoireError,
  NEVER_CANCELLED,
  OperationCancelledError,
  STANDARD_START_FEN,
  createOpeningsTrainer,
  positionKey,
  type AnalyzedPosition,
  type CatalogAnalysisObserver,
  type OpeningAnalysisSource,
} from '../../src/index';
import { FixedLibrary, InMemoryOpeningsRepository, LinesParser } from '../support/InMemoryOpenings';
import { MoveSetBoard, line } from '../support/MoveSetBoard';
import { ScriptedEngine, cp, line as engineLine } from '../support/ScriptedEngine';

const board = new MoveSetBoard();

function fenAfter(start: string, moves: string): string {
  let position = board.fromFen(start);
  for (const move of moves === '' ? [] : line(moves)) position = position.play(move);
  return position.fen;
}

function analyzed(moves: string, score: number, best: string, book = ''): AnalyzedPosition {
  return {
    key: positionKey(fenAfter(MoveSetBoard.START, moves)),
    score: { cp: score },
    line: best === '' ? [] : line(best),
    bookMoves: book === '' ? [] : line(book),
  };
}

const POSITIONS: readonly AnalyzedPosition[] = [
  analyzed('', 30, 'e2e4'),
  analyzed('e2e4', -30, 'e7e5', 'e7e5'),
  analyzed('e2e4 e7e5', 30, 'g1f3'),
  analyzed('e2e4 e7e5 g1f3', -30, 'b8c6', 'b8c6 f7f6'),
  analyzed('e2e4 e7e5 g1f3 f7f6', 250, 'f3e5 f6e5 d1h5 e8e7 h5e5'),
];

class FixedAnalysis implements OpeningAnalysisSource {
  loads = 0;

  constructor(private failures = 0) {}

  load(): Promise<readonly AnalyzedPosition[]> {
    this.loads++;
    if (this.failures > 0) {
      this.failures--;
      return Promise.reject(new Error('sin conexión'));
    }
    return Promise.resolve(POSITIONS);
  }
}

class RecordingObserver implements CatalogAnalysisObserver {
  readonly seen: string[] = [];

  analyzed(position: AnalyzedPosition, progress: { done: number; total: number }): Promise<void> {
    this.seen.push(`${progress.done}/${progress.total} ${position.key}`);
    return Promise.resolve();
  }
}

function trainerWith(analysis: OpeningAnalysisSource) {
  const storage = new InMemoryOpeningsRepository();
  return createOpeningsTrainer({
    repertoires: storage,
    reviews: storage,
    parser: new LinesParser(),
    library: new FixedLibrary([]),
    catalog: { list: () => Promise.resolve([]) },
    analysis,
    positions: board,
    clock: { now: () => new Date('2026-12-10T12:00:00.000Z') },
  });
}

describe('AnalyzeOpeningCatalog', () => {
  const lines = [line('e2e4 e7e5')];
  const startFen = board.fromFen(STANDARD_START_FEN).fen;
  const afterE4 = fenAfter(STANDARD_START_FEN, 'e2e4');
  const afterE5 = fenAfter(STANDARD_START_FEN, 'e2e4 e7e5');

  it('analiza cada posición del catálogo, guarda la mejor línea recortada y salta lo ya analizado', async () => {
    const engine = new ScriptedEngine().respond(afterE4, [engineLine('e7e5 g1f3 b8c6', cp(-25))]);
    const observer = new RecordingObserver();
    const known = new Map([[positionKey(startFen), { key: positionKey(startFen), score: { cp: 20 }, line: line('e2e4'), bookMoves: [] }]]);
    const settings = { limit: AnalysisLimit.nodes(1000), linePlies: 2 };

    const result = await new AnalyzeOpeningCatalog(engine, board, settings).execute({ lines, known, observer, cancellation: NEVER_CANCELLED });

    expect(engine.requests.map((request) => request.fen)).toEqual([afterE4, afterE5]);
    expect(result).toEqual([
      { key: positionKey(startFen), score: { cp: 20 }, line: ['e2e4'], bookMoves: ['e2e4'] },
      { key: positionKey(afterE4), score: { cp: -25 }, line: ['e7e5', 'g1f3'], bookMoves: ['e7e5'] },
      // Sin jugadas del motor y sin mate (el doble de prueba no los conoce): tablas.
      { key: positionKey(afterE5), score: { cp: 0 }, line: [], bookMoves: [] },
    ]);
    expect(observer.seen).toEqual([`2/3 ${positionKey(afterE4)}`, `3/3 ${positionKey(afterE5)}`]);
  });

  it('se detiene en orden si se pide cancelar', async () => {
    const run = new AnalyzeOpeningCatalog(new ScriptedEngine(), board).execute({
      lines,
      known: new Map(),
      observer: new RecordingObserver(),
      cancellation: { isCancellationRequested: true },
    });

    await expect(run).rejects.toThrow(OperationCancelledError);
  });
});

describe('CatalogAnalysis', () => {
  it('si no se puede cargar, sigue sin análisis y lo vuelve a intentar la próxima vez', async () => {
    const source = new FixedAnalysis(1);
    const analysis = new CatalogAnalysis(source);

    expect((await analysis.get()).size).toBe(0);
    expect((await analysis.get()).size).toBe(POSITIONS.length);
    await analysis.get();
    expect(source.loads).toBe(2);
  });

  it('sin fuente no hay análisis', async () => {
    expect((await new CatalogAnalysis().get()).size).toBe(0);
  });
});

describe('Aperturas con el análisis de Stockfish', () => {
  it('completa el repertorio y acompaña cada línea con su evaluación y sus jugadas dudosas', async () => {
    const trainer = trainerWith(new FixedAnalysis());
    const { summary } = await trainer.importPgn('# Damiano\ne2e4 e7e5 g1f3 f7f6', { color: 'white' });

    const assignment = await trainer.nextLine(summary.id);

    expect(summary.moves).toBe(5);
    if (assignment.kind !== 'drill') throw new Error('Se esperaba una línea');
    expect(assignment.drill.line.plies.map((ply) => ply.move).join(' ')).toBe('e2e4 e7e5 g1f3 f7f6 f3e5 f6e5 d1h5 e8e7 h5e5');
    expect(assignment.insight.judgements[3]).toBe('blunder');
    expect(assignment.insight.whiteScores.at(-1)).toEqual({ cp: 250 });
    const { lines } = await trainer.lines(summary.id);
    expect(lines[0]?.insight.judgements[3]).toBe('blunder');
  });

  it('un PGN sin jugadas de tu color sigue siendo un error aunque el motor pudiera responder', async () => {
    const trainer = trainerWith(new FixedAnalysis());

    await expect(trainer.importPgn('e2e4', { color: 'black' })).rejects.toThrow(EmptyRepertoireError);
  });
});
