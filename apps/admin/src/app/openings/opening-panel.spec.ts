import type { OpeningDetailDto } from '../data/api-types';
import { copyDraft, defaultBenefits } from './opening-panel';

describe('«Duplicar vacante» (PLAN D133)', () => {
  it('prefills everything, requested today and hidden from the client portal', () => {
    const o = { id: 'a', positionName: 'Cajero', requestedAt: '2026-09-01', visibleToClient: true, leadRecruiterId: 'm' } as OpeningDetailDto;
    const draft = copyDraft(o, '2026-12-20');
    expect(draft.requestedAt).toBe('2026-12-20');
    expect(draft.visibleToClient).toBe(false);
    expect(draft.positionName).toBe('Cajero');
    expect(draft.leadRecruiterId).toBe('m');
  });
});

describe('default benefits (audit A-4)', () => {
  it('preselects the active «Predeterminada» benefits only', () => {
    expect(
      defaultBenefits([
        { nameEs: 'IMSS', isDefault: true, isActive: true },
        { nameEs: 'Vales', isDefault: false, isActive: true },
        { nameEs: 'Viejo', isDefault: true, isActive: false },
      ]),
    ).toEqual(['IMSS']);
  });
});
