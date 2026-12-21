/**
 * RENAPO's state codes, positions 12–13 of the CURP (PLAN D136). «NE» (born abroad) is no state: it fills nothing (review round
 * 1), so the field stays empty for the person to type, or «Soy extranjero(a)» to say.
 */
export const CURP_BIRTH_STATES: Readonly<Record<string, string>> = {
  AS: 'Aguascalientes', BC: 'Baja California', BS: 'Baja California Sur', CC: 'Campeche', CL: 'Coahuila', CM: 'Colima',
  CS: 'Chiapas', CH: 'Chihuahua', DF: 'Ciudad de México', DG: 'Durango', GT: 'Guanajuato', GR: 'Guerrero', HG: 'Hidalgo',
  JC: 'Jalisco', MC: 'Estado de México', MN: 'Michoacán', MS: 'Morelos', NT: 'Nayarit', NL: 'Nuevo León', OC: 'Oaxaca',
  PL: 'Puebla', QT: 'Querétaro', QR: 'Quintana Roo', SP: 'San Luis Potosí', SL: 'Sinaloa', SR: 'Sonora', TC: 'Tabasco',
  TS: 'Tamaulipas', TL: 'Tlaxcala', VZ: 'Veracruz', YN: 'Yucatán', ZS: 'Zacatecas',
};

/**
 * The birth state a CURP encodes, as the registry stores names (uppercase), or null — the same as the API's
 * `MexicanIds.CurpBirthState`, which fills it on save when the field is empty.
 */
export function curpBirthState(curp: string | null | undefined): string | null {
  const c = (curp ?? '').replace(/\s/g, '').toUpperCase();
  if (c.length !== 18) return null;
  const state = CURP_BIRTH_STATES[c.slice(11, 13)];
  return state ? state.toUpperCase() : null;
}

/**
 * What the birth-state field becomes when the CURP changes from `previous` to `next` (review round 1): null leaves it as it is.
 * The field follows the CURP while it is empty or still holds what the previous CURP filled in — a state typed by hand is never
 * replaced — and an auto-filled state the new CURP no longer gives is cleared.
 */
export function birthStateAfterCurpChange(previous: string | null | undefined, next: string | null | undefined, field: string): string | null {
  const typed = field.trim();
  const before = curpBirthState(previous);
  const auto = typed === '' || (before !== null && typed.toUpperCase() === before);
  if (!auto) return null;
  const after = curpBirthState(next);
  if (after !== null) return after === typed ? null : after;
  return typed === '' ? null : '';
}
