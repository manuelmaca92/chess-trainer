import { describe, expect, it } from 'vitest';
import { Glicko2Calculator, type Glicko2Rating } from '../../src/index';

const NEWCOMER: Glicko2Rating = { rating: 1500, deviation: 350, volatility: 0.06 };

describe('Glicko2Calculator', () => {
  it('reproduce el ejemplo del artículo de Glickman', () => {
    const calculator = new Glicko2Calculator({ tau: 0.5, minDeviation: 0, maxDeviation: 350, maxVolatility: 1 });

    const updated = calculator.rate({ rating: 1500, deviation: 200, volatility: 0.06 }, [
      { opponent: { rating: 1400, deviation: 30 }, score: 1 },
      { opponent: { rating: 1550, deviation: 100 }, score: 0 },
      { opponent: { rating: 1700, deviation: 300 }, score: 0 },
    ]);

    expect(updated.rating).toBeCloseTo(1464.06, 1);
    expect(updated.deviation).toBeCloseTo(151.52, 1);
    expect(updated.volatility).toBeCloseTo(0.05999, 4);
  });

  it('ganar sube el rating, perder lo baja y ambos reducen la incertidumbre', () => {
    const calculator = new Glicko2Calculator();
    const rival = { rating: 1500, deviation: 100 };

    const afterWin = calculator.rate(NEWCOMER, [{ opponent: rival, score: 1 }]);
    const afterLoss = calculator.rate(NEWCOMER, [{ opponent: rival, score: 0 }]);

    expect(afterWin.rating).toBeGreaterThan(1500);
    expect(afterLoss.rating).toBeLessThan(1500);
    expect(afterWin.deviation).toBeLessThan(NEWCOMER.deviation);
  });

  it('vencer a un rival mucho más débil apenas cuenta', () => {
    const calculator = new Glicko2Calculator();

    const afterEasyWin = calculator.rate(NEWCOMER, [{ opponent: { rating: 700, deviation: 100 }, score: 1 }]);

    expect(afterEasyWin.rating - NEWCOMER.rating).toBeLessThan(10);
  });

  it('respeta los límites de desviación y volatilidad', () => {
    const calculator = new Glicko2Calculator({ tau: 0.75, minDeviation: 45, maxDeviation: 350, maxVolatility: 0.1 });
    let player: Glicko2Rating = { rating: 1500, deviation: 50, volatility: 0.06 };
    for (let game = 0; game < 30; game += 1) {
      player = calculator.rate(player, [{ opponent: { rating: 1500, deviation: 50 }, score: game % 2 }]);
    }

    expect(player.deviation).toBeGreaterThanOrEqual(45);
    expect(player.volatility).toBeLessThanOrEqual(0.1);
  });

  it('un período sin partidas aumenta la incertidumbre sin pasar del máximo', () => {
    const calculator = new Glicko2Calculator();

    expect(calculator.rate({ ...NEWCOMER, deviation: 200 }, []).deviation).toBeGreaterThan(200);
    expect(calculator.rate({ ...NEWCOMER, deviation: 349.9 }, []).deviation).toBe(350);
  });
});
