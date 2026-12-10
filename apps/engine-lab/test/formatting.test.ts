import { describe, expect, it } from 'vitest';
import { formatMilliseconds, formatSeconds, formatThousands } from '../src/formatting';

describe('formato de números', () => {
  it('usa punto para los miles y coma para los decimales', () => {
    expect(formatThousands(544_434.4)).toBe('544.434');
    expect(formatMilliseconds(1_840)).toBe('1,8 s');
    expect(formatSeconds(19.4)).toBe('19 s');
    expect(formatSeconds(undefined)).toBe('no se puede estimar');
  });
});
