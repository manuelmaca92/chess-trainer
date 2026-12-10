import { describe, expect, it } from 'vitest';
import { PgnGameParser, PgnGameSplitter, UnsupportedVariantError } from '../../src/index';

/** Formato tal como lo entrega la API pública de Chess.com (con reloj en comentarios). */
const CHESS_COM_GAME = `[Event "Live Chess"]
[Site "Chess.com"]
[White "Ana"]
[Black "Beto"]
[Result "1-0"]
[Link "https://www.chess.com/game/live/123"]

1. e4 {[%clk 0:04:58.1]} 1... e5 {[%clk 0:04:57.2]} 2. Bc4 {[%clk 0:04:55]} 2... Nc6 {[%clk 0:04:50]}
3. Qh5 {[%clk 0:04:50]} 3... Nf6 {[%clk 0:04:40]} 4. Qxf7# {[%clk 0:04:49]} 1-0`;

const SECOND_GAME = `[Event "Casual"]
[Site "https://lichess.org/abcd1234"]

1. d4 d5 2. c4 1/2-1/2`;

describe('PgnGameSplitter', () => {
  it('separa varias partidas de un mismo archivo', () => {
    const splitter = new PgnGameSplitter();
    const lines = `${CHESS_COM_GAME}\n\n${SECOND_GAME}\n`.split('\n');

    const games = [...lines.map((line) => splitter.push(line)), splitter.finish()].filter(Boolean);

    expect(games).toHaveLength(2);
    expect(games[0]).toContain('Qxf7#');
    expect(games[1]).toContain('[Event "Casual"]');
  });

  it('no devuelve nada si el archivo está vacío', () => {
    const splitter = new PgnGameSplitter();
    splitter.push('');

    expect(splitter.finish()).toBeUndefined();
  });
});

describe('PgnGameParser', () => {
  const parser = new PgnGameParser();

  it('convierte las jugadas a UCI y toma la URL de Chess.com', () => {
    const game = parser.parse(CHESS_COM_GAME);

    expect(game.moves).toEqual(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
    expect(game.url).toBe('https://www.chess.com/game/live/123');
    expect(game.id).toBe(game.url);
    expect(game.headers.White).toBe('Ana');
  });

  it('toma la URL de Lichess del encabezado Site', () => {
    expect(parser.parse(SECOND_GAME).url).toBe('https://lichess.org/abcd1234');
  });

  it('rechaza variantes que no son ajedrez estándar', () => {
    const chess960 = `[Variant "Chess960"]\n[SetUp "1"]\n[FEN "bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9"]\n\n9. g3 1-0`;

    expect(() => parser.parse(chess960)).toThrow(UnsupportedVariantError);
  });
});
