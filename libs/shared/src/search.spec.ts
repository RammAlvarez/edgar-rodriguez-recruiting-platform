import { describe, expect, it } from 'vitest';
import { matchesSearch, searchDigits, searchId, searchKey } from './search';

describe('search', () => {
  const juan = { text: ['PÉREZ GARCÍA JUAN'], phones: ['8110000101'], ids: ['PEGJ950312HNLRRN05', 'PEGJ950312AB1'] };

  it('drops accents, case and extra spaces', () => expect(searchKey('  Peña   PÉREZ ')).toBe('pena perez'));

  it('finds a name without accents and in any word order', () => {
    expect(matchesSearch('perez', juan)).toBe(true);
    expect(matchesSearch('Juan Pérez', juan)).toBe(true);
    expect(matchesSearch('juan lopez', juan)).toBe(false);
  });

  it('finds a phone typed with spaces or dashes', () => {
    expect(searchDigits('811-000-0101')).toBe('8110000101');
    expect(matchesSearch('811 000 0101', juan)).toBe(true);
    expect(matchesSearch('811-999', juan)).toBe(false);
    expect(searchDigits('juan 81')).toBeNull();
  });

  it('finds a partial CURP or RFC', () => {
    expect(searchId('pegj 95')).toBe('PEGJ95');
    expect(matchesSearch('pegj95', juan)).toBe(true);
    expect(matchesSearch('XXXX95', juan)).toBe(false);
  });

  it('matches everything with an empty query', () => expect(matchesSearch('  ', juan)).toBe(true));
});
