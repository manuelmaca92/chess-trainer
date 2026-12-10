import { ChessJsPositionFactory } from '@chess-trainer/adapters';
import { STANDARD_START_FEN, toUciMove } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { PositionHistory } from '../src/board/PositionHistory';

function historyOf(...moves: string[]): PositionHistory {
  let position = new ChessJsPositionFactory().fromFen(STANDARD_START_FEN);
  const history = new PositionHistory(position);
  for (const move of moves.map(toUciMove)) {
    position = position.play(move);
    history.push(move, position);
  }
  return history;
}

describe('PositionHistory', () => {
  it('empieza en la última posición y numera la jugada que llevó a ella', () => {
    const history = historyOf('e2e4', 'e7e5', 'g1f3');

    expect(history.atEnd).toBe(true);
    expect(history.navigation).toEqual({ move: '2. Nf3', canGoBack: true, canGoForward: false });
    history.go('previous');
    expect(history.navigation).toEqual({ move: '1… e5', canGoBack: true, canGoForward: true });
  });

  it('no pasa de los extremos y dice si se movió', () => {
    const history = historyOf('e2e4');

    expect(history.go('next')).toBe(false);
    expect(history.go('first')).toBe(true);
    expect(history.go('previous')).toBe(false);
    expect(history.current.lastMove).toBeUndefined();
    expect(history.navigation).toEqual({ move: undefined, canGoBack: false, canGoForward: true });
    expect(history.go('last')).toBe(true);
    expect(history.current.lastMove).toBe('e2e4');
  });

  it('una jugada nueva siempre lleva a la última posición', () => {
    const history = historyOf('e2e4', 'e7e5');
    history.go('first');

    const position = history.current.position.play(toUciMove('d2d4'));
    history.push(toUciMove('d2d4'), position);

    expect(history.atEnd).toBe(true);
    expect(history.current.lastMove).toBe('d2d4');
  });
});
