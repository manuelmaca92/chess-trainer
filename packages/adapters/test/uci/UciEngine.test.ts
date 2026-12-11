import { AnalysisLimit, type EngineAnalysis, type SearchWatcher } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { TransportEvents, UciEngine, UciEngineError, type UciTransport } from '../../src/index';

type Responder = (command: string) => readonly string[];

/** Transporte falso que simula un motor UCI respondiendo a cada comando. */
class FakeUciTransport implements UciTransport {
  readonly sent: string[] = [];
  private readonly events = new TransportEvents();

  constructor(private readonly respond: Responder) {}

  send(command: string): void {
    this.sent.push(command);
    const replies = this.respond(command);
    queueMicrotask(() => {
      replies.forEach((line) => {
        this.events.emitText(line);
      });
    });
  }

  onLine = this.events.onLine.bind(this.events);
  onClose = this.events.onClose.bind(this.events);

  crash(): void {
    this.events.emitClose(new Error('proceso terminado'));
  }

  close(): Promise<void> {
    this.events.emitClose();
    return Promise.resolve();
  }
}

const stockfishLike: Responder = (command) => {
  if (command === 'uci') return ['id name Stockfish de prueba', 'id author nadie', 'uciok'];
  if (command === 'isready') return ['readyok'];
  if (command.startsWith('go')) {
    return [
      'info depth 8 multipv 1 score cp 35 nodes 5000 nps 250000 time 20 pv e2e4 e7e5',
      'info depth 8 multipv 2 score cp 20 nodes 5000 nps 250000 time 20 pv d2d4',
      'bestmove e2e4',
    ];
  }
  return [];
};

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Quien mira la barra: apunta lo que ve el motor y, si se lo piden, deja de interesarle. */
class RecordingWatcher implements SearchWatcher {
  readonly seen: string[] = [];
  stopRequested = false;

  constructor(private readonly stopAfter = Infinity) {}

  progressed(analysis: EngineAnalysis): void {
    this.seen.push(`${analysis.lines[0]?.depth ?? 0}: ${analysis.lines[0]?.score.toString() ?? '?'}`);
    if (this.seen.length >= this.stopAfter) this.stopRequested = true;
  }
}

/** Un motor que piensa por profundidades y solo termina cuando se le pide parar. */
const thinkingUntilStopped: Responder = (command) => {
  if (command.startsWith('go')) {
    return [
      'info depth 1 score cp 10 nodes 20 pv e2e4',
      'info depth 2 score lowerbound cp 50 nodes 90 pv e2e4',
      'info depth 2 score cp 30 nodes 100 pv d2d4 d7d5',
      'info depth 3 currmove e2e4 currmovenumber 1',
    ];
  }
  if (command === 'stop') return ['bestmove d2d4'];
  return stockfishLike(command);
};

describe('UciEngine', () => {
  it('hace el saludo UCI, lee el nombre y aplica las opciones', async () => {
    const transport = new FakeUciTransport(stockfishLike);

    const engine = await UciEngine.connect(transport, { threads: 4, hashMb: 64 });

    expect(engine.name).toBe('Stockfish de prueba');
    expect(transport.sent).toEqual(['uci', 'setoption name Threads value 4', 'setoption name Hash value 64', 'isready']);
  });

  it('analiza una posición y devuelve las variantes del dominio', async () => {
    const engine = await UciEngine.connect(new FakeUciTransport(stockfishLike));

    const analysis = await engine.analyse({ fen: START, limit: AnalysisLimit.nodes(5000), multiPv: 2 });

    expect(analysis.lines.map((line) => line.moves[0])).toEqual(['e2e4', 'd2d4']);
    expect(analysis.lines[0]?.score.toString()).toBe('+0.35');
  });

  it('solo cambia MultiPV cuando hace falta y nunca solapa búsquedas', async () => {
    const transport = new FakeUciTransport(stockfishLike);
    const engine = await UciEngine.connect(transport);

    await Promise.all([
      engine.analyse({ fen: START, limit: AnalysisLimit.depth(8), multiPv: 2 }),
      engine.analyse({ fen: START, limit: AnalysisLimit.depth(8), multiPv: 2 }),
      engine.analyse({ fen: START, limit: AnalysisLimit.time(100), multiPv: 1 }),
    ]);

    expect(transport.sent.slice(2)).toEqual([
      'setoption name MultiPV value 2',
      'isready',
      `position fen ${START}`,
      'go depth 8',
      `position fen ${START}`,
      'go depth 8',
      'setoption name MultiPV value 1',
      'isready',
      `position fen ${START}`,
      'go movetime 100',
    ]);
  });

  it('un límite con tope de tiempo manda los nodos y el tiempo: el motor para con lo que llegue primero', async () => {
    const transport = new FakeUciTransport(stockfishLike);
    const engine = await UciEngine.connect(transport);

    await engine.analyse({ fen: START, limit: AnalysisLimit.capped(100_000, 1_000), multiPv: 1 });

    expect(transport.sent.at(-1)).toBe('go nodes 100000 movetime 1000');
  });

  it('avisa de cada profundidad completa y, si ya no interesa, le pide al motor que pare', async () => {
    const transport = new FakeUciTransport(thinkingUntilStopped);
    const engine = await UciEngine.connect(transport);
    const watcher = new RecordingWatcher(2);

    const analysis = await engine.analyse({ fen: START, limit: AnalysisLimit.capped(2_000_000, 1_000), multiPv: 1 }, watcher);

    expect(watcher.seen).toEqual(['1: +0.10', '2: +0.30']);
    expect(transport.sent.at(-1)).toBe('stop');
    expect(analysis.lines[0]?.moves).toEqual(['d2d4', 'd7d5']);
  });

  it('una búsqueda que dejó de interesar mientras esperaba su turno no llega a empezar', async () => {
    const transport = new FakeUciTransport(stockfishLike);
    const engine = await UciEngine.connect(transport);
    const watcher = new RecordingWatcher();
    watcher.stopRequested = true;

    const analysis = await engine.analyse({ fen: START, limit: AnalysisLimit.nodes(10), multiPv: 1 }, watcher);

    expect(analysis.lines).toEqual([]);
    expect(transport.sent.at(-1)).toBe('isready');
  });

  it('falla con un error claro si el motor se cierra en plena búsqueda', async () => {
    const transport = new FakeUciTransport((command) => (command.startsWith('go') ? [] : stockfishLike(command)));
    const engine = await UciEngine.connect(transport);

    const analysis = engine.analyse({ fen: START, limit: AnalysisLimit.nodes(10), multiPv: 1 });
    transport.crash();

    await expect(analysis).rejects.toBeInstanceOf(UciEngineError);
  });

  it('falla de inmediato si se pide un análisis a un motor que ya se cerró', async () => {
    const transport = new FakeUciTransport(stockfishLike);
    const engine = await UciEngine.connect(transport);
    transport.crash();

    await expect(engine.analyse({ fen: START, limit: AnalysisLimit.nodes(10), multiPv: 1 })).rejects.toBeInstanceOf(UciEngineError);
    expect(transport.sent.at(-1)).toBe('isready');
  });

  it('no espera para siempre a un motor que no responde al saludo', async () => {
    const silent = new FakeUciTransport(() => []);

    await expect(UciEngine.connect(silent, { startupTimeoutMs: 20 })).rejects.toThrow('no respondió');
  });
});
