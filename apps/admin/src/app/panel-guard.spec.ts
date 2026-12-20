import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { OPEN_PANELS, sidePanelGuard } from '@platform/ui/panel-guard';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';

/** PLAN D137 (audit E-10): Back closes an open side panel and keeps the page. */
describe('sidePanelGuard', () => {
  const run = (trigger: 'popstate' | 'imperative') => {
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { getCurrentNavigation: () => ({ trigger }) } }],
    });
    return TestBed.runInInjectionContext(() => sidePanelGuard({}, {} as never, {} as never, {} as never));
  };

  afterEach(() => {
    OPEN_PANELS.length = 0;
    TestBed.resetTestingModule();
  });

  it('lets any navigation through when no panel is open', () => {
    expect(run('popstate')).toBe(true);
  });

  it('turns Back into closing the newest panel, staying on the page', () => {
    const requestClose = vi.fn(() => Promise.resolve(true));
    OPEN_PANELS.push({ requestClose });
    expect(run('popstate')).toBe(false);
    expect(requestClose).toHaveBeenCalledOnce();
  });

  it('asks the panel before any other navigation and follows its answer', async () => {
    OPEN_PANELS.push({ requestClose: () => Promise.resolve(false) });
    expect(await run('imperative')).toBe(false);
  });

  it('guards every screen of the shell', () => {
    const shell = routes.find((r) => r.path === '' && r.children)!;
    expect(shell.children!.every((r) => r.canDeactivate?.includes(sidePanelGuard))).toBe(true);
  });
});
