import { describe, expect, it } from 'vitest';
import { formatDue } from '../src/ui/formatDue';

describe('formatDue', () => {
  const now = new Date(2026, 11, 10, 9, 0);

  it('dice "ahora" si ya toca repasar', () => {
    expect(formatDue(new Date(2026, 11, 10, 8, 0).toISOString(), now)).toBe('ahora');
  });

  it('usa "hoy" y "mañana" con la hora, y la fecha si falta más', () => {
    expect(formatDue(new Date(2026, 11, 10, 13, 0).toISOString(), now)).toMatch(/^hoy a las 1:00/);
    expect(formatDue(new Date(2026, 11, 11, 8, 30).toISOString(), now)).toMatch(/^mañana a las 8:30/);
    expect(formatDue(new Date(2026, 11, 14, 8, 30).toISOString(), now)).toBe('el 14 de diciembre');
  });
});
