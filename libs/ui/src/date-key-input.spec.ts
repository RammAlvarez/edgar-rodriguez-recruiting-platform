import { describe, expect, it } from 'vitest';
import { dateFromKey, keyFromDate, parseTypedDate } from './date-key-input';

describe('date field', () => {
  it('reads a typed date day first, and refuses one that does not exist', () => {
    expect(keyFromDate(parseTypedDate('5/3/2026'))).toBe('2026-03-05');
    expect(keyFromDate(parseTypedDate('31/02/2026'))).toBe('');
    expect(parseTypedDate('mañana')).toBeNull();
  });

  it('round-trips the API key', () => {
    expect(keyFromDate(dateFromKey('2026-12-21'))).toBe('2026-12-21');
    expect(dateFromKey('')).toBeNull();
  });
});

describe('date field, other inputs', () => {
  it('also takes the API form, and a timestamp by its date', () => {
    expect(keyFromDate(parseTypedDate('2026-03-05'))).toBe('2026-03-05');
    expect(keyFromDate(dateFromKey('2026-03-05T14:00:00Z'))).toBe('2026-03-05');
    expect(dateFromKey('2026-02-31')).toBeNull();
  });
});
