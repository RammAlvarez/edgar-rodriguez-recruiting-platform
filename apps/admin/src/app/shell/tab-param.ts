import { inject, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

/** The index of `?tab=<name>` among a page's tabs; the first tab for none or an unknown name. */
export function tabIndex(tabs: readonly string[], value: string | null | undefined): number {
  const i = tabs.indexOf(value ?? '');
  return i < 0 ? 0 : i;
}

/**
 * PLAN D141 (audit R-4): a detail page's tabs follow `?tab=` (a bell opens «Documentos» or «Comentarios del cliente»), and
 * choosing a tab writes it back without a new history entry, so the next link to another tab always switches. Call in an
 * injection context.
 */
export function urlTab(tabs: readonly string[]): { readonly index: Signal<number>; select(index: number): void } {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const index = toSignal(route.queryParamMap.pipe(map((p) => tabIndex(tabs, p.get('tab')))), {
    initialValue: tabIndex(tabs, route.snapshot.queryParamMap.get('tab')),
  });
  return {
    index,
    select(i: number) {
      if (i === index()) return;
      void router.navigate([], { relativeTo: route, queryParams: { tab: tabs[i] }, queryParamsHandling: 'merge', replaceUrl: true });
    },
  };
}
