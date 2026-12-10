import { STANDARD_START_FEN } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { PgnRepertoireParser, RepertoireFormatError, tokenizeMovetext } from '../../src/index';

const parser = new PgnRepertoireParser();

/** Exportación de un estudio de Lichess: un capítulo por partida, con comentarios, NAG y variantes. */
const LICHESS_STUDY = `[Event "Caro-Kann: Avance"]
[StudyName "Caro-Kann"]
[ChapterName "Avance"]
[Orientation "black"]

1. e4 c6 2. d4 d5 3. e5 { La variante del avance } (3. exd5 cxd5 4. Bd3 Nc6) 3... Bf5 4. Nf3 (4. Nc3 e6 5. g4 Bg6) 4... e6 $1 *

[Event "Caro-Kann: Clásica"]
[StudyName "Caro-Kann"]
[ChapterName "Clásica"]

1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 *
`;

function asText(lines: readonly (readonly string[])[]): string[] {
  return lines.map((line) => line.join(' '));
}

describe('tokenizeMovetext', () => {
  it('ignora comentarios, NAG, números de jugada y el resultado', () => {
    const tokens = tokenizeMovetext('1. e4 {comentario (con paréntesis)} 1... e5!? $2 ; nota\n2. Nf3 (2. Bc4) 1-0');

    expect(tokens).toEqual([
      { kind: 'move', san: 'e4' },
      { kind: 'move', san: 'e5' },
      { kind: 'move', san: 'Nf3' },
      { kind: 'open' },
      { kind: 'move', san: 'Bc4' },
      { kind: 'close' },
    ]);
  });
});

describe('PgnRepertoireParser', () => {
  it('convierte las variantes y los capítulos de un estudio en líneas', () => {
    const parsed = parser.parse(LICHESS_STUDY);

    expect(parsed.suggestedName).toBe('Caro-Kann');
    expect(parsed.startFen).toBe(STANDARD_START_FEN);
    expect(parsed.skippedChapters).toBe(0);
    expect(asText(parsed.lines)).toEqual([
      'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6',
      'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 b1c3 e7e6 g2g4 f5g6',
      'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 f1d3 b8c6',
      'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
    ]);
  });

  it('entiende variantes anidadas', () => {
    const parsed = parser.parse('1. d4 d5 (1... Nf6 2. c4 (2. Nf3 g6) 2... e6) 2. c4 *');

    expect(asText(parsed.lines)).toEqual(['d2d4 d7d5 c2c4', 'd2d4 g8f6 c2c4 e7e6', 'd2d4 g8f6 g1f3 g7g6']);
  });

  it('acepta enroques escritos con ceros y coronaciones', () => {
    const castling = parser.parse('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 *');
    const promotion = parser.parse('[FEN "8/P7/8/8/8/8/k7/7K w - -"]\n\n1. a8=Q+ *');

    expect(castling.lines[0]?.at(-1)).toBe('e1g1');
    expect(asText(promotion.lines)).toEqual(['a7a8q']);
    expect(promotion.startFen).toBe('8/P7/8/8/8/8/k7/7K w - - 0 1');
  });

  it('omite los capítulos de otra variante o que empiezan en otra posición', () => {
    const pgn = `[Variant "Chess960"]\n\n1. e4 *\n\n[Event "Londres"]\n\n1. d4 d5 2. Bf4 *\n\n[FEN "8/P7/8/8/8/8/k7/7K w - - 0 1"]\n\n1. a8=Q *`;

    const parsed = parser.parse(pgn);

    expect(parsed.skippedChapters).toBe(2);
    expect(parsed.suggestedName).toBe('Londres');
    expect(asText(parsed.lines)).toEqual(['d2d4 d7d5 c1f4']);
  });

  it('explica en qué capítulo hay una jugada imposible', () => {
    const pgn = '[Event "Bien"]\n\n1. e4 e5 *\n\n[Event "Mal"]\n\n1. e4 e5 2. Ke3 *';

    expect(() => parser.parse(pgn)).toThrow(RepertoireFormatError);
    expect(() => parser.parse(pgn)).toThrow(/Capítulo 2: .*"Ke3"/);
  });

  it('con una sola partida no habla de capítulos', () => {
    expect(() => parser.parse('1. e4 e5 2. Ke3 *')).toThrow(/^La jugada "Ke3"/);
  });

  it('rechaza un texto sin jugadas y los paréntesis desparejados', () => {
    expect(() => parser.parse('hola, esto no es un PGN')).toThrow(RepertoireFormatError);
    expect(() => parser.parse('')).toThrow(/no tiene jugadas/);
    expect(() => parser.parse('1. e4 e5 ) 2. Nf3')).toThrow(/paréntesis/);
  });
});
