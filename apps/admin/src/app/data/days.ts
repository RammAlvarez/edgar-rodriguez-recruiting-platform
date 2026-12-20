import { Pipe, type PipeTransform } from '@angular/core';

type Days = number | string | null | undefined;

/**
 * A count of days for a table cell whose header already says «Días…»: 12 → «12», 12.5 → «12.5» (averages arrive
 * truncated, PLAN D42), and anything under one day → «Menos de 1 día», since «0» read like a bug to a first-time user
 * (UX inspection 2026-12-19). Null → «—».
 */
export function daysValue(value: Days): string {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (Number.isNaN(n)) return '—';
  if (n < 1) return 'Menos de 1 día';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** The same with its unit, for prose and cards without a «Días» header: «1 día», «12 días», «12.5 días», «Menos de 1 día». */
export function daysText(value: Days): string {
  const shown = daysValue(value);
  if (shown === '—' || shown === 'Menos de 1 día') return shown;
  return shown === '1' ? '1 día' : `${shown} días`;
}

/** Kanban cards: «3 d», or «< 1 d». */
export function daysShort(value: Days): string {
  const shown = daysValue(value);
  return shown === '—' ? shown : shown === 'Menos de 1 día' ? '< 1 d' : `${shown} d`;
}

/** `{{ o.daysOpen | days }}` → daysValue; `| days: 'text'` → daysText; `| days: 'short'` → daysShort. */
@Pipe({ name: 'days' })
export class DaysPipe implements PipeTransform {
  transform(value: Days, form: 'value' | 'text' | 'short' = 'value'): string {
    return form === 'text'
      ? daysText(value)
      : form === 'short'
        ? daysShort(value)
        : daysValue(value);
  }
}
