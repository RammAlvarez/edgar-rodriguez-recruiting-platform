import type { Injector } from '@angular/core';
import type { Router, UrlTree } from '@angular/router';
import { ApiError } from '@platform/api-client';
import { RETRY_PATH } from './guards';

/**
 * What a guard does when its read failed (review rounds 1 and 2), instead of silently cancelling the navigation:
 * - the network, the server (5xx) or a rate limit (429): «Reintentar», back to `url`;
 * - 401: the sign-in page, like `signedInGuard` for a signed-out visitor; 403: «Sin acceso» (a 403 for two-step verification
 *   is the API client's `onMfaRequired`, which navigates: the guard only cancels);
 * - any other 4xx (a 404, a 409…): the API's message in a toast, and the navigation is cancelled (retrying would not help).
 * The toast loads the snack bar on demand through `injector`, so the guard keeps Material out of the initial bundle (D62). Kept
 * apart from `guards.ts`, which the admin app's initial bundle carries without needing this.
 */
export function retryTree(router: Router, error: unknown, url: string, injector?: Injector): UrlTree | false {
  if (error instanceof ApiError) {
    if (error.isUnauthorized) return router.createUrlTree(['/entrar']);
    if (error.isMfaRequired) return false;
    if (error.isForbidden) return router.createUrlTree(['/sin-acceso']);
    if (error.status >= 400 && error.status < 500 && !error.isRateLimited) {
      const message = error.message;
      if (injector)
        void import('@angular/material/snack-bar').then((m) =>
          injector.get(m.MatSnackBar).open(message, undefined, { duration: 6000 }),
        );
      return false;
    }
  }
  return router.createUrlTree(['/' + RETRY_PATH], { queryParams: { volver: url } });
}
