import { TransportEvents } from '../uci/TransportEvents';
import type { CloseListener, LineListener, UciTransport, Unsubscribe } from '../uci/UciTransport';

/** Transporte UCI sobre un Web Worker: así corre Stockfish WASM en el navegador del celular. */
export class WebWorkerUciTransport implements UciTransport {
  private readonly events = new TransportEvents();

  constructor(private readonly worker: Worker) {
    worker.addEventListener('message', (event: MessageEvent<unknown>) => {
      // stockfish.js también envía objetos (progreso de descarga); solo interesan los textos UCI.
      if (typeof event.data === 'string') {
        this.events.emitText(event.data);
      }
    });
    worker.addEventListener('error', (event: ErrorEvent) => {
      this.events.emitClose(new Error(event.message || 'Error en el Web Worker del motor'));
    });
  }

  static fromScript(scriptUrl: string | URL): WebWorkerUciTransport {
    return new WebWorkerUciTransport(new Worker(scriptUrl));
  }

  send(command: string): void {
    if (!this.events.closed) {
      this.worker.postMessage(command);
    }
  }

  onLine(listener: LineListener): Unsubscribe {
    return this.events.onLine(listener);
  }

  onClose(listener: CloseListener): Unsubscribe {
    return this.events.onClose(listener);
  }

  close(): Promise<void> {
    this.worker.terminate();
    this.events.emitClose();
    return Promise.resolve();
  }
}
