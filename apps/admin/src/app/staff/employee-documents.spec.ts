import { checklistPercent } from '@platform/ui/document-checklist';

describe('Personal → Documentos (PLAN D123, review round 1)', () => {
  it('draws the delivered-or-validated figure, the same as the Personal list; Reclutamiento keeps the validated one', () => {
    const list = { completeness: '33.33', deliveredCompleteness: '66.67' };
    expect(checklistPercent(list, 'delivered')).toBeCloseTo(66.67);
    expect(checklistPercent(list, 'validated')).toBeCloseTo(33.33);
  });
});
