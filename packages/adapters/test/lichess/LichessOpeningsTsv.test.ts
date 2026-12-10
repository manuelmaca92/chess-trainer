import { describe, expect, it } from 'vitest';
import { LichessFormatError, LichessOpeningsTsv, PgnRepertoireParser } from '../../src/index';

const HEADER = 'eco\tname\tpgn';

describe('LichessOpeningsTsv', () => {
  const tsv = LichessOpeningsTsv.fromHeader(HEADER, new PgnRepertoireParser());

  it('lee el código ECO, el nombre y las jugadas, pasadas a UCI', () => {
    expect(tsv.parse('B90\tSicilian Defense: Najdorf Variation\t1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6')).toEqual({
      eco: 'B90',
      name: 'Sicilian Defense: Najdorf Variation',
      moves: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'],
    });
    expect(tsv.parse('A00\tAmar Opening\t1. Nh3\r')).toMatchObject({ name: 'Amar Opening', moves: ['g1h3'] });
  });

  it('descarta filas vacías o con jugadas ilegales', () => {
    expect(tsv.parse('')).toBeUndefined();
    expect(tsv.parse('A00\tImposible\t1. e5')).toBeUndefined();
  });

  it('busca las columnas por nombre y avisa si falta alguna', () => {
    const reordered = LichessOpeningsTsv.fromHeader('name\tpgn\teco', new PgnRepertoireParser());

    expect(reordered.parse('Italian Game\t1. e4 e5 2. Nf3 Nc6 3. Bc4\tC50')).toMatchObject({ eco: 'C50', name: 'Italian Game' });
    expect(() => LichessOpeningsTsv.fromHeader('eco\tname', new PgnRepertoireParser())).toThrow(LichessFormatError);
  });
});
