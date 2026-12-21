import { checklistTitle, noUploadNote, replaceWarning, uploadedMessage } from './documents-page';

describe('uploadedMessage (PLAN D117)', () => {
  it('promises a notice only while an application is open', () => {
    expect(uploadedMessage('INE', [{ outcome: 'in_process' }])).toBe('INE: entregado. Lo revisaremos y te avisaremos si hace falta algo.');
    expect(uploadedMessage('INE', [{ outcome: 'hired' }, { outcome: 'closed' }])).toBe('INE: entregado. Lo revisaremos.');
    expect(uploadedMessage('INE', undefined)).toBe('INE: entregado. Lo revisaremos.');
    // A paused vacante is still open: a rejection would reach the candidate (D107, D118).
    expect(uploadedMessage('INE', [{ outcome: 'paused' }])).toContain('te avisaremos');
  });
});

describe('noUploadNote (PLAN D151)', () => {
  it('says why there is nothing to upload, and nothing while a process is open', () => {
    expect(noUploadNote({ canUpload: false, hired: true })).toBe('Ya te contrataron. Tu reclutador te dirá si aún hace falta alguno.');
    expect(noUploadNote({ canUpload: false, hired: false })).toBe('No necesitas subir documentos por ahora: no tienes un proceso abierto.');
    expect(noUploadNote({ canUpload: true, hired: false })).toBeNull();
    expect(noUploadNote(undefined)).toBeNull();
  });
});

describe('checklistTitle (PLAN D151, audit A-9)', () => {
  it('names the vacantes a checklist is for', () => {
    expect(checklistTitle({ openingNames: ['HEB – Cajero'] })).toBe('Para HEB – Cajero');
    expect(checklistTitle({ openingNames: ['A', 'B', 'C'] })).toBe('Para A, B y C');
    expect(checklistTitle({ openingNames: [] })).toBeNull();
  });
});

describe('replaceWarning', () => {
  const item = (status: string | null) => ({
    nameEs: 'CURP',
    current: status === null ? null : ({ status, originalFilename: 'curp.pdf' } as never),
  });

  it('asks before replacing a file already sent', () => {
    expect(replaceWarning(item('delivered'))?.body).toBe('Ya enviaste un archivo (curp.pdf). ¿Seguro que quieres reemplazarlo?');
    expect(replaceWarning(item('validated'))?.body).toContain('Ya validamos');
  });

  it('does not ask when nothing was sent or another one was requested', () => {
    expect(replaceWarning(item(null))).toBeNull();
    expect(replaceWarning(item('rejected'))).toBeNull();
    expect(replaceWarning(item('expired'))).toBeNull();
  });
});
