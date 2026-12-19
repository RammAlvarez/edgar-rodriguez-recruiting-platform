import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SignInError } from '@platform/api-client';
import { describe, expect, it, vi } from 'vitest';
import { PASSWORD_AUTH } from '../auth-token';
import { SetPassword } from './set-password';

@Component({ template: '' })
class Blank {}

async function open(url: string, auth: Record<string, unknown>) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'entrar/contrasena', component: SetPassword },
        { path: 'entrar', component: Blank },
        { path: '', component: Blank },
      ]),
      { provide: PASSWORD_AUTH, useValue: auth },
    ],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  const fixture = TestBed.createComponent(SetPassword);
  fixture.componentInstance.ngOnInit();
  await fixture.whenStable();
  return { fixture, page: fixture.componentInstance, router };
}

describe('Define tu contraseña (PLAN D113)', () => {
  it('shows the account of a valid code, saves the password and signs in as that account', async () => {
    const auth = {
      checkPasswordSetupCode: vi.fn(async () => 'monica@demo.test'),
      setPassword: vi.fn(async () => undefined),
      signOut: vi.fn(async () => undefined),
      signInWithPassword: vi.fn(async () => undefined),
    };
    const { page, router } = await open('/entrar/contrasena?codigo=abc', auth);
    expect(page.email()).toBe('monica@demo.test');

    page.form.setValue({ password: 'secreta-123', confirm: 'secreta-123' });
    await page.save();

    expect(auth.setPassword).toHaveBeenCalledWith('abc', 'secreta-123');
    expect(auth.signOut).toHaveBeenCalled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith('monica@demo.test', 'secreta-123');
    expect(router.url).toBe('/');
  });

  it('refuses two different passwords without calling the provider', async () => {
    const auth = { checkPasswordSetupCode: async () => 'a@b.test', setPassword: vi.fn(), signOut: vi.fn(), signInWithPassword: vi.fn() };
    const { page } = await open('/entrar/contrasena?codigo=abc', auth);
    page.form.setValue({ password: 'secreta-123', confirm: 'secreta-124' });
    await page.save();
    expect(page.error()).toBe('Las contraseñas no coinciden.');
    expect(auth.setPassword).not.toHaveBeenCalled();
  });

  it('explains a used or missing code and offers Entrar instead of the form', async () => {
    const used = await open('/entrar/contrasena?codigo=viejo', {
      checkPasswordSetupCode: async () => {
        throw new SignInError('Este enlace ya se usó o no es válido.');
      },
    });
    expect(used.page.email()).toBeNull();
    expect(used.page.error()).toContain('ya se usó');
    TestBed.resetTestingModule();

    const missing = await open('/entrar/contrasena', { checkPasswordSetupCode: vi.fn() });
    expect(missing.page.error()).toContain('no es válido');
  });
});
