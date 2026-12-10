import type { NamedOpening, RepertoireParser } from '@chess-trainer/core';
import { LichessFormatError } from './LichessPuzzleCsv';

const REQUIRED_COLUMNS = ['eco', 'name', 'pgn'] as const;
type Column = (typeof REQUIRED_COLUMNS)[number];

/**
 * Lee el catálogo de aperturas de Lichess (github.com/lichess-org/chess-openings, dominio público):
 * archivos TSV con el código ECO, el nombre y las jugadas en PGN. Las jugadas se pasan a UCI con el
 * lector de PGN de la app, que valida que cada una sea legal.
 */
export class LichessOpeningsTsv {
  private constructor(
    private readonly columns: ReadonlyMap<Column, number>,
    private readonly pgn: RepertoireParser,
  ) {}

  static fromHeader(header: string, pgn: RepertoireParser): LichessOpeningsTsv {
    const names = header.trim().split('\t');
    const missing = REQUIRED_COLUMNS.filter((column) => !names.includes(column));
    if (missing.length > 0) throw new LichessFormatError(`Al TSV de aperturas de Lichess le faltan columnas: ${missing.join(', ')}`);
    return new LichessOpeningsTsv(new Map(REQUIRED_COLUMNS.map((column) => [column, names.indexOf(column)])), pgn);
  }

  /** undefined si la fila está vacía o sus jugadas no se pueden leer. */
  parse(line: string): NamedOpening | undefined {
    const fields = line.replace(/\r$/, '').split('\t');
    const field = (column: Column): string => fields[this.columns.get(column) ?? -1]?.trim() ?? '';
    if (field('eco') === '' || field('name') === '' || field('pgn') === '') return undefined;
    try {
      const [moves] = this.pgn.parse(field('pgn')).lines;
      return moves === undefined || moves.length === 0 ? undefined : { eco: field('eco'), name: field('name'), moves };
    } catch {
      return undefined;
    }
  }
}
