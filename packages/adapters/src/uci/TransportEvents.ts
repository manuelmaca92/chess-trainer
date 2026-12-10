import type { CloseListener, LineListener, Unsubscribe } from './UciTransport';

/** Suscripciones y emisión de eventos compartidas por todos los transportes (composición, no herencia). */
export class TransportEvents {
  private readonly lineListeners = new Set<LineListener>();
  private readonly closeListeners = new Set<CloseListener>();
  private closedFlag = false;

  get closed(): boolean {
    return this.closedFlag;
  }

  onLine(listener: LineListener): Unsubscribe {
    this.lineListeners.add(listener);
    return () => {
      this.lineListeners.delete(listener);
    };
  }

  /** Si el transporte ya está cerrado, avisa de inmediato: nadie se queda esperando para siempre. */
  onClose(listener: CloseListener): Unsubscribe {
    if (this.closedFlag) {
      listener();
      return () => undefined;
    }
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  /** Acepta texto con una o varias líneas y notifica cada línea no vacía. */
  emitText(text: string): void {
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed !== '') {
        [...this.lineListeners].forEach((listener) => {
          listener(trimmed);
        });
      }
    }
  }

  /** Notifica el cierre una sola vez. */
  emitClose(error?: Error): void {
    if (this.closedFlag) {
      return;
    }
    this.closedFlag = true;
    [...this.closeListeners].forEach((listener) => {
      listener(error);
    });
  }
}
