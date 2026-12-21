import { describe, expect, it } from 'vitest';
import type { MeDto } from '@platform/shared';
import type { CatalogsDto } from '../data/api-types';
import { CATALOGS, catalogsFor, hasPayrollGrant, reasonUse, toRequest } from './catalog-defs';
import { typesForScope } from './template-panel';

describe('catalog panels', () => {
  it('turns form values into the request body of the API', () => {
    const types = CATALOGS.find((c) => c.key === 'documentTypes')!;
    expect(
      toRequest(types, { code: ' LICENCIA ', nameEs: 'Licencia', hasExpiry: true, defaultValidityDays: '', sortOrder: '5', isActive: true }),
    ).toEqual({ code: 'LICENCIA', nameEs: 'Licencia', hasExpiry: true, defaultValidityDays: null, sortOrder: 5, scope: null, isActive: true });
  });

  it('only holidays are deleted instead of deactivated', () => {
    expect(CATALOGS.filter((c) => !c.hasActive).map((c) => c.key)).toEqual(['holidays']);
  });
});

describe('payroll catalogs (D108)', () => {
  const me = (modules: string[]) =>
    ({ role: 'administrator', grants: modules.map((module) => ({ module, clientId: null })) }) as unknown as MeDto;
  const catalogs = {
    banks: [{ id: 'b1', name: 'BBVA', speiCode: '012', supportsRegistration: null, supportsMassivePayment: false, isActive: true }],
    documentTypes: [
      { id: 't1', code: 'INE', nameEs: 'INE', hasExpiry: false, defaultValidityDays: null, sortOrder: 10, isActive: true },
      { id: 't2', code: 'CUENTA_BANCO', nameEs: 'Estado de cuenta', hasExpiry: false, defaultValidityDays: null, sortOrder: 80, isActive: true },
    ],
  } as unknown as CatalogsDto;

  it('tells payroll grants apart from the recruiting ones', () => {
    expect(hasPayrollGrant(me(['recruiting', 'recruiting_reports', 'users']))).toBe(false);
    expect(hasPayrollGrant(me(['recruiting', 'payroll_attendance']))).toBe(true);
    expect(hasPayrollGrant({ ...me(['payroll_staff']), role: 'recruiter' } as MeDto)).toBe(false);
    expect(hasPayrollGrant(null)).toBe(false);
  });

  it('shows everything to a user with a payroll grant', () => {
    expect(catalogsFor(true)).toBe(CATALOGS);
  });

  it('hides holidays, the bank-account document type and the banks’ payroll data without one', () => {
    const defs = catalogsFor(false);
    expect(defs.map((d) => d.key)).not.toContain('holidays');

    const banks = defs.find((d) => d.key === 'banks')!;
    expect(banks.columns.map((c) => c.key)).toEqual(['name']);
    expect(banks.fields.filter((f) => !f.hidden).map((f) => f.key)).toEqual(['name', 'isActive']);
    // The SPEI code stays in the form, so renaming a bank sends it back; a new bank needs it, so no «Agregar».
    expect(banks.fields.map((f) => f.key)).toContain('speiCode');
    expect(banks.canCreate).toBe(false);

    const types = defs.find((d) => d.key === 'documentTypes')!;
    expect(types.rows(catalogs).map((r) => r['code'])).toEqual(['INE']);
    expect(types.canCreate).not.toBe(false);
  });

  it('hides the internal «Clave» column but keeps it in the form, and shows who a type is asked of (PLAN D135)', () => {
    const types = CATALOGS.find((c) => c.key === 'documentTypes')!;
    expect(types.columns.map((c) => c.key)).not.toContain('code');
    expect(types.fields.map((f) => f.key)).toContain('code');
    expect(types.columns.find((c) => c.key === 'scope')!.format!({ id: 'x', scope: 'employee' })).toBe('Empleados');
  });

  it('offers a search box on Zonas', () => {
    expect(CATALOGS.filter((c) => c.searchable).map((c) => c.key)).toEqual(['zones']);
  });
});

describe('document templates (PLAN D135)', () => {
  it('offer only the types of their scope and «Ambos»', () => {
    const types = [
      { id: 'ine', scope: 'both' as const },
      { id: 'cv', scope: 'candidate' as const },
      { id: 'bank', scope: 'employee' as const },
    ];
    expect(typesForScope(types, 'candidate').map((t) => t.id)).toEqual(['ine', 'cv']);
    expect(typesForScope(types, 'employee').map((t) => t.id)).toEqual(['ine', 'bank']);
  });
});

describe('reason catalogs (PLAN D147)', () => {
  it('has one tab per list, each with its own rows and the kind as a hidden field', () => {
    const tabs = CATALOGS.filter((c) => c.path === 'reasons');
    expect(tabs.map((t) => t.label)).toEqual([
      'Motivos de No apto',
      'Motivos de Descartado',
      'Motivos de rechazo de documento',
      'Motivos de «No me interesa» (cliente)',
    ]);
    const catalogs = {
      reasons: [
        { id: '1', kind: 'not_suitable', nameEs: 'No cumple el perfil', isOther: false, isSystem: false },
        { id: '2', kind: 'discarded', nameEs: 'Vacante cubierta', isOther: false, isSystem: true },
        { id: '3', kind: 'discarded', nameEs: 'Otro', isOther: true, isSystem: true },
      ],
    } as unknown as CatalogsDto;
    const discarded = tabs[1]!;
    expect(discarded.rows(catalogs).map((r) => r['id'])).toEqual(['2', '3']);
    expect(toRequest(discarded, { kind: 'discarded', nameEs: ' No responde ', sortOrder: '2', isActive: true })).toEqual({
      kind: 'discarded',
      nameEs: 'No responde',
      sortOrder: 2,
      isActive: true,
    });
    expect(discarded.fields.find((f) => f.key === 'kind')!.hidden).toBe(true);
    expect(discarded.rows(catalogs).map(reasonUse)).toEqual(['Lo usa la plataforma', 'Pide escribir el motivo']);
  });
});
