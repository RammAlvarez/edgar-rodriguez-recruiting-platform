import { closeRemainingBody, closeRemainingToast, startDue } from './start-check';

describe('startDue (PLAN D150)', () => {
  const hire = { stage: 'hired' as const, hiredAt: '2027-01-06', startConfirmedAt: null, openingStatus: 'filled' as const };

  it('asks once the fecha de ingreso arrived and nothing was recorded', () => {
    expect(startDue(hire, '2027-01-05')).toBe(false);
    expect(startDue(hire, '2027-01-06')).toBe(true);
    expect(startDue({ ...hire, startConfirmedAt: new Date() }, '2027-01-07')).toBe(false);
    expect(startDue({ ...hire, openingStatus: 'cancelled' }, '2027-01-07')).toBe(false);
    // Review round 2: a paused vacante asks nothing, as on the server.
    expect(startDue({ ...hire, openingStatus: 'paused' }, '2027-01-07')).toBe(false);
    expect(startDue({ ...hire, stage: 'discarded' }, '2027-01-07')).toBe(false);
  });
});

describe('«Cerrar a los demás» copy (PLAN D150)', () => {
  it('says what happens and how many', () => {
    expect(closeRemainingBody(1)).toMatch(/^1 candidato sigue en proceso\. Pasarán a Descartado con el motivo «Vacante cubierta»/);
    expect(closeRemainingBody(3)).toMatch(/^3 candidatos siguen/);
    expect(closeRemainingToast(2, 2)).toBe('Se cerraron 2 postulaciones. Se enviaron 2 correos de cierre.');
    expect(closeRemainingToast(1, 0)).toBe('Se cerró 1 postulación.');
  });
});
