/** Permite detener un proceso largo de forma ordenada, sin depender de AbortSignal (de la plataforma). */
export interface CancellationToken {
  readonly isCancellationRequested: boolean;
}

export const NEVER_CANCELLED: CancellationToken = { isCancellationRequested: false };

export class OperationCancelledError extends Error {
  constructor() {
    super('La operación fue cancelada');
    this.name = 'OperationCancelledError';
  }
}

export function throwIfCancelled(token: CancellationToken): void {
  if (token.isCancellationRequested) {
    throw new OperationCancelledError();
  }
}
