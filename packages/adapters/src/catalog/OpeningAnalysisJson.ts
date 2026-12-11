import { isUciMove, type AnalyzedPosition, type ScoreRecord, type UciMove } from '@chess-trainer/core';

/**
 * Una posición tal como se guarda, en una lista corta para que el archivo pese poco:
 * [clave, evaluación, mejor línea, jugadas del catálogo]. La evaluación son centipeones o "#N" (mate en N,
 * negativo si lo recibe quien mueve); las jugadas van en UCI separadas por espacios.
 */
type StoredPosition = readonly [string, number | string, string, string];

/** `openings-analysis.json`: el análisis del catálogo, con qué motor y cuánto pensó. */
export interface OpeningAnalysisFile {
  readonly engine: string;
  readonly limit: string;
  readonly positions: readonly AnalyzedPosition[];
}

export class OpeningAnalysisFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpeningAnalysisFormatError';
  }
}

const MATE = /^#(-?\d+)$/;

/** Una posición en una línea de JSON: el formato del archivo de avance y de cada entrada del análisis. */
export function encodeAnalyzedPosition({ key, score, line, bookMoves }: AnalyzedPosition): string {
  const stored: StoredPosition = [key, 'mate' in score ? `#${score.mate}` : score.cp, line.join(' '), bookMoves.join(' ')];
  return JSON.stringify(stored);
}

export function decodeAnalyzedPosition(data: unknown): AnalyzedPosition | undefined {
  if (!Array.isArray(data) || data.length !== 4) return undefined;
  const [key, stored, line, bookMoves] = data as unknown[];
  const score = scoreOf(stored);
  const moves = [movesOf(line), movesOf(bookMoves)] as const;
  if (typeof key !== 'string' || key === '' || score === undefined || moves[0] === undefined || moves[1] === undefined) return undefined;
  return { key, score, line: moves[0], bookMoves: moves[1] };
}

export function serializeOpeningAnalysis({ engine, limit, positions }: OpeningAnalysisFile): string {
  const header = `{"engine":${JSON.stringify(engine)},"limit":${JSON.stringify(limit)},"positions":[`;
  return `${header}\n${positions.map(encodeAnalyzedPosition).join(',\n')}\n]}\n`;
}

export function parseOpeningAnalysis(data: unknown): OpeningAnalysisFile {
  if (typeof data !== 'object' || data === null) throw new OpeningAnalysisFormatError('El análisis de aperturas debe ser un objeto');
  const { engine, limit, positions } = data as Partial<Record<keyof OpeningAnalysisFile, unknown>>;
  if (typeof engine !== 'string' || typeof limit !== 'string' || !Array.isArray(positions)) {
    throw new OpeningAnalysisFormatError('Al análisis de aperturas le falta el motor, el límite o las posiciones');
  }
  return { engine, limit, positions: positions.map(positionAt) };
}

function positionAt(item: unknown, index: number): AnalyzedPosition {
  const position = decodeAnalyzedPosition(item);
  if (position === undefined) throw new OpeningAnalysisFormatError(`La posición ${index + 1} del análisis de aperturas no es válida`);
  return position;
}

function scoreOf(value: unknown): ScoreRecord | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? { cp: value } : undefined;
  const mate = typeof value === 'string' ? MATE.exec(value) : null;
  return mate?.[1] === undefined ? undefined : { mate: Number(mate[1]) };
}

function movesOf(value: unknown): UciMove[] | undefined {
  if (typeof value !== 'string') return undefined;
  const moves = value === '' ? [] : value.split(' ');
  return moves.every(isUciMove) ? moves : undefined;
}
