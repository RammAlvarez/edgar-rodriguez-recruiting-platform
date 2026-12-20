import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CandidatePortal } from '../data/portal';
import { routes } from '../app.routes';
import { CONSENT, privacyTitle } from './consents';
import { privacyAcceptedGuard } from './privacy-guard';

const run = (accepted: boolean) => {
  TestBed.configureTestingModule({
    providers: [
      { provide: CandidatePortal, useValue: { privacyStatus: async () => ({ accepted }) } },
      { provide: Router, useValue: { createUrlTree: (commands: string[]) => ({ redirect: commands.join('') }) } },
    ],
  });
  return TestBed.runInInjectionContext(() => privacyAcceptedGuard({} as never, {} as never));
};

describe('privacyAcceptedGuard (PLAN D128)', () => {
  it('lets a candidate who accepted the current aviso in', async () => {
    expect(await run(true)).toBe(true);
  });

  it('sends one who has not accepted it (or a newer version) to the aviso', async () => {
    TestBed.resetTestingModule();
    expect(await run(false)).toEqual({ redirect: '/aviso' });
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
});
