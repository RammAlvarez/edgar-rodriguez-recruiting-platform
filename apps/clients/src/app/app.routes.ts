import type { Routes } from '@angular/router';
import { accessGuard, signedInGuard, signedOutGuard } from '@platform/ui/guards';
import { type TopNavItem } from '@platform/ui/top-nav-shell';
import { clientPrivacyGuard } from './privacy/privacy-guard';

// Cliente users only; the API scopes every query to their client (DATA_MODEL §8, PLAN D78).
const NAV: readonly TopNavItem[] = [
  { path: 'vacantes', label: 'Mis vacantes' },
  { path: 'comentarios', label: 'Comentarios' },
];

/** The account menu's link to the public aviso (PLAN D130). */
const MENU: readonly TopNavItem[] = [{ path: '/aviso-de-privacidad', label: 'Aviso de privacidad', icon: 'policy' }];

const signIn = () => import('@platform/ui/email-link-sign-in').then((m) => m.EmailLinkSignIn);

export const routes: Routes = [
  { path: 'entrar', loadComponent: signIn, canActivate: [signedOutGuard], data: { appName: 'Portal de clientes' }, title: 'Entrar' },
  { path: 'entrar/enlace', loadComponent: signIn, data: { appName: 'Portal de clientes' }, title: 'Entrar' },
  { path: 'sin-acceso', loadComponent: () => import('@platform/ui/status-pages').then((m) => m.NoAccessPage), title: 'Sin acceso' },
  // A guard that could not reach the API sends here, with «Reintentar» (review round 1).
  { path: 'reintentar', loadComponent: () => import('@platform/ui/status-pages').then((m) => m.RetryPage), title: 'Reintentar' },
  // Public: the current aviso, readable before signing in (PLAN D130).
  {
    path: 'aviso-de-privacidad',
    loadComponent: () => import('@platform/ui/privacy-notice').then((m) => m.PrivacyNoticePage),
    data: { audience: 'client' },
    title: 'Aviso de privacidad',
  },
  {
    path: 'aviso',
    loadComponent: () => import('./privacy/privacy-page').then((m) => m.ClientPrivacyPage),
    canActivate: [signedInGuard, accessGuard(['client'])],
    title: 'Aviso de privacidad',
  },
  {
    path: '',
    loadComponent: () => import('@platform/ui/top-nav-shell').then((m) => m.TopNavShell),
    canActivate: [signedInGuard, accessGuard(['client'])],
    canActivateChild: [clientPrivacyGuard],
    // PLAN D146: «Recibir resumen diario» in the account menu, its own lazy chunk.
    data: {
      title: 'Portal de clientes',
      items: NAV,
      menuLinks: MENU,
      menuExtra: () => import('./account/digest-toggle').then((m) => m.DigestToggle),
    },
    children: [
      { path: '', pathMatch: 'full', redirectTo: NAV[0].path },
      { path: 'vacantes', loadComponent: () => import('./openings/openings-page').then((m) => m.OpeningsPage), title: 'Mis vacantes' },
      { path: 'vacantes/:id', loadComponent: () => import('./openings/opening-detail').then((m) => m.OpeningDetail), title: 'Vacante' },
      { path: 'comentarios', loadComponent: () => import('./comments/comments-page').then((m) => m.CommentsPage), title: 'Comentarios' },
    ],
  },
  { path: '**', redirectTo: '' },
];
