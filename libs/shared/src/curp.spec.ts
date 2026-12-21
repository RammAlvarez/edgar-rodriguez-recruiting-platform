import { describe, expect, it } from 'vitest';
import { birthStateAfterCurpChange, curpBirthState } from './curp';

describe('curpBirthState (PLAN D136)', () => {
  it('reads positions 12–13', () => {
    expect(curpBirthState('LEGR900101MNLLRS09')).toBe('NUEVO LEÓN');
  });

  it('gives no state for «NE», born abroad (review round 1)', () => {
    expect(curpBirthState('legr900101mneLRS09')).toBeNull();
  });

  it('gives nothing for an unknown code or a partial CURP', () => {
    expect(curpBirthState('LEGR900101MXXLRS09')).toBeNull();
    expect(curpBirthState('LEGR90')).toBeNull();
  });
});

describe('birthStateAfterCurpChange (review round 1)', () => {
  const nl = 'LEGR900101MNLLRS09';
  const jalisco = 'LEGR900101MJCLRS09';
  const abroad = 'LEGR900101MNELRS09';

  it('fills an empty field and follows a corrected CURP while the state was the auto-filled one', () => {
    expect(birthStateAfterCurpChange('', nl, '')).toBe('NUEVO LEÓN');
    expect(birthStateAfterCurpChange(nl, jalisco, 'NUEVO LEÓN')).toBe('JALISCO');
    expect(birthStateAfterCurpChange(nl, abroad, 'NUEVO LEÓN')).toBe('');
    expect(birthStateAfterCurpChange(nl, 'LEGR90', 'NUEVO LEÓN')).toBe('');
  });

  it('never replaces a state typed by hand, and leaves an empty field empty for «NE»', () => {
    expect(birthStateAfterCurpChange(nl, jalisco, 'Coahuila')).toBeNull();
    expect(birthStateAfterCurpChange('', jalisco, 'Coahuila')).toBeNull();
    expect(birthStateAfterCurpChange('', abroad, '')).toBeNull();
    expect(birthStateAfterCurpChange(nl, nl, 'NUEVO LEÓN')).toBeNull();
  });
});
