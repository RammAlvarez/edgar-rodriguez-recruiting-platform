import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { ApiError } from '@platform/api-client';
import { safeReturnUrl } from '@platform/ui/guards';
import { describe, expect, it, vi } from 'vitest';
import { CandidatePortal } from '../data/portal';
import { routes } from '../app.routes';
import { CONSENT, mayReseedConsents, privacyTitle } from './consents';
import { privacyAcceptedGuard } from './privacy-guard';

const snack = { open: vi.fn() };

const run = (accepted: boolean | Error) => {
  TestBed.configureTestingModule({
    providers: [
      { provide: MatSnackBar, useValue: snack },
      {
        provide: CandidatePortal,
        useValue: {
          privacyStatus: async () => {
            if (accepted instanceof Error) throw accepted;
            return { accepted };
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
  return TestBed.runInInjectionContext(() => privacyAcceptedGuard({} as never, { url: '/documentos' } as never));
};

describe('privacyAcceptedGuard (PLAN D128)', () => {
  it('lets a candidate who accepted the current aviso in', async () => {
    expect(await run(true)).toBe(true);
  });

  it('sends one who has not accepted it (or a newer version) to the aviso', async () => {
    TestBed.resetTestingModule();
    expect(await run(false)).toEqual({ redirect: '/aviso' });
  });

  it('offers «Reintentar» back to the page when the API cannot be reached; sends 401 to sign in and 403 to «Sin acceso»', async () => {
    TestBed.resetTestingModule();
    expect(await run(new ApiError(0, 'Sin conexión'))).toEqual({ redirect: '/reintentar', volver: '/documentos' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(503, 'Error'))).toEqual({ redirect: '/reintentar', volver: '/documentos' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(429, 'Espera'))).toEqual({ redirect: '/reintentar', volver: '/documentos' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(401, 'Tu sesión expiró'))).toEqual({ redirect: '/entrar' });
    TestBed.resetTestingModule();
    expect(await run(new ApiError(403, 'Sin acceso'))).toEqual({ redirect: '/sin-acceso' });
    TestBed.resetTestingModule();
    // Review round 2: another 4xx says why and stays (retrying would not help).
    snack.open.mockClear();
    expect(await run(new ApiError(404, 'No encontramos tu postulación.'))).toBe(false);
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('No encontramos tu postulación.', undefined, { duration: 6000 }));
    expect(routes.find((r) => r.path === 'reintentar')?.canActivate).toBeUndefined();
    expect(safeReturnUrl('/documentos')).toBe('/documentos');
    expect(safeReturnUrl('//evil.example')).toBe('/');
    expect(safeReturnUrl('https://evil.example')).toBe('/');
    expect(safeReturnUrl('/reintentar?volver=/x')).toBe('/');
    expect(safeReturnUrl(null)).toBe('/');
  });

  it('is what gates every screen of the candidates shell', () => {
    const shell = routes.find((r) => r.path === '')!;
    expect(shell.canActivateChild).toContain(privacyAcceptedGuard);
  });

  it('opens the public aviso without a session and links it from the account menu (PLAN D130)', () => {
    const page = routes.find((r) => r.path === 'aviso-de-privacidad')!;
    expect(page.canActivate).toBeUndefined();
    expect(page.data?.['audience']).toBe('candidate');
    const shell = routes.find((r) => r.path === '')!;
    expect(shell.data?.['menuLinks']).toEqual([{ path: '/aviso-de-privacidad', label: 'Aviso de privacidad', icon: 'policy' }]);
  });

  it('says «Actualizamos» only when an earlier version was accepted', () => {
    expect(privacyTitle({ accepted: false, acceptedVersion: null })).toBe('Aviso de privacidad');
    expect(privacyTitle({ accepted: false, acceptedVersion: 1 })).toBe('Actualizamos nuestro aviso de privacidad');
    expect(privacyTitle({ accepted: true, acceptedVersion: 2 })).toBe('Aviso de privacidad');
  });

  it('asks the required consent with the sueldo named (art. 7 LFPDPPP)', () => {
    expect(CONSENT.dataUse).toContain('incluido el sueldo ofrecido');
  });

  it('«Mis autorizaciones»: a refetch never undoes a change not yet saved (review round 1)', () => {
    const off = { clientTransfer: false, talentPool: false };
    const on = { clientTransfer: true, talentPool: false };
    expect(mayReseedConsents(null, off, on)).toBe(true);
    expect(mayReseedConsents(off, off, on)).toBe(true);
    expect(mayReseedConsents(off, on, off)).toBe(false);
    expect(mayReseedConsents(off, on, on)).toBe(true);
  });
});
