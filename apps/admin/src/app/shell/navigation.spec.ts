import type { MeDto, MeRole, PermissionModule } from '@platform/shared';
import { describe, expect, it } from 'vitest';
import { homePath, isWorkspacePath, visibleNavigation } from './navigation';

const me = (role: MeRole, grants: PermissionModule[] = []): MeDto => ({
  id: '00000000-0000-0000-0000-000000000001',
  displayName: 'Prueba',
  email: 'p@example.test',
  role,
  clientId: null,
  mfaRequired: false,
  mfaEnabled: false,
  mfaVerified: false,
  unansweredCommentsDigest: false,
  grants: grants.map((module) => ({ module, clientId: null })),
  actingFor: null,
  personId: null,
});

const paths = (m: MeDto) => visibleNavigation(m).flatMap((s) => s.items.map((i) => i.path));

describe('admin navigation', () => {
  it('shows the owner every section, including both report screens', () => {
    const owner = me('administrator', [
      'recruiting',
      'recruiting_reports',
      'payroll_prepayroll',
      'payroll_attendance',
      'payroll_incidents',
      'payroll_staff',
      'payroll_payment_files',
      'payroll_card_requests',
      'users',
    ]);
    expect(paths(owner)).toEqual([
      'inicio',
      'vacantes',
      'candidatos',
      'reclutadores',
      'clientes',
      'reportes',
      'personal',
      'calendario',
      'asistencia',
      'incidencias',
      'prenomina',
      'clientes-nomina',
      'reportes-nomina',
      'usuarios',
      'catalogos',
    ]);
  });

  it('hides Reportes from an administrator without the grant (SPEC D5)', () => {
    expect(paths(me('administrator', ['users']))).not.toContain('reportes');
  });

  // PLAN P5 (a) / D69: SPEC D19's field supervisor is an Administrador with only Asistencia and sees nothing else.
  it('shows a supervisor with only Asistencia the attendance screens and nothing of recruiting', () => {
    const supervisor = me('administrator', ['payroll_attendance']);
    expect(paths(supervisor)).toEqual(['calendario', 'asistencia']);
    expect(homePath(supervisor)).toBe('calendario');
  });

  it('shows Reclutamiento, Inicio and Catálogos only with the recruiting grant', () => {
    expect(paths(me('administrator', ['recruiting']))).toEqual([
      'inicio',
      'vacantes',
      'candidatos',
      'reclutadores',
      'clientes',
      'catalogos',
    ]);
  });

  it('shows an administrator covering a recruiter exactly the recruiter workspace (SPEC §4.4)', () => {
    const owner = me('administrator', ['recruiting', 'users']);
    const covering = visibleNavigation(owner, true).flatMap((s) => s.items.map((i) => i.path));
    expect(covering).toEqual(['mi-dia', 'mis-vacantes', 'mis-candidatos']);
    expect(homePath(owner, true)).toBe('mi-dia');
  });

  it('shows a recruiter only their workspace', () => {
    const recruiter = me('recruiter');
    expect(paths(recruiter)).toEqual(['mi-dia', 'mis-vacantes', 'mis-candidatos']);
    // PLAN D142: «Mi día» is the recruiter's start screen; an Administrador keeps «Inicio».
    expect(homePath(recruiter)).toBe('mi-dia');
  });

  it('has no home for a Cliente user, who is sent to "sin acceso" instead of looping', () => {
    expect(paths(me('client'))).toEqual([]);
    expect(homePath(me('client'))).toBeNull();
    expect(homePath(me('candidate'))).toBeNull();
  });

  it('never shows a section header with nothing under it', () => {
    for (const user of [
      me('recruiter'),
      me('administrator', ['users']),
      me('administrator', ['payroll_attendance']),
      me('client'),
    ]) {
      for (const section of visibleNavigation(user))
        expect(section.items.length).toBeGreaterThan(0);
    }
    expect(
      visibleNavigation(me('administrator', ['payroll_attendance'])).map((s) => s.label),
    ).toHaveLength(1);
    expect(visibleNavigation(me('client'))).toEqual([]);
  });
});

describe('isWorkspacePath (PLAN D142)', () => {
  it('counts «Mi día» with «Mis vacantes» and «Mis candidatos»', () => {
    expect(['mi-dia', 'mis-vacantes', 'mis-candidatos', 'inicio', 'vacantes'].map(isWorkspacePath)).toEqual([true, true, true, false, false]);
  });
});
