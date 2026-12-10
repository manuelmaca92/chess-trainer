/** Ejecuta tareas asíncronas de una en una: un motor UCI solo puede hacer una búsqueda a la vez. */
export class SerialTaskQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
