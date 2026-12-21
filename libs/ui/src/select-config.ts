import type { Provider } from '@angular/core';
import { MAT_SELECT_CONFIG } from '@angular/material/select';

/**
 * A «Todos» / «Sin …» option with a null value is shown as the selection, as in the prototype's filters. Kept apart from
 * `providePlatformMaterial` (PLAN D62): importing `@angular/material/select` from an initial-bundle file puts the whole select
 * module (and the overlay and forms it pulls) in the initial bundle as soon as any lazy screen uses `mat-select`. The admin and
 * candidates apps provide it at the root; the clients app on the lazy components that use a select.
 */
export function providePlatformSelect(): Provider {
  return { provide: MAT_SELECT_CONFIG, useValue: { canSelectNullableOptions: true } };
}
