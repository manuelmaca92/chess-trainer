const FNV_OFFSET_BASIS = 0x811c9dc5;
const SECOND_SEED = 0x2166136b;
const FNV_PRIME = 0x01000193;
const PART_LENGTH = 7;

/**
 * Identificador determinista: el mismo texto produce siempre el mismo id,
 * lo que permite detectar puzzles duplicados sin depender de librerías criptográficas.
 */
export function createStableId(text: string): string {
  return toBase36(fnv1a(text, FNV_OFFSET_BASIS)) + toBase36(fnv1a(text, SECOND_SEED));
}

function fnv1a(text: string, seed: number): number {
  let hash = seed;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

function toBase36(value: number): string {
  return value.toString(36).padStart(PART_LENGTH, '0');
}
