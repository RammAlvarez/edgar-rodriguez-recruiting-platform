import type { Routes } from '@angular/router';
import { accessGuard, signedInGuard, signedOutGuard } from '@platform/ui/guards';
import { type TopNavItem } from '@platform/ui/top-nav-shell';
import { privacyAcceptedGuard } from './privacy/privacy-guard';

// Candidates have no users row: the API recognises them by their verified email (DATA_MODEL §8, PLAN D77).
// «Mi postulación» first: it is what a candidate comes back to see (inspection, PLAN D106).
const NAV: readonly TopNavItem[] = [
  // UX inspection §4: the app is «Mi postulación»; its first tab is «Mi avance», not the same words again.
  { path: 'postulacion', label: 'Mi avance' },
  { path: 'documentos', label: 'Mis documentos' },
  { path: 'perfil', label: 'Mi perfil' },
];

/** The account menu's link to the public aviso (PLAN D130). */
const MENU: readonly TopNavItem[] = [{ path: '/aviso-de-privacidad', label: 'Aviso de privacidad', icon: 'policy' }];

const signIn = () => import('@platform/ui/email-link-sign-in').then((m) => m.EmailLinkSignIn);

export const routes: Routes = [
  { path: 'entrar', loadComponent: signIn, canActivate: [signedOutGuard], data: { appName: 'Mi postulación' }, title: 'Entrar' },
  { path: 'entrar/enlace', loadComponent: signIn, data: { appName: 'Mi postulación' }, title: 'Entrar' },
  { path: 'sin-acceso', loadComponent: () => import('@platform/ui/status-pages').then((m) => m.NoAccessPage), title: 'Sin acceso' },
  // A guard that could not reach the API sends here, with «Reintentar» (review round 1).
  { path: 'reintentar', loadComponent: () => import('@platform/ui/status-pages').then((m) => m.RetryPage), title: 'Reintentar' },
  // Public: the current aviso, readable before signing in (PLAN D130).
  {
    path: 'aviso-de-privacidad',
    loadComponent: () => import('@platform/ui/privacy-notice').then((m) => m.PrivacyNoticePage),
    data: { audience: 'candidate' },
    title: 'Aviso de privacidad',
  },
  {
    path: 'aviso',
    loadComponent: () => import('./privacy/privacy-page').then((m) => m.PrivacyPage),
    canActivate: [signedInGuard, accessGuard(['candidate'])],
    title: 'Aviso de privacidad',
  },
  {
    path: '',
    loadComponent: () => import('@platform/ui/top-nav-shell').then((m) => m.TopNavShell),
    canActivate: [signedInGuard, accessGuard(['candidate'])],
    canActivateChild: [privacyAcceptedGuard],
    data: { title: 'Mi postulación', items: NAV, menuLinks: MENU, refreshButton: false },
    children: [
      { path: '', pathMatch: 'full', redirectTo: NAV[0].path },
      { path: 'perfil', loadComponent: () => import('./profile/profile-page').then((m) => m.ProfilePage), title: 'Mi perfil' },
      { path: 'documentos', loadComponent: () => import('./documents/documents-page').then((m) => m.DocumentsPage), title: 'Mis documentos' },
      { path: 'postulacion', loadComponent: () => import('./application/application-page').then((m) => m.ApplicationPage), title: 'Mi avance' },
    ],
  },
  { path: '**', redirectTo: '' },
];
