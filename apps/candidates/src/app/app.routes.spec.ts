import { TestBed } from '@angular/core/testing';
import type { CanActivateFn } from '@angular/router';
import { guardHarness, makeMe } from '@platform/ui/testing/guard-harness';
import { describe, expect, it } from 'vitest';
import { statusMessage, stepDone, stepLabel, STEPS, trackerIndex } from './application/application-page';
import { routes } from './app.routes';
import type { CandidateApplicationDto } from './data/portal';

const app = (over: Partial<CandidateApplicationDto>): CandidateApplicationDto => ({
  id: 'a',
  openingName: 'HEB – CAJERO',
  step: 'received',
  outcome: 'in_process',
  capturedAt: '2026-10-01' as CandidateApplicationDto['capturedAt'],
  hiredAt: null,
  recruiterName: null,
  recruiterPhone: null,
  recruiterEmail: null,
  nextInterviewAt: null,
  nextInterviewLocation: null,
  ...over,
});

describe('routes', () => {
  const shell = () => routes.find((r) => r.path === '')!;
  const route = (path: string) => routes.find((r) => r.path === path)!;

  it('lets only a candidate into the shell: others go to «sin acceso», visitors to the sign-in', async () => {
    const candidate = guardHarness({ status: 'ready', me: makeMe('candidate') });
    expect(await candidate.runAll(shell().canActivate as CanActivateFn[])).toBe(true);
    TestBed.resetTestingModule();
    const client = guardHarness({ status: 'ready', me: makeMe('client') });
    expect(await client.runAll(shell().canActivate as CanActivateFn[])).toEqual({ redirect: '/sin-acceso' });
    TestBed.resetTestingModule();
    const visitor = guardHarness({ status: 'signed-out' });
    expect(await visitor.runAll(shell().canActivate as CanActivateFn[])).toEqual({ redirect: '/entrar' });
  });

  it('shows the sign-in only to visitors; the email link and «sin acceso» are open to anyone', async () => {
    const signedIn = guardHarness({ status: 'ready', me: makeMe('candidate') });
    expect(await signedIn.runAll(route('entrar').canActivate as CanActivateFn[])).toEqual({ redirect: '/' });
    expect(route('entrar/enlace').canActivate).toBeUndefined();
    expect(route('sin-acceso').canActivate).toBeUndefined();
  });

  it('guards the aviso de privacidad like the shell (it needs a candidate session)', async () => {
    const client = guardHarness({ status: 'ready', me: makeMe('client') });
    expect(await client.runAll(route('aviso').canActivate as CanActivateFn[])).toEqual({ redirect: '/sin-acceso' });
  });

  it('opens every item of the top navigation', () => {
    const items = (shell().data?.['items'] as { path: string }[]).map((i) => i.path);
    const children = shell().children!.map((c) => c.path);
    for (const item of items) expect(children).toContain(item);
  });
});

const shell = () => routes.find((r) => r.path === '')!;

describe('Mi postulación', () => {
  it('tracks five friendly steps', () => {
    expect(STEPS.map((s) => s.label)).toEqual(['Recibida', 'Contactado', 'Entrevista', 'Seleccionado', 'Contratado']);
  });

  it('completes every step on a hire, stops at «Seleccionado» for Apto and at «Concluido» when closed', () => {
    expect(trackerIndex(app({ step: 'result', outcome: 'hired' }))).toBe(STEPS.length);
    expect(trackerIndex(app({ step: 'result', outcome: 'selected' }))).toBe(3);
    const closed = app({ step: 'result', outcome: 'closed' });
    expect(stepLabel(closed, trackerIndex(closed))).toBe('Concluido');
    // A closed process never claims a step it may not have reached: only «Recibida» is ticked.
    expect(STEPS.map((_, i) => stepDone(closed, i))).toEqual([true, false, false, false, false]);
    const hired = app({ step: 'result', outcome: 'hired' });
    expect(STEPS.every((_, i) => stepDone(hired, i))).toBe(true);
    expect(trackerIndex(app({ step: 'interview' }))).toBe(2);
  });

  it('opens on «Mi avance», a tab not named like the app', () => {
    const first = (shell().data?.['items'] as { path: string; label: string }[])[0];
    expect(first.path).toBe('postulacion');
    expect(first.label).toBe('Mi avance');
  });

  it('never tells the candidate why a process closed', () => {
    expect(statusMessage(app({ step: 'result', outcome: 'closed' }))).toBe('Este proceso ya concluyó. Gracias por tu interés.');
    expect(statusMessage(app({ step: 'interview' }))).toBe('Estás en la etapa de entrevista.');
    expect(statusMessage(app({ step: 'result', outcome: 'selected' }))).toContain('presentarte con la empresa');
  });

  it('keeps a paused vacante neutral: no «Te seleccionamos», no «Seleccionado» ticked (D118)', () => {
    const paused = app({ step: 'interview', outcome: 'paused' });
    expect(statusMessage(paused)).toBe('La vacante está en pausa por ahora. Tu postulación sigue registrada.');
    expect(trackerIndex(paused)).toBe(2);
    expect(STEPS.map((_, i) => stepDone(paused, i))).toEqual([true, true, false, false, false]);
  });

  it('tells a hire that the company hired them, never that the platform pays them (D101)', () => {
    const hired = statusMessage(app({ step: 'result', outcome: 'hired' }));
    expect(hired).toContain('La empresa te contrató');
    expect(hired).not.toMatch(/pag|nómina/i);
  });
});
