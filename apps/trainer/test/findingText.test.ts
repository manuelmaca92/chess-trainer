import type { Finding } from '@chess-trainer/core';
import { describe, expect, it } from 'vitest';
import { findingText } from '../src/ui/games/findingText';
import { moveLabelOfPly, per100, tallyText } from '../src/ui/games/gamesFormat';

describe('Textos del perfil', () => {
  it('cada hallazgo se explica en español, con sus números y un consejo', () => {
    const findings: Finding[] = [
      { kind: 'weak-phase', phase: 'endgame', rate: 0.12, averageRate: 0.05, severity: 2.4 },
      { kind: 'time-pressure', pressuredRate: 0.3, calmRate: 0.08, severity: 3 },
      { kind: 'lost-on-time', lossesOnTime: 4, losses: 10, severity: 1.4 },
      { kind: 'thrown-advantages', count: 1, games: 1, severity: 1.3 },
      { kind: 'weak-opening', family: 'Sicilian Defense', color: 'black', games: 6, score: 0.25, severity: 1.5 },
      { kind: 'repertoire-deviations', positions: 1, games: 2, severity: 1.4 },
    ];

    const texts = findings.map(findingText);

    expect(texts.map((text) => text.title)).toEqual([
      'Fallas más en el final',
      'Con poco tiempo, tus errores se disparan',
      'Pierdes muchas partidas por tiempo',
      'Dejas escapar partidas ganadas',
      'Sicilian Defense con negras te cuesta',
      'Te sales de tu repertorio',
    ]);
    expect(texts[0]?.detail).toBe('12 errores cada 100 jugadas en esa fase, frente a 5 en el conjunto de tus partidas.');
    expect(texts[3]?.detail).toBe('1 error grave con la partida ganada en 1 partida analizada.');
    expect(texts[4]?.detail).toBe('Sacas 25\u00a0% de los puntos en 6 partidas.');
    expect(texts.every((text) => text.advice.length > 0)).toBe(true);
  });

  it('formatea números, resultados y jugadas como en Colombia', () => {
    expect(per100(0.045)).toBe('4,5');
    expect(tallyText({ games: 4, wins: 2, draws: 1, losses: 1 })).toBe('4 partidas · 2 G · 1 T · 1 P · 63\u00a0%');
    expect([moveLabelOfPly(0), moveLabelOfPly(5)]).toEqual(['1.', '3...']);
  });
});
