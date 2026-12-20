import { describe, expect, it } from 'vitest';
import { clashMessage, interviewerOptions } from './interview-panel';

describe('clashMessage (PLAN D120)', () => {
  it('names the person, the other interview in Monterrey time and its vacante', () => {
    expect(clashMessage('Diana López', { scheduledAt: new Date('2026-12-22T16:00:00Z'), openingName: 'HEB – Cajero' })).toBe(
      'Ojo: Diana López ya tiene una entrevista el 22/12/2026 10:00 (HEB – Cajero).',
    );
  });
});

describe('interviewerOptions (PLAN D122)', () => {
  const team = [{ id: 'm', displayName: 'Mónica Soto', role: 'recruiter' as const }];

  it('keeps a deactivated entrevistador as an «(inactivo)» option so saving sends her back', () => {
    expect(interviewerOptions(team, { interviewerId: 'l', interviewerName: 'Laura Treviño' })).toEqual([
      { id: 'm', label: 'Mónica Soto' },
      { id: 'l', label: 'Laura Treviño (inactivo)' },
    ]);
  });

  it('adds nothing for an active one, a new interview, or before the team has loaded', () => {
    expect(interviewerOptions(team, { interviewerId: 'm', interviewerName: 'Mónica Soto' })).toEqual([{ id: 'm', label: 'Mónica Soto' }]);
    expect(interviewerOptions(team, null)).toEqual([{ id: 'm', label: 'Mónica Soto' }]);
    expect(interviewerOptions(undefined, { interviewerId: 'l', interviewerName: 'Laura Treviño' })).toEqual([]);
  });
});
