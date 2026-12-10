import { isAbsolute, resolve } from 'node:path';

/** Error de uso del CLI: se muestra al usuario junto con la ayuda. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export function parsePositiveInteger(value: string | undefined, name: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value.replaceAll('_', ''));
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new UsageError(`--${name} debe ser un entero positivo (recibido: "${value}")`);
  }
  return parsed;
}

/**
 * `npm run` ejecuta el script dentro de la carpeta del workspace; INIT_CWD conserva la carpeta
 * desde la que el usuario lanzó el comando, que es contra la que escribió sus rutas.
 */
export function createPathResolver(invocationDirectory = process.env.INIT_CWD ?? process.cwd()): (path: string) => string {
  return (path) => (isAbsolute(path) ? path : resolve(invocationDirectory, path));
}
