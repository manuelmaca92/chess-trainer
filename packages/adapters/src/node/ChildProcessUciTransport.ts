import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { TransportEvents } from '../uci/TransportEvents';
import type { CloseListener, LineListener, UciTransport, Unsubscribe } from '../uci/UciTransport';

const EXIT_GRACE_PERIOD_MS = 2_000;

/** Transporte UCI sobre un proceso hijo (Stockfish nativo, o Stockfish WASM ejecutado con Node). */
export class ChildProcessUciTransport implements UciTransport {
  private readonly events = new TransportEvents();

  private constructor(private readonly child: ChildProcessWithoutNullStreams) {
    createInterface({ input: child.stdout }).on('line', (line) => {
      this.events.emitText(line);
    });
    child.on('error', (error) => {
      this.events.emitClose(error);
    });
    child.stdin.on('error', (error) => {
      this.events.emitClose(error);
    });
    child.on('exit', () => {
      this.events.emitClose();
    });
  }

  static spawn(command: string, args: readonly string[] = []): ChildProcessUciTransport {
    return new ChildProcessUciTransport(spawn(command, args, { stdio: 'pipe', windowsHide: true }));
  }

  send(command: string): void {
    if (!this.events.closed) {
      this.child.stdin.write(`${command}\n`);
    }
  }

  onLine(listener: LineListener): Unsubscribe {
    return this.events.onLine(listener);
  }

  onClose(listener: CloseListener): Unsubscribe {
    return this.events.onClose(listener);
  }

  async close(): Promise<void> {
    if (this.events.closed) {
      return;
    }
    const exited = once(this.child, 'exit');
    this.child.stdin.end();
    const killTimer = setTimeout(() => this.child.kill(), EXIT_GRACE_PERIOD_MS);
    await exited;
    clearTimeout(killTimer);
  }
}
