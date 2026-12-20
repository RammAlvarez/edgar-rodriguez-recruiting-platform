import { describe, expect, it } from 'vitest';
import { hasWork, workloadText } from './handover-dialog';

describe('workloadText (PLAN D122)', () => {
  it('names only what she carries, in the dialog’s words', () => {
    expect(
      workloadText({
        leadOpenings: 2,
        supportOpenings: 1,
        openCandidates: 5,
        pendingInterviews: 0,
      }),
    ).toBe('Lidera 2 vacantes, apoya 1 y tiene 5 candidatos en proceso.');
    expect(
      workloadText({
        leadOpenings: 1,
        supportOpenings: 0,
        openCandidates: 1,
        pendingInterviews: 0,
      }),
    ).toBe('Lidera 1 vacante y tiene 1 candidato en proceso.');
    expect(
      workloadText({
        leadOpenings: 0,
        supportOpenings: 2,
        openCandidates: 0,
        pendingInterviews: 0,
      }),
    ).toBe('Apoya 2 vacantes.');
  });

  it('names her pending interviews, with «tiene» said once', () => {
    expect(
      workloadText({
        leadOpenings: 1,
        supportOpenings: 0,
        openCandidates: 3,
        pendingInterviews: 2,
      }),
    ).toBe('Lidera 1 vacante, tiene 3 candidatos en proceso y 2 entrevistas pendientes.');
    expect(
      workloadText({
        leadOpenings: 0,
        supportOpenings: 0,
        openCandidates: 0,
        pendingInterviews: 1,
      }),
    ).toBe('Tiene 1 entrevista pendiente.');
  });

  it('says nothing, and asks for nobody, when there is no work', () => {
    const none = { leadOpenings: 0, supportOpenings: 0, openCandidates: 0, pendingInterviews: 0 };
    expect(workloadText(none)).toBe('');
    expect(hasWork(none)).toBe(false);
    expect(hasWork({ ...none, openCandidates: 1 })).toBe(true);
    expect(hasWork({ ...none, pendingInterviews: 1 })).toBe(true);
  });
});
