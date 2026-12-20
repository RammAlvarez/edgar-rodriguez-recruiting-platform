import { hireWarning, pendingAuthorization, TRANSFER_WARNING, transferWarning } from './stage-move';

describe('hireWarning (PLAN D114)', () => {
  it('lists what is missing and what nobody validated yet', () => {
    expect(hireWarning(['RFC', 'NSS'], ['CURP'])).toBe(' Faltan 2 documentos obligatorios: RFC, NSS. Sin revisar: CURP.');
    expect(hireWarning(['RFC'], [])).toBe(' Faltan 1 documento obligatorio: RFC.');
    expect(hireWarning([], [])).toBe('');
  });
});

describe('transfer consent (PLAN D129)', () => {
  it('warns on a move to Apto or Contratado without the consent, never otherwise', () => {
    expect(transferWarning('suitable', false)).toBe(TRANSFER_WARNING);
    expect(transferWarning('hired', false)).toBe(TRANSFER_WARNING);
    expect(transferWarning('suitable', true)).toBeNull();
    expect(transferWarning('interview', false)).toBeNull();
    expect(transferWarning('suitable', undefined)).toBeNull();
    expect(TRANSFER_WARNING).toBe('El candidato aún no autoriza compartir sus datos con el cliente; verá solo sus iniciales.');
  });

  it('shows the chip at Apto or later while the consent is missing', () => {
    expect(pendingAuthorization({ stage: 'suitable', clientTransferAuthorized: false })).toBe(true);
    expect(pendingAuthorization({ stage: 'hired', clientTransferAuthorized: false })).toBe(true);
    expect(pendingAuthorization({ stage: 'suitable', clientTransferAuthorized: true })).toBe(false);
    expect(pendingAuthorization({ stage: 'interview', clientTransferAuthorized: false })).toBe(false);
  });
});
