import { inject } from '@angular/core';
import { type CanDeactivateFn, Router } from '@angular/router';

/** An open side panel, as {@link openSidePanel} registers it: closing asks first when its form is dirty. */
export interface OpenPanel {
  /** Resolves true once the panel closed, false when the user kept it (the «¿Descartar los cambios?» answer). */
  requestClose(): Promise<boolean>;
}

/** The side panels open now, the newest last (module state: one browser tab has one stack). */
export const OPEN_PANELS: OpenPanel[] = [];

/**
 * Audit E-10 (PLAN D137): browser Back while a side panel is open closes the panel instead of leaving the page — with the
 * same dirty-check as Escape — and the page stays. Any other navigation with a panel open asks the same question when the
 * form is dirty, then closes the panel and goes on. No Material here: this file sits in the initial bundle (D62).
 */
export const sidePanelGuard: CanDeactivateFn<unknown> = () => {
  const top = OPEN_PANELS.at(-1);
  if (!top) return true;
  if (inject(Router).getCurrentNavigation()?.trigger === 'popstate') {
    void top.requestClose();
    return false;
  }
  return top.requestClose();
};
