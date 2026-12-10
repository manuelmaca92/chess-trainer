import type { UciTransport, Unsubscribe } from './UciTransport';

export class UciEngineError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'UciEngineError';
  }
}

export interface UciRequest {
  readonly commands: readonly string[];
  /** Reconoce la línea que cierra la respuesta (por ejemplo "readyok" o "bestmove ..."). */
  readonly isLastLine: (line: string) => boolean;
  readonly timeoutMs?: number;
}

/** Envía comandos y espera la respuesta; falla si el motor se cierra o no contesta a tiempo. */
export class UciChannel {
  constructor(private readonly transport: UciTransport) {}

  send(command: string): void {
    this.transport.send(command);
  }

  request({ commands, isLastLine, timeoutMs }: UciRequest): Promise<void> {
    return new Promise((resolve, reject) => {
      const pending = new PendingResponse(resolve, reject);
      pending.track(this.transport.onClose((cause) => {
        pending.fail(new UciEngineError('El motor se cerró inesperadamente', { cause }));
      }));
      pending.track(this.transport.onLine((line) => {
        if (isLastLine(line)) pending.succeed();
      }));
      if (pending.isSettled) return;
      if (timeoutMs !== undefined) pending.expireAfter(timeoutMs);
      commands.forEach((command) => {
        this.transport.send(command);
      });
    });
  }
}

/** Una respuesta en espera: se resuelve una sola vez y entonces libera sus suscripciones y su temporizador. */
class PendingResponse {
  private readonly subscriptions: Unsubscribe[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private settled = false;

  constructor(
    private readonly resolve: () => void,
    private readonly reject: (error: Error) => void,
  ) {}

  get isSettled(): boolean {
    return this.settled;
  }

  /** Si ya se resolvió (el transporte estaba cerrado), la suscripción se libera en el acto. */
  track(unsubscribe: Unsubscribe): void {
    if (this.settled) unsubscribe();
    else this.subscriptions.push(unsubscribe);
  }

  expireAfter(timeoutMs: number): void {
    this.timer = setTimeout(() => {
      this.fail(new UciEngineError(`El motor no respondió en ${timeoutMs} ms`));
    }, timeoutMs);
  }

  succeed(): void {
    if (this.settle()) this.resolve();
  }

  fail(error: Error): void {
    if (this.settle()) this.reject(error);
  }

  private settle(): boolean {
    if (this.settled) return false;
    this.settled = true;
    this.subscriptions.forEach((unsubscribe) => {
      unsubscribe();
    });
    clearTimeout(this.timer);
    return true;
  }
}
