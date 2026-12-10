import { BENCHMARK_POSITIONS, IllegalMoveError, materialBalance, toUciMove } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { ChessJsPosition } from '../../src/index';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const move = toUciMove;

describe('ChessJsPosition', () => {
  it('es inmutable: jugar devuelve una posición nueva', () => {
    const start = new ChessJsPosition(START);

    const afterE4 = start.play(move('e2e4'));

    expect(start.sideToMove).toBe('white');
    expect(afterE4.sideToMove).toBe('black');
    expect(afterE4.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  });

  it('describe capturas, jaques y coronaciones', () => {
    const capture = new ChessJsPosition('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1').describe(move('e4d5'));
    const check = new ChessJsPosition('4k3/8/8/8/8/8/8/R3K3 w - - 0 1').describe(move('a1a8'));
    const promotion = new ChessJsPosition('8/4P3/8/8/8/8/k7/4K3 w - - 0 1').describe(move('e7e8q'));

    expect(capture).toMatchObject({ piece: 'pawn', captured: 'pawn', givesCheck: false, san: 'exd5' });
    expect(check).toMatchObject({ piece: 'rook', givesCheck: true });
    expect(promotion).toMatchObject({ promotion: 'queen', givesCheck: false });
  });

  it('reconoce el jaque mate', () => {
    const foolsMate = new ChessJsPosition(START)
      .play(move('f2f3'))
      .play(move('e7e5'))
      .play(move('g2g4'))
      .play(move('d8h4'));

    expect(foolsMate.isCheckmate()).toBe(true);
    expect(foolsMate.isGameOver()).toBe(true);
  });

  it('cuenta piezas para calcular el material', () => {
    const position = new ChessJsPosition('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');

    expect(position.countPieces('rook', 'white')).toBe(2);
    expect(materialBalance(position, 'white')).toBe(10);
  });

  it('lista las jugadas legales en UCI, con una entrada por cada coronación', () => {
    const moves = new ChessJsPosition('8/4P3/8/8/8/8/k7/4K3 w - - 0 1').legalMoves();

    expect(moves).toEqual(expect.arrayContaining(['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n', 'e1d2']));
    expect(new ChessJsPosition(START).legalMoves()).toHaveLength(20);
  });

  it('sabe si el rey está en jaque', () => {
    expect(new ChessJsPosition('4k3/8/8/8/8/8/8/R3K3 b - - 0 1').isInCheck()).toBe(false);
    expect(new ChessJsPosition('R3k3/8/8/8/8/8/8/4K3 b - - 0 1').isInCheck()).toBe(true);
  });

  it('rechaza jugadas ilegales con un error del dominio', () => {
    expect(() => new ChessJsPosition(START).play(move('e2e5'))).toThrow(IllegalMoveError);
  });

  it('las posiciones de la prueba de rendimiento son válidas', () => {
    BENCHMARK_POSITIONS.forEach(({ fen }) => {
      expect(new ChessJsPosition(fen).isGameOver()).toBe(false);
    });
  });
});
