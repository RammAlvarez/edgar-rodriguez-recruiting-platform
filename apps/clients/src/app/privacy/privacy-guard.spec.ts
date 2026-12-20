import { TestBed } from '@angular/core/testing';
import { type CanActivateFn, Router } from '@angular/router';
import { guardHarness, makeMe } from '@platform/ui/testing/guard-harness';
import { describe, expect, it } from 'vitest';
import { routes } from '../app.routes';
import { API_CLIENT } from '@platform/ui/api';
import { clientPrivacyGuard } from './privacy-guard';
import { CLIENT_CONSENT, clientPrivacyTitle } from './privacy-page';

const run = (accepted: boolean) => {
  TestBed.configureTestingModule({
    providers: [
      { provide: API_CLIENT, useValue: { get: async (url: string) => (url === '/v1/client-portal/privacy-notice' ? { accepted } : null) } },
      { provide: Router, useValue: { createUrlTree: (commands: string[]) => ({ redirect: commands.join('') }) } },
    ],
  });
  return TestBed.runInInjectionContext(() => clientPrivacyGuard({} as never, {} as never));
};

describe('clientPrivacyGuard (PLAN D128)', () => {
  const route = (path: string) => routes.find((r) => r.path === path)!;

  it('lets a Cliente who accepted the current aviso in and sends the rest to it', async () => {
    expect(await run(true)).toBe(true);
    TestBed.resetTestingModule();
    expect(await run(false)).toEqual({ redirect: '/aviso' });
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
