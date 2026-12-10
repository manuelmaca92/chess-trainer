/**
 * Ejecuta una acción a la vez: los toques que llegan mientras se anima una jugada se ignoran.
 * Ningún error se pierde: se entrega al manejador para que la vista lo muestre.
 */
export class ExclusiveRunner {
  private busy = false;

  constructor(private readonly onError: (message: string) => void) {}

  async run(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await action();
    } catch (error) {
      this.onError(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy = false;
    }
  }
}
