/** RENAPO's state codes, positions 12–13 of the CURP (PLAN D136); «NE» is born abroad. */
export const CURP_BIRTH_STATES: Readonly<Record<string, string>> = {
  AS: 'Aguascalientes', BC: 'Baja California', BS: 'Baja California Sur', CC: 'Campeche', CL: 'Coahuila', CM: 'Colima',
  CS: 'Chiapas', CH: 'Chihuahua', DF: 'Ciudad de México', DG: 'Durango', GT: 'Guanajuato', GR: 'Guerrero', HG: 'Hidalgo',
  JC: 'Jalisco', MC: 'Estado de México', MN: 'Michoacán', MS: 'Morelos', NT: 'Nayarit', NL: 'Nuevo León', OC: 'Oaxaca',
  PL: 'Puebla', QT: 'Querétaro', QR: 'Quintana Roo', SP: 'San Luis Potosí', SL: 'Sinaloa', SR: 'Sonora', TC: 'Tabasco',
  TS: 'Tamaulipas', TL: 'Tlaxcala', VZ: 'Veracruz', YN: 'Yucatán', ZS: 'Zacatecas', NE: 'Nacido en el extranjero',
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
