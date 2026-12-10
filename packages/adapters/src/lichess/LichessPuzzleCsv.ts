import { THEMES, isUciMove, type PuzzleCandidate, type Theme, type UciMove } from '@chess-trainer/core';

export class LichessFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LichessFormatError';
  }
}

const REQUIRED_COLUMNS = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes', 'GameUrl'] as const;
type Column = (typeof REQUIRED_COLUMNS)[number];

const KNOWN_THEMES: ReadonlySet<string> = new Set(THEMES);

/**
 * Lee la base de puzzles de Lichess (database.lichess.org, dominio público). Su formato es el mismo
 * que el de la app: el FEN es la posición antes del error del rival y `Moves` empieza por ese error.
 * Las columnas se buscan por nombre en el encabezado, así que una columna nueva no rompe la lectura.
 */
export class LichessPuzzleCsv {
  private constructor(private readonly columns: ReadonlyMap<Column, number>) {}

  static fromHeader(header: string): LichessPuzzleCsv {
    const names = header.trim().split(',');
    const missing = REQUIRED_COLUMNS.filter((column) => !names.includes(column));
    if (missing.length > 0) throw new LichessFormatError(`Al CSV de Lichess le faltan columnas: ${missing.join(', ')}`);
    return new LichessPuzzleCsv(new Map(REQUIRED_COLUMNS.map((column) => [column, names.indexOf(column)])));
  }

  /** undefined si la fila no tiene la forma de un puzzle. */
  parse(line: string): PuzzleCandidate | undefined {
    const fields = line.trim().split(',');
    const field = (column: Column): string => fields[this.columns.get(column) ?? -1] ?? '';
    const moves = movesOf(field('Moves'));
    const numbers = numbersOf([field('Rating'), field('RatingDeviation'), field('Popularity'), field('NbPlays')]);
    if (field('PuzzleId') === '' || field('FEN') === '' || moves === undefined || numbers === undefined) return undefined;
    const [rating, ratingDeviation, popularity, plays] = numbers;
    return {
      puzzle: {
        id: `lichess-${field('PuzzleId')}`,
        fen: field('FEN'),
        moves,
        rating,
        themes: themesOf(field('Themes')),
        source: sourceOf(field('GameUrl'), field('FEN'), field('PuzzleId')),
      },
      popularity,
      plays,
      ratingDeviation,
    };
  }
}

function numbersOf(texts: readonly [string, string, string, string]): [number, number, number, number] | undefined {
  const numbers = texts.map(Number);
  const [first = NaN, second = NaN, third = NaN, fourth = NaN] = numbers;
  return numbers.every(Number.isFinite) && texts.every((text) => text !== '') ? [first, second, third, fourth] : undefined;
}

/** El error del rival más las jugadas de la solución: un número par, todas en UCI. */
function movesOf(text: string): readonly UciMove[] | undefined {
  const moves = text.split(' ');
  if (moves.length < 2 || moves.length % 2 !== 0) return undefined;
  return moves.every(isUciMove) ? moves : undefined;
}

/** Los temas que la app conoce; el resto (por ejemplo "master" o los nombres de mates) se omite. */
function themesOf(text: string): readonly Theme[] {
  return text.split(' ').filter((theme): theme is Theme => KNOWN_THEMES.has(theme));
}

/** "https://lichess.org/game/787zsVup/black#48" → partida 787zsVup; la jugada sale del FEN. */
function sourceOf(gameUrl: string, fen: string, puzzleId: string): { gameId: string; gameUrl?: string; ply: number } {
  const gameId = /lichess\.org\/(?:game\/)?(\w{8})/.exec(gameUrl)?.[1] ?? puzzleId;
  return gameUrl.startsWith('https://') ? { gameId, gameUrl, ply: plyOf(fen) } : { gameId, ply: plyOf(fen) };
}

/** Jugadas hechas hasta la posición del FEN: con negras al turno en la jugada 24, van 47. */
function plyOf(fen: string): number {
  const [, side, , , , fullMove] = fen.split(' ');
  return Math.max(0, (Number(fullMove) - 1) * 2 + (side === 'b' ? 1 : 0)) || 0;
}
