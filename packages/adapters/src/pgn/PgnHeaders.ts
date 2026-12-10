const HEADER_PATTERN = /^\s*\[(\w+)\s+"(.*)"\]\s*$/gm;
const HEADER_LINE = /^\s*\[\w+\s+".*"\]\s*$/;
const STANDARD_VARIANTS = new Set(['standard', 'chess', 'from position']);

export type PgnHeaders = Readonly<Record<string, string>>;

/** Encabezados [Clave "valor"] de una partida PGN. */
export function readHeaders(pgn: string): PgnHeaders {
  return Object.fromEntries([...pgn.matchAll(HEADER_PATTERN)].map((match) => [match[1] ?? '', match[2] ?? '']));
}

/** El texto de las jugadas, sin los encabezados. */
export function movetextOf(pgn: string): string {
  return pgn
    .split('\n')
    .filter((line) => !HEADER_LINE.test(line))
    .join('\n');
}

/** Ajedrez normal; Chess960 y otras variantes no se pueden leer con las reglas estándar. */
export function isStandardVariant(headers: PgnHeaders): boolean {
  const variant = headers.Variant;
  return variant === undefined || STANDARD_VARIANTS.has(variant.toLowerCase());
}
