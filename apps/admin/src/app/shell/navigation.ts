import type { MeDto, MeRole, PermissionModule } from '@platform/shared';
import { hasGrant } from '@platform/ui/session';

/** Sidebar of the prototype (design-reference/Plataforma.dc.html), filtered by role and delegated grants. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly roles: readonly MeRole[];
  /** Administradores need this grant; other roles ignore it. */
  readonly grant?: PermissionModule;
}

export interface NavSection {
  readonly label: string | null;
  readonly items: readonly NavItem[];
}

const ADMIN: readonly MeRole[] = ['administrator'];
const RECRUITER: readonly MeRole[] = ['recruiter'];

export const NAVIGATION: readonly NavSection[] = [
  {
    label: null,
    items: [
      { path: 'inicio', label: 'Inicio', icon: 'dashboard', roles: ADMIN, grant: 'recruiting' },
    ],
  },
  {
    label: null,
    items: [
      // PLAN D142 (audit R-3): the recruiter's start screen; an Administrador covering one lands here too.
      { path: 'mi-dia', label: 'Mi día', icon: 'today', roles: RECRUITER },
      { path: 'mis-vacantes', label: 'Mis vacantes', icon: 'work', roles: RECRUITER },
      { path: 'mis-candidatos', label: 'Mis candidatos', icon: 'group', roles: RECRUITER },
    ],
  },
  {
    label: 'Reclutamiento',
    items: [
      { path: 'vacantes', label: 'Vacantes', icon: 'work', roles: ADMIN, grant: 'recruiting' },
      { path: 'candidatos', label: 'Candidatos', icon: 'group', roles: ADMIN, grant: 'recruiting' },
      {
        path: 'reclutadores',
        label: 'Reclutadores',
        icon: 'support_agent',
        roles: ADMIN,
        grant: 'recruiting',
      },
      { path: 'clientes', label: 'Clientes', icon: 'domain', roles: ADMIN, grant: 'recruiting' },
      {
        path: 'reportes',
        label: 'Reportes',
        icon: 'bar_chart',
        roles: ADMIN,
        grant: 'recruiting_reports',
      },
    ],
  },
  {
    label: 'Nómina',
    items: [
      { path: 'personal', label: 'Personal', icon: 'badge', roles: ADMIN, grant: 'payroll_staff' },
      {
        path: 'calendario',
        label: 'Calendario',
        icon: 'calendar_month',
        roles: ADMIN,
        grant: 'payroll_attendance',
      },
      {
        path: 'asistencia',
        label: 'Asistencia',
        icon: 'fact_check',
        roles: ADMIN,
        grant: 'payroll_attendance',
      },
      {
        path: 'incidencias',
        label: 'Incidencias',
        icon: 'edit_note',
        roles: ADMIN,
        grant: 'payroll_incidents',
      },
      {
        path: 'prenomina',
        label: 'Prenómina',
        icon: 'payments',
        roles: ADMIN,
        grant: 'payroll_prepayroll',
      },
      {
        path: 'clientes-nomina',
        label: 'Clientes (nómina)',
        icon: 'business_center',
        roles: ADMIN,
        grant: 'payroll_prepayroll',
      },
      {
        path: 'reportes-nomina',
        label: 'Reportes de nómina',
        icon: 'summarize',
        roles: ADMIN,
        grant: 'payroll_prepayroll',
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        path: 'usuarios',
        label: 'Usuarios',
        icon: 'manage_accounts',
        roles: ADMIN,
        grant: 'users',
      },
      // SPEC §3.4 / PLAN D69: catalogs are edited by Administradores with Reclutamiento.
      {
        path: 'catalogos',
        label: 'Catálogos',
        icon: 'list_alt',
        roles: ADMIN,
        grant: 'recruiting',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: readonly NavItem[] = NAVIGATION.flatMap((s) => s.items);

/** The recruiter workspace (SPEC §4.4): «Mi día», «Mis vacantes», «Mis candidatos» — a Reclutador, or an Administrador covering one. */
export function isWorkspacePath(path: string): boolean {
  return path === 'mi-dia' || path.startsWith('mis-');
}

/** `covering`: an Administrador in «Ver como reclutador» sees exactly the recruiter's sidebar (SPEC §4.4). */
export function visibleNavigation(me: MeDto, covering = false): NavSection[] {
  return NAVIGATION.map((section) => ({
    label: section.label,
    items: section.items.filter((item) => isVisible(item, me, covering)),
  })).filter((section) => section.items.length > 0);
}

export function isVisible(item: NavItem, me: MeDto, covering = false): boolean {
  if (covering && me.role === 'administrator') return item.roles.includes('recruiter');
  if (!item.roles.includes(me.role)) return false;
  return !item.grant || me.role !== 'administrator' || hasGrant(me, item.grant);
}

/** First screen the user may open, or null when the role has nothing in this app (a Cliente user). */
export function homePath(me: MeDto, covering = false): string | null {
  return ALL_NAV_ITEMS.find((item) => isVisible(item, me, covering))?.path ?? null;
}
