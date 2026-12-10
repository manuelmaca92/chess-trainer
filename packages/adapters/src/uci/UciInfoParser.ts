import { Score, isUciMove, type UciMove } from '@chess-trainer/core';

/** Datos útiles de una línea "info" de UCI. */
export interface UciInfo {
  readonly depth?: number;
  readonly multiPv?: number;
  readonly score?: Score;
  /** true si la puntuación es solo una cota (lowerbound/upperbound) y no un valor exacto. */
  readonly isBound: boolean;
  readonly nodes?: number;
  readonly nodesPerSecond?: number;
  readonly timeMs?: number;
  readonly pv: readonly UciMove[];
}

type MutableUciInfo = { -readonly [Key in keyof UciInfo]: UciInfo[Key] };

class TokenCursor {
  private index = 0;

  constructor(private readonly tokens: readonly string[]) {}

  hasNext(): boolean {
    return this.index < this.tokens.length;
  }

  next(): string | undefined {
    return this.tokens[this.index++];
  }

  peek(): string | undefined {
    return this.tokens[this.index];
  }

  nextInteger(): number | undefined {
    const value = Number.parseInt(this.next() ?? '', 10);
    return Number.isNaN(value) ? undefined : value;
  }

  rest(): string[] {
    const remaining = this.tokens.slice(this.index);
    this.index = this.tokens.length;
    return remaining;
  }
}

type FieldReader = (cursor: TokenCursor, info: MutableUciInfo) => void;

/** Tabla de lectores por campo: añadir un campo nuevo no obliga a tocar el bucle del parser. */
const FIELD_READERS = new Map<string, FieldReader>([
  ['depth', (cursor, info) => (info.depth = cursor.nextInteger())],
  ['multipv', (cursor, info) => (info.multiPv = cursor.nextInteger())],
  ['nodes', (cursor, info) => (info.nodes = cursor.nextInteger())],
  ['nps', (cursor, info) => (info.nodesPerSecond = cursor.nextInteger())],
  ['time', (cursor, info) => (info.timeMs = cursor.nextInteger())],
  ['score', readScore],
  ['pv', (cursor, info) => (info.pv = cursor.rest().filter(isUciMove))],
  ['string', (cursor) => cursor.rest()],
]);

function readScore(cursor: TokenCursor, info: MutableUciInfo): void {
  const kind = cursor.next();
  const value = cursor.nextInteger();
  if (value === undefined) {
    return;
  }
  info.score = kind === 'mate' ? Score.uciMate(value) : Score.centipawns(value);
  const bound = cursor.peek();
  if (bound === 'lowerbound' || bound === 'upperbound') {
    cursor.next();
    info.isBound = true;
  }
}

/** Interpreta una línea "info ..." del motor; devuelve undefined para cualquier otra línea. */
export function parseUciInfo(line: string): UciInfo | undefined {
  const [keyword, ...tokens] = line.trim().split(/\s+/);
  if (keyword !== 'info') {
    return undefined;
  }
  const cursor = new TokenCursor(tokens);
  const info: MutableUciInfo = { isBound: false, pv: [] };
  while (cursor.hasNext()) {
    const field = cursor.next() ?? '';
    FIELD_READERS.get(field)?.(cursor, info);
  }
  return info;
}
