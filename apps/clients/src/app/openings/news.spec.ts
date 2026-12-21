import { describe, expect, it } from 'vitest';
import { commentSentToast, emptyThreadText, interviewLabel, missingDocumentsText, newsBadges, openForText } from './news';

describe('portal news (PLAN D146, audit C-2, C-7)', () => {
  it('counts what is new on a card', () => {
    expect(newsBadges({ newCandidates: 2, newReplies: 1 })).toEqual([
      '2 candidatos sin revisar',
      '1 mensaje nuevo',
    ]);
    expect(newsBadges({ newCandidates: '1', newReplies: 0 })).toEqual(['1 candidato sin revisar']);
    expect(newsBadges({})).toEqual([]);
  });

  it('names the responsable after a comment and in the empty thread', () => {
    expect(commentSentToast('Mónica Soto')).toBe('Enviado a Mónica Soto.');
    expect(commentSentToast(null)).toBe('Enviado al equipo de reclutamiento.');
    expect(emptyThreadText('Mónica Soto')).toBe(
      'Aún no hay comentarios. Escribe aquí a Mónica Soto, responsable de la vacante.',
    );
    expect(emptyThreadText(undefined)).toContain('equipo de reclutamiento');
  });
});

describe('missingDocumentsText (PLAN D150, audit C-5)', () => {
  it('names what a hire still has to deliver', () => {
    expect(missingDocumentsText(['INE', 'CURP'])).toBe('Falta entregar: INE, CURP.');
    expect(missingDocumentsText([])).toBeNull();
    expect(missingDocumentsText(undefined)).toBeNull();
  });
});

describe('portal wording (PLAN D156, UX inspection CL4, CL5)', () => {
  it('says how long a covered vacante took', () => {
    expect(openForText('filled', '5 días')).toBe('Cubierta en 5 días');
    expect(openForText('open', '5 días')).toBe('5 días abierta');
  });

  it('tells a past interview from a coming one', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    expect(interviewLabel('2026-12-19T15:00:00Z', now)).toBe('Entrevistado por el reclutador el');
    expect(interviewLabel('2026-12-21T15:00:00Z', now)).toBe('Entrevista con el reclutador:');
  });
});
