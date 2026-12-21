import { inject, Injector } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { API_CLIENT } from '@platform/ui/api';
import { retryTree } from '@platform/ui/guard-errors';

/**
 * A Cliente user accepts the current aviso de privacidad before the portal (PLAN D128); a new version asks again. It calls
 * the API client directly (already in the initial bundle) so the portal repository and its label maps stay lazy (D62).
 */
export const clientPrivacyGuard: CanActivateFn = async (_route, state) => {
  // inject() only works before the first await.
  const api = inject(API_CLIENT);
  const injector = inject(Injector);
  const router = inject(Router);
  try {
    const status = await api.get<{ accepted: boolean }>('/v1/client-portal/privacy-notice');
    return status.accepted ? true : router.createUrlTree(['/aviso']);
  } catch (e) {
    // No connection or a server error: «Reintentar», not a navigation that silently does nothing (review round 1); a 401 or
    // 403 goes to sign in or «Sin acceso», another 4xx says why in a toast (review round 2).
    return retryTree(router, e, state.url, injector);
  }
};
