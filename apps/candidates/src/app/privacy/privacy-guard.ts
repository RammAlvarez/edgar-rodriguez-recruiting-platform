import { inject, Injector } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { retryTree } from '@platform/ui/guard-errors';
import { CandidatePortal } from '../data/portal';

/**
 * The candidate must accept the current aviso de privacidad before using the app (ARCHITECTURE §6, PLAN D77, D128): a new
 * version sends them back to it.
 */
export const privacyAcceptedGuard: CanActivateFn = async (_route, state) => {
  // inject() only works before the first await.
  const portal = inject(CandidatePortal);
  const injector = inject(Injector);
  const router = inject(Router);
  try {
    const status = await portal.privacyStatus();
    return status.accepted ? true : router.createUrlTree(['/aviso']);
  } catch (e) {
    // No connection or a server error: «Reintentar», not a navigation that silently does nothing (review round 1); a 401 or
    // 403 goes to sign in or «Sin acceso», another 4xx says why in a toast (review round 2).
    return retryTree(router, e, state.url, injector);
  }
};
