import type { AnalysisLimit, AnalysisRequest, ChessEngine, EngineAnalysis, SearchWatcher } from '@chess-trainer/core';
import { SearchFollower } from './SearchFollower';
import { SerialTaskQueue } from './SerialTaskQueue';
import { UciChannel } from './UciChannel';
import { UciSearchCollector } from './UciSearchCollector';
import type { UciTransport } from './UciTransport';

export interface UciEngineOptions {
  readonly threads?: number;
  readonly hashMb?: number;
  /** Cargar un motor WASM grande en un celular puede tardar varios segundos. */
  readonly startupTimeoutMs?: number;
}

const DEFAULT_STARTUP_TIMEOUT_MS = 60_000;
const DEFAULT_ENGINE_NAME = 'Motor UCI';

const isReadyOk = (line: string): boolean => line === 'readyok';

/** Adaptador del puerto ChessEngine para cualquier motor que hable el protocolo UCI. */
export class UciEngine implements ChessEngine {
  private readonly queue = new SerialTaskQueue();
  private currentMultiPv = 1;

  private constructor(
    private readonly transport: UciTransport,
    private readonly channel: UciChannel,
    readonly name: string,
  ) {}

  /** Hace el saludo UCI, aplica las opciones y deja el motor listo para analizar. */
  static async connect(transport: UciTransport, options: UciEngineOptions = {}): Promise<UciEngine> {
    const channel = new UciChannel(transport);
    const timeoutMs = options.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS;
    let name = DEFAULT_ENGINE_NAME;
    const stopReadingName = transport.onLine((line) => {
      if (line.startsWith('id name ')) name = line.slice('id name '.length);
    });
    await channel.request({ commands: ['uci'], isLastLine: (line) => line === 'uciok', timeoutMs });
    stopReadingName();
    await channel.request({ commands: [...optionCommands(options), 'isready'], isLastLine: isReadyOk, timeoutMs });
    return new UciEngine(transport, channel, name);
  }

  analyse(request: AnalysisRequest, watcher?: SearchWatcher): Promise<EngineAnalysis> {
    return this.queue.run(() => this.search(request, watcher));
  }

  dispose(): Promise<void> {
    return this.queue.run(async () => {
      this.channel.send('quit');
      await this.transport.close();
    });
  }

  private async search(request: AnalysisRequest, watcher?: SearchWatcher): Promise<EngineAnalysis> {
    const collector = new UciSearchCollector();
    // Si dejó de interesar mientras esperaba su turno, ni siquiera empieza.
    if (watcher?.stopRequested === true) return collector.toAnalysis();
    await this.applyMultiPv(request.multiPv);
    const follower = new SearchFollower(collector, watcher, () => {
      this.channel.send('stop');
    });
    await this.channel.request({
      commands: [`position fen ${request.fen}`, toGoCommand(request.limit)],
      isLastLine: (line) => follower.accept(line),
    });
    return collector.toAnalysis();
  }

  private async applyMultiPv(multiPv: number): Promise<void> {
    if (multiPv === this.currentMultiPv) {
      return;
    }
    await this.channel.request({ commands: [`setoption name MultiPV value ${multiPv}`, 'isready'], isLastLine: isReadyOk });
    this.currentMultiPv = multiPv;
  }
}

function optionCommands(options: UciEngineOptions): string[] {
  const commands: string[] = [];
  if (options.threads !== undefined) commands.push(`setoption name Threads value ${options.threads}`);
  if (options.hashMb !== undefined) commands.push(`setoption name Hash value ${options.hashMb}`);
  return commands;
}

export function toGoCommand(limit: AnalysisLimit): string {
  switch (limit.kind) {
    case 'nodes':
      return `go nodes ${limit.nodes}`;
    case 'depth':
      return `go depth ${limit.depth}`;
    case 'time':
      return `go movetime ${limit.milliseconds}`;
    case 'capped':
      return `go nodes ${limit.nodes} movetime ${limit.milliseconds}`;
  }
}
