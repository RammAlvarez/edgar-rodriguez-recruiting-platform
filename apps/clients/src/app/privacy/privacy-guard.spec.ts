import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { type CanActivateFn, Router } from '@angular/router';
import { guardHarness, makeMe } from '@platform/ui/testing/guard-harness';
import { ApiError } from '@platform/api-client';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../app.routes';
import { API_CLIENT } from '@platform/ui/api';
import { clientPrivacyGuard } from './privacy-guard';
import { CLIENT_CONSENT, clientPrivacyTitle } from './privacy-page';

const snack = { open: vi.fn() };

const run = (accepted: boolean | Error) => {
  TestBed.configureTestingModule({
    providers: [
      { provide: MatSnackBar, useValue: snack },
      {
        provide: API_CLIENT,
        useValue: {
          get: async (url: string) => {
            if (accepted instanceof Error) throw accepted;
            return url === '/v1/client-portal/privacy-notice' ? { accepted } : null;
          },
        },
      },
      {
        provide: Router,
        useValue: {
          createUrlTree: (commands: string[], extras?: { queryParams?: Record<string, string> }) => ({
            redirect: commands.join(''),
            ...extras?.queryParams,
          }),
        },
      },
    ],
  });
  return TestBed.runInInjectionContext(() => clientPrivacyGuard({} as never, { url: '/vacantes' } as never));
};

describe('clientPrivacyGuard (PLAN D128)', () => {
  const route = (path: string) => routes.find((r) => r.path === path)!;

  it('lets a Cliente who accepted the current aviso in and sends the rest to it', async () => {
    expect(await run(true)).toBe(true);
    TestBed.resetTestingModule();
    expect(await run(false)).toEqual({ redirect: '/aviso' });
  });

  it('offers «Reintentar» when the API cannot be reached; 401 signs in, 403 «Sin acceso», another 4xx a toast (review rounds 1, 2)', async () => {
    TestBed.resetTestingModule();
    expect(await run(new ApiError(502, 'Error'))).toEqual({ redirect: '/reintentar', volver: '/vacantes' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(403, 'Sin acceso'))).toEqual({ redirect: '/sin-acceso' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(401, 'Tu sesión expiró'))).toEqual({ redirect: '/entrar' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(403, 'Activa la verificación en dos pasos.', {}, null, 'https://x/problems/mfa'))).toBe(false);
    TestBed.resetTestingModule();
    snack.open.mockClear();
    expect(await run(new ApiError(409, 'El aviso cambió.'))).toBe(false);
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('El aviso cambió.', undefined, { duration: 6000 }));
    expect(route('reintentar').canActivate).toBeUndefined();
  });

  it('gates every screen of the portal', () => {
    expect(route('').canActivateChild).toContain(clientPrivacyGuard);
  });

  it('guards the acceptance screen like the shell, and the public aviso not at all (PLAN D130)', async () => {
    const candidate = guardHarness({ status: 'ready', me: makeMe('administrator') });
    expect(await candidate.runAll(route('aviso').canActivate as CanActivateFn[])).toEqual({ redirect: '/sin-acceso' });
    expect(route('aviso-de-privacidad').canActivate).toBeUndefined();
    expect(route('aviso-de-privacidad').data?.['audience']).toBe('client');
    expect(route('').data?.['menuLinks']).toEqual([{ path: '/aviso-de-privacidad', label: 'Aviso de privacidad', icon: 'policy' }]);
  });

  it('names the confidentiality commitment and says «Actualizamos» after an earlier version', () => {
    expect(CLIENT_CONSENT).toContain('compromiso de confidencialidad sobre los datos de los candidatos');
    expect(clientPrivacyTitle({ accepted: false, acceptedVersion: 1 })).toBe('Actualizamos nuestro aviso de privacidad');
    expect(clientPrivacyTitle({ accepted: false, acceptedVersion: null })).toBe('Aviso de privacidad');
  });
});
