import { describe, expect, it } from 'vitest';
import { clashMessage, interviewerLabel, interviewerOptions, resultAllowed, scheduledFrom, timeOptions } from './interview-panel';

describe('clashMessage (PLAN D120)', () => {
  it('names the person, the other interview in Monterrey time and its vacante', () => {
    expect(
      clashMessage('Diana López', { scheduledAt: new Date('2026-12-22T16:00:00Z'), openingName: 'HEB – Cajero', recruiterName: null }),
    ).toBe('Ojo: Diana López ya tiene una entrevista el 22/12/2026 10:00 (HEB – Cajero).');
  });

  it('names the other recruiter, not the vacante, when the vacante is outside the caller’s scope (PLAN D124)', () => {
    expect(
      clashMessage('Diana López', { scheduledAt: new Date('2026-12-22T16:00:00Z'), openingName: null, recruiterName: 'Paola Ruiz' }),
    ).toBe('Ojo: Diana López ya tiene una entrevista el 22/12/2026 10:00 con otra persona del equipo (Paola Ruiz).');
    expect(clashMessage('Diana López', { scheduledAt: new Date('2026-12-22T16:00:00Z'), openingName: null, recruiterName: null })).toBe(
      'Ojo: Diana López ya tiene una entrevista el 22/12/2026 10:00 con otra vacante.',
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

describe('resultAllowed (PLAN D142)', () => {
  const now = new Date('2027-01-05T16:00:00Z');

  it('allows Asistió and No se presentó only once the time has passed', () => {
    expect(resultAllowed('attended', new Date('2027-01-05T17:00:00Z'), now)).toBe(false);
    expect(resultAllowed('no_show', new Date('2027-01-05T17:00:00Z'), now)).toBe(false);
    expect(resultAllowed('attended', new Date('2027-01-05T15:59:00Z'), now)).toBe(true);
    expect(resultAllowed('attended', null, now)).toBe(false);
  });

  it('always allows Pendiente and Cancelada', () => {
    expect(resultAllowed('pending', new Date('2027-02-01T00:00:00Z'), now)).toBe(true);
    expect(resultAllowed('cancelled', new Date('2027-02-01T00:00:00Z'), now)).toBe(true);
  });
});

describe('interviewerLabel (PLAN D142)', () => {
  it('says «Con el cliente», with the contact when there is one', () => {
    expect(interviewerLabel({ withClient: true, clientContactName: 'Gabriela Villarreal', interviewerName: null })).toBe(
      'Con el cliente · Gabriela Villarreal',
    );
    expect(interviewerLabel({ withClient: true, clientContactName: null, interviewerName: null })).toBe('Con el cliente');
    expect(interviewerLabel({ withClient: false, clientContactName: null, interviewerName: 'Mónica Soto' })).toBe('Mónica Soto');
    expect(interviewerLabel({ withClient: false, clientContactName: null, interviewerName: null })).toBe('Sin entrevistador');
  });
});

describe('fecha y hora (UX inspection T4)', () => {
  it('offers every half hour and keeps a stored time off the list', () => {
    const list = timeOptions();
    expect(list[0]).toBe('07:00');
    expect(list.at(-1)).toBe('21:30');
    expect(list).toHaveLength(30);
    expect(timeOptions('10:15')).toContain('10:15');
  });

  it('joins the date and the hour, and refuses an incomplete one', () => {
    expect(scheduledFrom('2026-12-21', '10:30')?.getHours()).toBe(10);
    expect(scheduledFrom('2026-12-21', null)).toBeNull();
    expect(scheduledFrom('202612-21', '10:30')).toBeNull();
  });
});
