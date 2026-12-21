import { describe, expect, it } from 'vitest';
import { interviewLine, interviewWhen, isPast, myDaySummary, MY_DAY_EMPTY, stageAge, startLine } from './my-day';

describe('Mi día helpers (PLAN D142)', () => {
  // Monday 4 January 2027, 9:00 in Monterrey.
  const now = new Date('2027-01-04T15:00:00Z');

  it('says when an interview is in Monterrey time', () => {
    expect(interviewWhen('2027-01-04T21:00:00Z', now)).toBe('Hoy 15:00');
    expect(interviewWhen('2027-01-05T16:00:00Z', now)).toBe('Mañana 10:00');
    expect(interviewWhen('2027-01-01T16:00:00Z', now)).toBe('1/1 10:00');
  });

  it('knows a past interview of today waits for its result', () => {
    expect(isPast('2027-01-04T14:00:00Z', now)).toBe(true);
    expect(isPast('2027-01-04T21:00:00Z', now)).toBe(false);
  });

  it('shows the stage age as on the cards', () => {
    expect(stageAge(6)).toBe('en esta etapa 6 d');
    expect(stageAge(0)).toBe('en esta etapa < 1 d');
    expect(stageAge(null)).toBe('');
  });

  it('sums up the day, or says there is nothing pending', () => {
    expect(myDaySummary({ interviews: 2, awaiting: 0, documents: 1, comments: 1, stalled: 3, authorization: 0 })).toBe(
      'Pendientes: 2 entrevistas · 1 con documentos por revisar · 1 comentario del cliente · 3 detenidos.',
    );
    expect(myDaySummary({ starts: 1, interviews: 0, awaiting: 0, documents: 0, comments: 0, stalled: 0, authorization: 0 })).toBe(
      'Pendientes: 1 ingreso por confirmar.',
    );
    expect(startLine('2027-01-04')).toBe('Fecha de ingreso: lunes 4/1');
    expect(myDaySummary({ interviews: 0, awaiting: 0, documents: 0, comments: 0, stalled: 0, authorization: 0 })).toBe(
      'Todo al día. Revisa tus vacantes para capturar más candidatos.',
    );
    expect(MY_DAY_EMPTY.stalled(5)).toBe('Todos tus candidatos en proceso cambiaron de etapa en los últimos 5 días.');
    // PLAN D145: the client's answers from the portal.
    expect(myDaySummary({ interviews: 0, awaiting: 0, documents: 0, comments: 0, responses: 2, stalled: 0, authorization: 0 })).toBe(
      'Pendientes: 2 respuestas del cliente.',
    );
  });
});

describe('interviewLine (UX inspection R26)', () => {
  it('names the interviewer only when it is someone else, and the place only when there is one', () => {
    const i = { openingName: 'HEB – Cajero', location: null, interviewer: 'Karla Mendoza Ríos' };
    expect(interviewLine(i, 'Karla Mendoza Ríos')).toBe('HEB – Cajero');
    expect(interviewLine({ ...i, location: 'Sucursal Cumbres' }, 'Diego Cantú')).toBe('HEB – Cajero · Sucursal Cumbres · Karla Mendoza Ríos');
    expect(interviewLine({ ...i, interviewer: null }, 'Karla Mendoza Ríos')).toBe('HEB – Cajero · Sin entrevistador');
  });
});
