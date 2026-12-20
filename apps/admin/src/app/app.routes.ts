import { inject, type Type } from '@angular/core';
import { type CanActivateFn, Router, type Routes, UrlTree } from '@angular/router';
import { isObservable, map } from 'rxjs';
import type { MeRole, PermissionModule } from '@platform/shared';
import { accessGuard, signedInGuard, signedOutGuard } from '@platform/ui/guards';
import { sidePanelGuard } from '@platform/ui/panel-guard';
import { Flash, NO_ACCESS } from '@platform/ui/flash';
import { Session } from '@platform/ui/session';
import { mfaGuard } from './security/mfa-guard';
import { CoverMode } from './shell/cover-mode';
import { ALL_NAV_ITEMS, homePath, isWorkspacePath } from './shell/navigation';

/** Screens delivered so far (S11); the other sections keep the «próxima entrega» placeholder. */
const SCREENS: Record<string, () => Promise<Type<unknown>>> = {
  inicio: () => import('./dashboard/dashboard-page').then((m) => m.DashboardPage),
  'mi-dia': () => import('./my-day/my-day-page').then((m) => m.MyDayPage),
  vacantes: () => import('./openings/openings-page').then((m) => m.OpeningsPage),
  'mis-vacantes': () => import('./openings/openings-page').then((m) => m.OpeningsPage),
  candidatos: () => import('./candidates/candidates-page').then((m) => m.CandidatesPage),
  'mis-candidatos': () => import('./candidates/candidates-page').then((m) => m.CandidatesPage),
  reclutadores: () => import('./recruiters/recruiters-page').then((m) => m.RecruitersPage),
  usuarios: () => import('./users/users-page').then((m) => m.UsersPage),
  clientes: () => import('./clients/clients-page').then((m) => m.ClientsPage),
  'clientes-nomina': () => import('./clients/payroll-clients-page').then((m) => m.PayrollClientsPage),
  catalogos: () => import('./catalogs/catalogs-page').then((m) => m.CatalogsPage),
  reportes: () => import('./reports/reports-page').then((m) => m.ReportsPage),
  personal: () => import('./staff/personal-page').then((m) => m.PersonalPage),
  calendario: () => import('./staff/calendar-page').then((m) => m.CalendarPage),
  asistencia: () => import('./staff/attendance-page').then((m) => m.AttendancePage),
  incidencias: () => import('./prepayroll/incidents-page').then((m) => m.IncidentsPage),
  prenomina: () => import('./prepayroll/prepayroll-page').then((m) => m.PrepayrollPage),
  'reportes-nomina': () => import('./payroll-reports/payroll-reports-page').then((m) => m.PayrollReportsPage),
};

/** Every screen of the shell gets the side-panel guard (PLAN D137). */
const withPanelGuard = (children: Routes): Routes => children.map((r) => ({ ...r, canDeactivate: [sidePanelGuard] }));

const navItem = (path: string) => ALL_NAV_ITEMS.find((i) => i.path === path)!;

const homeRedirect: CanActivateFn = () => {
  const me = inject(Session).me();
  const home = me ? homePath(me, !!inject(CoverMode).active()) : null;
  return inject(Router).createUrlTree([home ?? (me ? '/sin-acceso' : '/entrar')]);
};

/**
 * A screen of the other staff role (a Reclutador typing /vacantes) goes back home instead of «Sin acceso», which is for
 * people this app does not serve at all (a Cliente user or a candidate).
 */
const staffGuard =
  (roles: readonly MeRole[], grant?: PermissionModule): CanActivateFn =>
  (route, state) => {
    const me = inject(Session).me();
    const router = inject(Router);
    const flash = inject(Flash);
    // Audit R-24 (PLAN D137): going home says why instead of redirecting in silence.
    if (me && (me.role === 'administrator' || me.role === 'recruiter') && !roles.includes(me.role)) {
      flash.show(NO_ACCESS);
      return router.createUrlTree(['/']);
    }
    const answer = accessGuard(roles, grant)(route, state);
    return isObservable(answer)
      ? answer.pipe(
          map((r) => {
            if (r instanceof UrlTree && router.serializeUrl(r) === '/') flash.show(NO_ACCESS);
            return r;
          }),
        )
      : answer;
  };

/** «Mi día» / «Mis vacantes» / «Mis candidatos»: a Reclutador, or an Administrador covering one (SPEC §4.4). */
const workspaceGuard: CanActivateFn = () => {
  const me = inject(Session).me();
  if (me?.role === 'recruiter' || (me?.role === 'administrator' && inject(CoverMode).active())) return true;
  if (me) inject(Flash).show(NO_ACCESS);
  return inject(Router).createUrlTree([me ? '/' : '/entrar']);
};

export const routes: Routes = [
  { path: 'entrar', loadComponent: () => import('./sign-in/sign-in').then((m) => m.SignIn), canActivate: [signedOutGuard], title: 'Entrar' },
  // The staff invitation's link (PLAN D113): open to anyone, the one-time code is the proof.
  {
    path: 'entrar/contrasena',
    loadComponent: () => import('./sign-in/set-password').then((m) => m.SetPassword),
    title: 'Define tu contraseña',
  },
  { path: 'sin-acceso', loadComponent: () => import('@platform/ui/status-pages').then((m) => m.NoAccessPage), title: 'Sin acceso' },
  {
    path: 'verificacion',
    loadComponent: () => import('./security/mfa-page').then((m) => m.MfaPage),
    canActivate: [signedInGuard],
    title: 'Verificación en dos pasos',
  },
  {
    path: '',
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    canActivate: [signedInGuard, mfaGuard],
    // PLAN D137 (audit E-10): Back with a side panel open closes the panel; other navigation asks when it is dirty.
    children: withPanelGuard([
      { path: '', pathMatch: 'full', canActivate: [homeRedirect], children: [] },
      // Every section of the sidebar; each slice of docs/PLAN.md replaces its placeholder with the real screen.
      ...ALL_NAV_ITEMS.map((item) => ({
        path: item.path,
        loadComponent: SCREENS[item.path] ?? (() => import('@platform/ui/status-pages').then((m) => m.ComingSoonPage)),
        canActivate: [isWorkspacePath(item.path) ? workspaceGuard : staffGuard(item.roles, item.grant)],
        // «Mi día» / «Mis vacantes» / «Mis candidatos»: the recruiter workspace, the same screens with the Administrador actions hidden.
        data: { title: item.label, icon: item.icon, workspace: isWorkspacePath(item.path) },
        title: item.label,
      })),
      { path: 'perfil', loadComponent: () => import('./profile/profile-page').then((m) => m.ProfilePage), title: 'Mi perfil' },
      {
        path: 'clientes/:id',
        loadComponent: () => import('./clients/client-detail').then((m) => m.ClientDetail),
        canActivate: [staffGuard(navItem('clientes').roles, navItem('clientes').grant)],
        title: 'Cliente',
      },
      {
        path: 'vacantes/:id',
        loadComponent: () => import('./openings/opening-detail').then((m) => m.OpeningDetail),
        canActivate: [staffGuard(navItem('vacantes').roles, navItem('vacantes').grant)],
        title: 'Vacante',
      },
      {
        path: 'mis-vacantes/:id',
        loadComponent: () => import('./openings/opening-detail').then((m) => m.OpeningDetail),
        canActivate: [workspaceGuard],
        data: { workspace: true },
        title: 'Vacante',
      },
      {
        path: 'candidatos/:id',
        loadComponent: () => import('./candidates/candidate-detail').then((m) => m.CandidateDetail),
        canActivate: [staffGuard(navItem('candidatos').roles, navItem('candidatos').grant)],
        title: 'Candidato',
      },
      {
        path: 'mis-candidatos/:id',
        loadComponent: () => import('./candidates/candidate-detail').then((m) => m.CandidateDetail),
        canActivate: [workspaceGuard],
        data: { workspace: true },
        title: 'Candidato',
      },
      {
        path: 'reclutadores/:id',
        loadComponent: () => import('./recruiters/recruiter-detail').then((m) => m.RecruiterDetail),
        canActivate: [staffGuard(navItem('reclutadores').roles, navItem('reclutadores').grant)],
        title: 'Reclutador',
      },
      {
        path: 'clientes-nomina/:id',
        loadComponent: () => import('./clients/payroll-client-detail').then((m) => m.PayrollClientDetail),
        canActivate: [staffGuard(navItem('clientes-nomina').roles, navItem('clientes-nomina').grant)],
        title: 'Cliente (nómina)',
      },
      {
        path: 'personal/:id',
        loadComponent: () => import('./staff/employee-detail').then((m) => m.EmployeeDetail),
        canActivate: [staffGuard(navItem('personal').roles, navItem('personal').grant)],
        title: 'Empleado',
      },
    ]),
  },
  { path: '**', redirectTo: '' },
];
