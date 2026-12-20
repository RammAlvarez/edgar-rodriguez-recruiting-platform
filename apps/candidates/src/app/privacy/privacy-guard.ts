import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { CandidatePortal } from '../data/portal';

/**
 * The candidate must accept the current aviso de privacidad before using the app (ARCHITECTURE §6, PLAN D77, D128): a new
 * version sends them back to it.
 */
export const privacyAcceptedGuard: CanActivateFn = async () => {
  // inject() only works before the first await.
  const portal = inject(CandidatePortal);
  const router = inject(Router);
  const status = await portal.privacyStatus();
  return status.accepted ? true : router.createUrlTree(['/aviso']);
};
