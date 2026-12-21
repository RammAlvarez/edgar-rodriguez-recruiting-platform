import { describe, expect, it } from 'vitest';
import { candidatesEmpty, newCandidateBlocked, openingsEmpty } from './empty-states';

describe('empty states (audit E-13)', () => {
  it('give the next step when nothing is filtered', () => {
    expect(openingsEmpty(true, false, null)).toBe('Aún no tienes vacantes. Un administrador te las asigna; te llegará un aviso.');
    expect(openingsEmpty(true, false, 'Maximiliano Ríos')).toBe('Maximiliano Ríos aún no tiene vacantes asignadas.');
    expect(openingsEmpty(true, true, null)).toBe('Sin vacantes con estos filtros.');
    expect(candidatesEmpty(true, false, null)).toContain('Cuando tengas una vacante asignada');
    expect(candidatesEmpty(false, true, null)).toBe('Sin candidatos con estos filtros.');
  });

  it('disable «Nuevo candidato» only once the options say there is no vacante', () => {
    expect(newCandidateBlocked(0)).toContain('No hay vacantes abiertas');
    expect(newCandidateBlocked(null)).toBeNull();
    expect(newCandidateBlocked(2)).toBeNull();
  });
});
