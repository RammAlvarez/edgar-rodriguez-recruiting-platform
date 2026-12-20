import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { API_CLIENT } from '@platform/ui/api';

/**
 * A Cliente user accepts the current aviso de privacidad before the portal (PLAN D128); a new version asks again. It calls
 * the API client directly (already in the initial bundle) so the portal repository and its label maps stay lazy (D62).
 */
export const clientPrivacyGuard: CanActivateFn = async () => {
  // inject() only works before the first await.
  const api = inject(API_CLIENT);
  const router = inject(Router);
  const status = await api.get<{ accepted: boolean }>('/v1/client-portal/privacy-notice');
  return status.accepted ? true : router.createUrlTree(['/aviso']);
};
