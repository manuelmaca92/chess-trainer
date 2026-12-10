import { THEMES, isUciMove, type Puzzle, type PuzzleSource, type Theme, type UciMove } from '@chess-trainer/core';

export interface ParsedPuzzles {
  readonly puzzles: readonly Puzzle[];
  /** Entradas descartadas por no tener la forma de un puzzle. */
  readonly rejected: number;
}

export class PuzzleFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PuzzleFormatError';
  }
}

type JsonObject = Readonly<Record<string, unknown>>;

const KNOWN_THEMES: ReadonlySet<string> = new Set(THEMES);

/**
 * Valida un archivo de puzzles (el formato del generador) antes de que entre al dominio.
 * Las entradas mal formadas se descartan una a una; los temas desconocidos se ignoran.
 */
export function parsePuzzleCollection(data: unknown): ParsedPuzzles {
  if (!Array.isArray(data)) throw new PuzzleFormatError('Se esperaba una lista de puzzles');
  const puzzles = data.map(toPuzzle).filter((puzzle) => puzzle !== undefined);
  return { puzzles, rejected: data.length - puzzles.length };
}

function toPuzzle(entry: unknown): Puzzle | undefined {
  if (!isJsonObject(entry)) return undefined;
  const id = nonEmptyText(entry.id);
  const fen = nonEmptyText(entry.fen);
  const rating = finiteNumber(entry.rating);
  const moves = solutionMoves(entry.moves);
  const source = puzzleSource(entry.source);
  if (id === undefined || fen === undefined || rating === undefined || moves === undefined || source === undefined) {
    return undefined;
  }
  return { id, fen, moves, rating, themes: knownThemes(entry.themes), source };
}

/** El error del rival más al menos una jugada de quien resuelve, alternando. */
function solutionMoves(value: unknown): readonly UciMove[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length % 2 !== 0) return undefined;
  const moves = value.filter((move): move is UciMove => typeof move === 'string' && isUciMove(move));
  return moves.length === value.length ? moves : undefined;
}

function puzzleSource(value: unknown): PuzzleSource | undefined {
  if (!isJsonObject(value)) return undefined;
  const gameId = nonEmptyText(value.gameId);
  const ply = finiteNumber(value.ply);
  if (gameId === undefined || ply === undefined) return undefined;
  const gameUrl = nonEmptyText(value.gameUrl);
  return gameUrl === undefined ? { gameId, ply } : { gameId, gameUrl, ply };
}

function knownThemes(value: unknown): readonly Theme[] {
  if (!Array.isArray(value)) return [];
  return value.filter((theme): theme is Theme => typeof theme === 'string' && KNOWN_THEMES.has(theme));
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
