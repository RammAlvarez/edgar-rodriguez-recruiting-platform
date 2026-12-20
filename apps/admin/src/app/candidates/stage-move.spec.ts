import { hireWarning } from './stage-move';

describe('hireWarning (PLAN D114)', () => {
  it('lists what is missing and what nobody validated yet', () => {
    expect(hireWarning(['RFC', 'NSS'], ['CURP'])).toBe(' Faltan 2 documentos obligatorios: RFC, NSS. Sin revisar: CURP.');
    expect(hireWarning(['RFC'], [])).toBe(' Faltan 1 documento obligatorio: RFC.');
    expect(hireWarning([], [])).toBe('');
  });
});
