import { describe, expect, it } from 'vitest';
import { curpBirthState } from './curp';

describe('curpBirthState (PLAN D136)', () => {
  it('reads positions 12–13', () => {
    expect(curpBirthState('LEGR900101MNLLRS09')).toBe('NUEVO LEÓN');
    expect(curpBirthState('legr900101mneLRS09')).toBe('NACIDO EN EL EXTRANJERO');
  });

  it('gives nothing for an unknown code or a partial CURP', () => {
    expect(curpBirthState('LEGR900101MXXLRS09')).toBeNull();
    expect(curpBirthState('LEGR90')).toBeNull();
  });
});
