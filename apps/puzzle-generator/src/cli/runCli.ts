import { UsageError } from './arguments';

const EXIT_CODE_FAILURE = 1;
const EXIT_CODE_USAGE = 2;

/** Punto común de salida: traduce errores a mensajes claros y códigos de salida. */
export function runCli(main: () => Promise<void>, writeError: (text: string) => void): void {
  main().catch((error: unknown) => {
    if (error instanceof UsageError) {
      writeError(`${error.message}\nUsa --help para ver las opciones.`);
      process.exitCode = EXIT_CODE_USAGE;
      return;
    }
    writeError(`Error: ${describeError(error)}`);
    process.exitCode = EXIT_CODE_FAILURE;
  });
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  return error.cause instanceof Error ? `${error.message} (${error.cause.message})` : error.message;
}
