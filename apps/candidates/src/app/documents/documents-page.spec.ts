import { uploadedMessage } from './documents-page';

describe('uploadedMessage (PLAN D117)', () => {
  it('promises a notice only while an application is open', () => {
    expect(uploadedMessage('INE', [{ outcome: 'in_process' }])).toBe('INE: entregado. Lo revisaremos y te avisaremos si hace falta algo.');
    expect(uploadedMessage('INE', [{ outcome: 'hired' }, { outcome: 'closed' }])).toBe('INE: entregado. Lo revisaremos.');
    expect(uploadedMessage('INE', undefined)).toBe('INE: entregado. Lo revisaremos.');
  });
});
