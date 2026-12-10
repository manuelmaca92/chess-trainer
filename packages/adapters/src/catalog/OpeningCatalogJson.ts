import { isUciMove, type NamedOpening } from '@chess-trainer/core';

/** Una apertura tal como se guarda en `openings.json`: las jugadas en UCI, separadas por espacios. */
interface StoredOpening {
  readonly eco: string;
  readonly name: string;
  readonly moves: string;
}

export class OpeningCatalogFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpeningCatalogFormatError';
  }
}

export function serializeOpenings(openings: readonly NamedOpening[]): string {
  const stored: StoredOpening[] = openings.map(({ eco, name, moves }) => ({ eco, name, moves: moves.join(' ') }));
  return `[\n${stored.map((opening) => JSON.stringify(opening)).join(',\n')}\n]\n`;
}

export function parseOpenings(data: unknown): NamedOpening[] {
  if (!Array.isArray(data)) throw new OpeningCatalogFormatError('El catálogo de aperturas debe ser una lista');
  return data.map((item: unknown, index) => {
    const opening = openingOf(item);
    if (opening === undefined) throw new OpeningCatalogFormatError(`La apertura ${index + 1} del catálogo no es válida`);
    return opening;
  });
}

function openingOf(item: unknown): NamedOpening | undefined {
  if (typeof item !== 'object' || item === null) return undefined;
  const { eco, name, moves } = item as Partial<Record<keyof StoredOpening, unknown>>;
  if (typeof eco !== 'string' || typeof name !== 'string' || typeof moves !== 'string') return undefined;
  const parsed = moves.split(' ');
  if (name === '' || !parsed.every(isUciMove)) return undefined;
  return { eco, name, moves: parsed };
}
