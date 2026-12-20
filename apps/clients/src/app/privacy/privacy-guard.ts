import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { ClientPortal } from '../data/portal';

/** A Cliente user accepts the current aviso de privacidad before the portal (PLAN D128); a new version asks again. */
export const clientPrivacyGuard: CanActivateFn = async () => {
  // inject() only works before the first await.
  const portal = inject(ClientPortal);
  const router = inject(Router);
  const status = await portal.privacyStatus();
  return status.accepted ? true : router.createUrlTree(['/aviso']);
};
