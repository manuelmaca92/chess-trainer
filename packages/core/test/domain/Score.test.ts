import { describe, expect, it } from 'vitest';
import { Score } from '../../src/index';

describe('Score', () => {
  it('una posición igualada tiene probabilidad 0', () => {
    expect(Score.centipawns(0).winChances()).toBe(0);
  });

  it('convierte centipeones con la curva logística de Lichess', () => {
    expect(Score.centipawns(100).winChances()).toBeCloseTo(0.182, 3);
    expect(Score.centipawns(-300).winChances()).toBeCloseTo(-0.502, 3);
  });

  it('satura a partir de ±10 peones', () => {
    expect(Score.centipawns(5000).winChances()).toBe(Score.centipawns(1000).winChances());
  });

  it('un mate a favor vale 1 y uno en contra -1', () => {
    expect(Score.uciMate(3).winChances()).toBe(1);
    expect(Score.uciMate(-2).winChances()).toBe(-1);
  });

  it('"mate 0" significa que quien mueve ya recibió mate', () => {
    const score = Score.checkmated();
    expect(score.isForcedMateForSideToMove()).toBe(false);
    expect(score.fromOpponentPerspective().isForcedMateForSideToMove()).toBe(true);
  });

  it('cambia de perspectiva sin perder la distancia al mate', () => {
    const opponentView = Score.uciMate(2).fromOpponentPerspective();
    expect(opponentView.isForcedMateForSideToMove()).toBe(false);
    expect(opponentView.movesToMate()).toBe(2);
    expect(Score.centipawns(150).fromOpponentPerspective().toString()).toBe('-1.50');
  });

  it('se muestra de forma legible', () => {
    expect(Score.centipawns(37).toString()).toBe('+0.37');
    expect(Score.uciMate(4).toString()).toBe('#4');
    expect(Score.uciMate(-1).toString()).toBe('#-1');
  });
});
