import type { Provider } from '@angular/core';
import { MAT_SELECT_CONFIG } from '@angular/material/select';

/**
 * A «Todos» / «Sin …» option with a null value is shown as the selection, as in the prototype's filters. Kept apart from
 * `providePlatformMaterial` (PLAN D62): importing `@angular/material/select` from an initial-bundle file puts the whole select
 * module (about 90 kB in the admin app) in the initial bundle as soon as any lazy screen uses `mat-select`. So no app provides
 * it at the root: each lazy component whose template has a `mat-option [value]="null"` lists it in its own `providers` (admin
 * and clients; the candidates app has none). A component-level provider also reaches a select inside a dialog or side panel,
 * whose component carries it.
 */
export function providePlatformSelect(): Provider {
  return { provide: MAT_SELECT_CONFIG, useValue: { canSelectNullableOptions: true } };
}
