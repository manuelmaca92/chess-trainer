import { describe, expect, it } from 'vitest';
import { DEFAULT_GENERATOR_SETTINGS, MistakeDetector } from '../../src/index';
import { cp, mate } from '../support/ScriptedEngine';

const detector = new MistakeDetector(DEFAULT_GENERATOR_SETTINGS.mistakes);

describe('MistakeDetector', () => {
  it('detecta la jugada que regala una ventaja decisiva', () => {
    // Evaluaciones desde quien mueve en cada posición: blancas +0,2; negras -0,1; blancas +5 tras el error negro.
    const mistakes = detector.detect([cp(20), cp(-10), cp(500)]);

    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({ ply: 1, allowsForcedMate: false });
    expect(mistakes[0]?.swing).toBeGreaterThan(0.7);
  });

  it('detecta un error que permite un mate forzado', () => {
    const mistakes = detector.detect([cp(30), cp(-20), mate(2)]);

    expect(mistakes).toEqual([expect.objectContaining({ ply: 1, allowsForcedMate: true })]);
  });

  it('ignora errores cuando quien resuelve ya estaba ganando', () => {
    // Las negras ya perdían por 6 peones: empeorar no crea un puzzle nuevo.
    expect(detector.detect([cp(600), cp(-600), cp(900)])).toEqual([]);
  });

  it('ignora imprecisiones pequeñas', () => {
    expect(detector.detect([cp(20), cp(-10), cp(90)])).toEqual([]);
  });

  it('no repite un mate que ya existía antes de la jugada', () => {
    expect(detector.detect([mate(3), mate(-3), mate(2)])).toEqual([]);
  });

  it('respeta el ply inicial cuando se analizó solo una parte de la partida', () => {
    expect(detector.detect([cp(0), cp(-10), cp(500)], 10)[0]?.ply).toBe(11);
  });
});
