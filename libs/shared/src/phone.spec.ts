import { describe, expect, it } from 'vitest';
import { mexicanPhone, phoneLinks } from './phone';

describe('phoneLinks (PLAN D134)', () => {
  it('adds the country code to a 10-digit phone', () =>
    expect(phoneLinks('81-1000-0101')).toEqual({ tel: 'tel:+528110000101', whatsapp: 'https://wa.me/528110000101' }));

  it('keeps a number that already has its country code', () =>
    expect(phoneLinks('+52 81 1000 0101')?.whatsapp).toBe('https://wa.me/528110000101'));

  it('drops the old and international prefixes (review round 1)', () => {
    for (const typed of ['+52 1 81 1000 0101', '521 811 000 0101', '044 81 1000 0101', '045 (81) 1000-0101', '01 81 1000 0101', '1 81 1000 0101', '81.1000.0101'])
      expect(mexicanPhone(typed)).toBe('8110000101');
    expect(phoneLinks('044 81 1000 0101')).toEqual({ tel: 'tel:+528110000101', whatsapp: 'https://wa.me/528110000101' });
  });

  it('gives nothing for what is not a 10-digit Mexican phone', () => {
    expect(phoneLinks(null)).toBeNull();
    expect(phoneLinks('12345')).toBeNull();
    expect(phoneLinks('+1 212 555 0100 9')).toBeNull();
    expect(phoneLinks('+44 20 7946 0958')).toBeNull();
  });
});
