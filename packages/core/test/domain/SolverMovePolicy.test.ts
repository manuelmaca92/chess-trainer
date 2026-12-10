import { describe, expect, it } from 'vitest';
import { DecisiveAdvantagePolicy, ForcedMatePolicy } from '../../src/index';
import { cp, line, mate } from '../support/ScriptedEngine';

describe('ForcedMatePolicy', () => {
  const policy = new ForcedMatePolicy();

  it('acepta el único camino al mate', () => {
    expect(policy.accepts(line('d1h5', mate(2)), line('d1d2', cp(150)))).toBe(true);
  });

  it('rechaza si la segunda opción también da mate', () => {
    expect(policy.accepts(line('d1h5', mate(2)), line('d1f3', mate(3)))).toBe(false);
  });

  it('acepta cualquier mate en una: la app admite todas las jugadas que dan mate', () => {
    expect(policy.accepts(line('h5f7', mate(1)), line('h5e8', mate(1)))).toBe(true);
  });

  it('rechaza si ya no hay mate forzado', () => {
    expect(policy.accepts(line('d1h5', cp(900)), undefined)).toBe(false);
  });
});

describe('DecisiveAdvantagePolicy', () => {
  const policy = new DecisiveAdvantagePolicy(0.4, 0.5);

  it('acepta una jugada claramente mejor que la segunda', () => {
    expect(policy.accepts(line('c3d5', cp(450)), line('a2a3', cp(10)))).toBe(true);
  });

  it('rechaza si hay dos jugadas casi igual de buenas', () => {
    expect(policy.accepts(line('c3d5', cp(450)), line('c3b5', cp(380)))).toBe(false);
  });

  it('rechaza si la jugada ya no gana', () => {
    expect(policy.accepts(line('c3d5', cp(120)), line('a2a3', cp(-300)))).toBe(false);
  });

  it('acepta la única jugada legal', () => {
    expect(policy.accepts(line('e1f1', cp(500)), undefined)).toBe(true);
  });

  it('un mate frente a una simple ventaja es único', () => {
    expect(policy.accepts(line('d8h4', mate(3)), line('d8d4', cp(700)))).toBe(true);
  });
});
