import { hireDocumentWarning } from './recruiting-repositories';

type Item = Parameters<typeof hireDocumentWarning>[0]['items'][number];

const item = (nameEs: string, isRequired: boolean, status: string | null, inTemplate = true) =>
  ({ nameEs, inTemplate, isRequired, current: status ? { status } : null }) as unknown as Item;

describe('hireDocumentWarning (PLAN D114)', () => {
  it('names the required documents missing (none, rejected, expired) and those delivered but not validated', () => {
    const items = [
      item('INE', true, 'validated'),
      item('CURP', true, 'delivered'),
      item('RFC', true, null),
      item('NSS', true, 'rejected'),
      item('Comprobante', true, 'expired'),
      item('CV', false, null),
      item('Extra', true, null, false),
    ];
    expect(hireDocumentWarning({ items })).toEqual({
      missing: ['RFC', 'NSS', 'Comprobante'],
      unreviewed: ['CURP'],
    });
  });

  it('is empty when everything required is validated', () => {
    expect(
      hireDocumentWarning({ items: [item('INE', true, 'validated'), item('CV', false, null)] }),
    ).toEqual({ missing: [], unreviewed: [] });
  });
});
