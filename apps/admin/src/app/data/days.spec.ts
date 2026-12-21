import { describe, expect, it } from 'vitest';
import { daysShort, daysText, daysValue } from './days';

describe('days', () => {
  it('reads zero (and a fraction under one) as «Menos de 1 día»', () => {
    expect(daysValue(0)).toBe('Menos de 1 día');
    expect(daysValue('0.0')).toBe('Menos de 1 día');
    expect(daysText(0.5)).toBe('Menos de 1 día');
    expect(daysShort(0)).toBe('< 1 d');
  });

  it('keeps whole days and one decimal for averages', () => {
    expect(daysValue(12)).toBe('12');
    expect(daysValue('12.5')).toBe('12.5');
    expect(daysText(1)).toBe('1 día');
    expect(daysText('3')).toBe('3 días');
    expect(daysShort(4)).toBe('4 d');
  });

  it('shows a dash when there is no value', () => {
    expect(daysValue(null)).toBe('—');
    expect(daysText(undefined)).toBe('—');
  });
});
