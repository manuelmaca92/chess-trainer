/** Pares consecutivos: [a0, a1], [a1, a2], ... */
export function consecutivePairs<T>(items: readonly T[]): [T, T][] {
  return items.slice(1).map((current, index) => [requireAt(items, index), current]);
}

/** Elemento en la posición indicada; falla si no existe (evita `undefined` silenciosos). */
export function requireAt<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new RangeError(`No existe el elemento ${index} (hay ${items.length})`);
  }
  return item;
}

export function lastOf<T>(items: readonly T[]): T {
  return requireAt(items, items.length - 1);
}

/** Elementos en posiciones pares (0, 2, 4...). */
export function evenIndexed<T>(items: readonly T[]): T[] {
  return items.filter((_, index) => index % 2 === 0);
}
