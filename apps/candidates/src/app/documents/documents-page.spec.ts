import { hiredNote, uploadedMessage } from './documents-page';

describe('uploadedMessage (PLAN D117)', () => {
  it('promises a notice only while an application is open', () => {
    expect(uploadedMessage('INE', [{ outcome: 'in_process' }])).toBe('INE: entregado. Lo revisaremos y te avisaremos si hace falta algo.');
    expect(uploadedMessage('INE', [{ outcome: 'hired' }, { outcome: 'closed' }])).toBe('INE: entregado. Lo revisaremos.');
    expect(uploadedMessage('INE', undefined)).toBe('INE: entregado. Lo revisaremos.');
    // A paused vacante is still open: a rejection would reach the candidate (D107, D118).
    expect(uploadedMessage('INE', [{ outcome: 'paused' }])).toContain('te avisaremos');
  });
});

describe('hiredNote (UX inspection §4)', () => {
  it('tells a hire that the recruiter says what is still needed', () => {
    expect(hiredNote([{ outcome: 'hired' }])).toContain('te dirá si aún hace falta alguno');
    expect(hiredNote([{ outcome: 'hired' }, { outcome: 'in_process' }])).toBeNull();
    expect(hiredNote(undefined)).toBeNull();
  });
});
