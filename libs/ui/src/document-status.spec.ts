import { describe, expect, it } from 'vitest';
import { documentStatusLabel, officialProofNote, plural, requiredDocuments } from './document-status';

const item = (nameEs: string, isRequired: boolean, status: string | null, inTemplate = true) =>
  ({ nameEs, isRequired, inTemplate, current: status ? { status } : null }) as Parameters<typeof requiredDocuments>[0][number];

describe('requiredDocuments (PLAN D114)', () => {
  const items = [
    item('INE', true, 'validated'),
    item('CURP', true, 'delivered'),
    item('RFC', true, null),
    item('NSS', true, 'rejected'),
    item('Comprobante', true, 'expired'),
    item('CV', false, 'delivered'),
    item('Extra', true, null, false),
  ];

  it('counts delivered and validated apart, and an expired document as missing', () => {
    const r = requiredDocuments(items);
    expect([r.required, r.delivered, r.validated]).toEqual([5, 2, 1]);
    expect(r.missing).toEqual(['RFC', 'NSS', 'Comprobante']);
    expect(r.unreviewed).toEqual(['CURP']);
  });
});

describe('documentStatusLabel', () => {
  it('says «En revisión» to the candidate and «Entregado» to staff; «Vencido» to both', () => {
    expect(documentStatusLabel('delivered', 'candidate').label).toBe('En revisión');
    expect(documentStatusLabel('delivered', 'staff').label).toBe('Entregado');
    expect(documentStatusLabel('expired', 'candidate')).toEqual({ label: 'Vencido', tone: 'negative' });
    expect(documentStatusLabel(null, 'staff').label).toBe('Pendiente');
  });

  it('pluralizes counts', () => {
    expect(plural(1, 'validado')).toBe('1 validado');
    expect(plural(4, 'entregado')).toBe('4 entregados');
  });
});

describe('officialProofNote (PLAN D125)', () => {
  it('reminds that the typed CURP or NSS is not the document, until it is validated', () => {
    expect(officialProofNote('CURP', null, 'candidate')).toBe('Aunque ya escribiste la CURP en Mi perfil, sube el documento oficial.');
    expect(officialProofNote('NSS', 'delivered', 'staff')).toBe('El NSS capturado no sustituye el documento oficial.');
    expect(officialProofNote('NSS', 'validated', 'staff')).toBeNull();
    expect(officialProofNote('INE', null, 'candidate')).toBeNull();
  });
});
