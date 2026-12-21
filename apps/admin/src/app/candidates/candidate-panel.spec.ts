import { captureToast, matchedText, prefillFromSearch, salaryText } from './candidate-panel';

describe('«Nuevo candidato»', () => {
  it('says who was added in neutral words, and where the email went (audit A-14, PLAN D134)', () => {
    expect(captureToast({ displayName: 'Sofía Garza Leal', openingName: 'HEB – Cajero', emailedTo: null })).toBe(
      'Se agregó a Sofía Garza Leal a HEB – Cajero.',
    );
    expect(captureToast({ displayName: 'Sofía Garza Leal', openingName: 'HEB – Cajero', emailedTo: 'sofia@example.test' })).toBe(
      'Se agregó a Sofía Garza Leal a HEB – Cajero. Le enviamos un correo a sofia@example.test con su acceso a Mi postulación.',
    );
  });

  it('names what matched an existing person (PLAN D131)', () => {
    expect(matchedText({ matchedOn: ['curp'] })).toBe('esa CURP');
    expect(matchedText({ matchedOn: ['phone', 'email'] })).toBe('ese celular y ese correo');
    expect(matchedText({ matchedOn: ['curp', 'rfc', 'phone'] })).toBe('esa CURP, ese RFC y ese celular');
  });

  it('prefills the sueldo ofrecido from the vacante', () => {
    expect(salaryText('9800.00')).toBe('9800.00');
    expect(salaryText(null)).toBe('');
  });
});

describe('prefillFromSearch (UX inspection R5)', () => {
  it('carries names, a CURP or a celular from the search to the capture', () => {
    expect(prefillFromSearch('Juan Carlos Pérez García')).toMatchObject({
      firstNames: 'Juan Carlos',
      lastNamePaternal: 'Pérez',
      lastNameMaternal: 'García',
    });
    expect(prefillFromSearch('Ana López')).toMatchObject({ firstNames: 'Ana', lastNamePaternal: 'López', lastNameMaternal: '' });
    expect(prefillFromSearch('81 1234-5602')).toMatchObject({ mobilePhone: '8112345602', firstNames: '' });
    expect(prefillFromSearch('pega800101hnlrrn09')).toMatchObject({ curp: 'PEGA800101HNLRRN09' });
  });
});
