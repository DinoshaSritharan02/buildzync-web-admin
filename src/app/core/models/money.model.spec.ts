import {
  formatLkrCompactMinorUnits,
  formatLkrMinorUnits,
  isValidMinorUnitsString,
  parseMinorUnits,
} from './money.model';

describe('LKR Minor Units contract (M0-16 parity)', () => {
  it('formats decimal minor-unit strings accurately without float rounding', () => {
    expect(formatLkrMinorUnits('34000000')).toBe('LKR 340,000.00');
    expect(formatLkrMinorUnits('0')).toBe('LKR 0.00');
    expect(formatLkrMinorUnits('-123456')).toBe('-LKR 1,234.56');
    expect(formatLkrCompactMinorUnits('3450000000')).toBe('LKR 34.50M');
  });

  it('treats null/undefined as Unpriced rather than zero', () => {
    expect(formatLkrMinorUnits(null)).toBe('Unpriced');
    expect(formatLkrMinorUnits(undefined)).toBe('Unpriced');
  });

  it('rejects non-integer decimal strings', () => {
    expect(isValidMinorUnitsString('340000.50')).toBe(false);
    expect(parseMinorUnits('abc')).toBeNull();
  });
});
