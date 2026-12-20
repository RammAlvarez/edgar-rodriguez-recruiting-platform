import { describe, expect, it } from 'vitest';
import { phoneLinks } from './phone';

describe('phoneLinks (PLAN D134)', () => {
  it('adds the country code to a 10-digit phone', () =>
    expect(phoneLinks('81-1000-0101')).toEqual({ tel: 'tel:+528110000101', whatsapp: 'https://wa.me/528110000101' }));

  it('keeps a number that already has its country code', () =>
    expect(phoneLinks('+52 81 1000 0101')?.whatsapp).toBe('https://wa.me/528110000101'));

  it('gives nothing for what is not a phone', () => {
    expect(phoneLinks(null)).toBeNull();
    expect(phoneLinks('12345')).toBeNull();
  });
});
