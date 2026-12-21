import { Pipe, type PipeTransform } from '@angular/core';
import { daysShort, daysText, daysValue } from '@platform/shared';

export { daysShort, daysText, daysValue };

/** `{{ o.daysOpen | days }}` → daysValue; `| days: 'text'` → daysText; `| days: 'short'` → daysShort (`@platform/shared`). */
@Pipe({ name: 'days' })
export class DaysPipe implements PipeTransform {
  transform(value: number | string | null | undefined, form: 'value' | 'text' | 'short' = 'value'): string {
    return form === 'text' ? daysText(value) : form === 'short' ? daysShort(value) : daysValue(value);
  }
}
