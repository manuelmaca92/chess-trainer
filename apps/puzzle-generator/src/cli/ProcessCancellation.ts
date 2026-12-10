import type { CancellationToken } from '@chess-trainer/core';

const EXIT_CODE_INTERRUPTED = 130;

/**
 * Adapta Ctrl+C al CancellationToken del núcleo: el primer Ctrl+C pide parar de forma ordenada
 * (se guarda lo generado); el segundo sale de inmediato.
 */
export class ProcessCancellation implements CancellationToken {
  private requested = false;

  private readonly handleInterrupt = (): void => {
    if (this.requested) {
      process.exit(EXIT_CODE_INTERRUPTED);
    }
    this.requested = true;
    this.onRequested();
  };

  constructor(private readonly onRequested: () => void) {
    process.on('SIGINT', this.handleInterrupt);
  }

  get isCancellationRequested(): boolean {
    return this.requested;
  }

  dispose(): void {
    process.off('SIGINT', this.handleInterrupt);
  }
}
