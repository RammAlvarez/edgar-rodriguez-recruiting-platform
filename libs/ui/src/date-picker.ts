import { inject, Injectable, type Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, NativeDateAdapter } from '@angular/material/core';
import { MatDatepicker, MatDatepickerInput, MatDatepickerIntl, MatDatepickerToggle } from '@angular/material/datepicker';
import { MatSuffix } from '@angular/material/form-field';
import { dateFromKey, keyFromDate, parseTypedDate } from './date-key-input';

/** What a template with a date picker imports, next to `MatInput`. */
export const DATE_PICKER = [MatDatepicker, MatDatepickerInput, MatDatepickerToggle, MatSuffix] as const;

const INVALID = 'invalid';

/**
 * The calendar works on the API's own «YYYY-MM-DD» strings, so a form control, `[value]`, `[min]` and `[max]` keep them.
 * The calendar arithmetic is the native adapter's.
 */
@Injectable()
class DateKeyAdapter extends DateAdapter<string> {
  private readonly native = inject(NativeDateAdapter);

  private date(key: string): Date {
    return dateFromKey(key) ?? new Date(NaN);
  }

  getYear = (key: string) => this.date(key).getFullYear();
  getMonth = (key: string) => this.date(key).getMonth();
  getDate = (key: string) => this.date(key).getDate();
  getDayOfWeek = (key: string) => this.date(key).getDay();
  getMonthNames = (style: 'long' | 'short' | 'narrow') => this.native.getMonthNames(style);
  getDateNames = () => this.native.getDateNames();
  getDayOfWeekNames = (style: 'long' | 'short' | 'narrow') => this.native.getDayOfWeekNames(style);
  getYearName = (key: string) => this.native.getYearName(this.date(key));
  getFirstDayOfWeek = () => this.native.getFirstDayOfWeek();
  getNumDaysInMonth = (key: string) => this.native.getNumDaysInMonth(this.date(key));
  clone = (key: string) => key;
  createDate = (year: number, month: number, day: number) => keyFromDate(this.native.createDate(year, month, day));
  today = () => keyFromDate(new Date());

  parse(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    return keyFromDate(parseTypedDate(value)) || INVALID;
  }

  format = (key: string, displayFormat: object) => this.native.format(this.date(key), displayFormat);
  addCalendarYears = (key: string, years: number) => keyFromDate(this.native.addCalendarYears(this.date(key), years));
  addCalendarMonths = (key: string, months: number) => keyFromDate(this.native.addCalendarMonths(this.date(key), months));
  addCalendarDays = (key: string, days: number) => keyFromDate(this.native.addCalendarDays(this.date(key), days));
  toIso8601 = (key: string) => key;
  isDateInstance = (value: unknown) => typeof value === 'string';
  isValid = (key: string) => dateFromKey(key) !== null;
  invalid = () => INVALID;

  override deserialize(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;
    return typeof value === 'string' ? keyFromDate(dateFromKey(value)) || INVALID : INVALID;
  }
}

@Injectable()
class SpanishDatepickerIntl extends MatDatepickerIntl {
  override calendarLabel = 'Calendario';
  override openCalendarLabel = 'Abrir calendario';
  override closeCalendarLabel = 'Cerrar calendario';
  override prevMonthLabel = 'Mes anterior';
  override nextMonthLabel = 'Mes siguiente';
  override prevYearLabel = 'Año anterior';
  override nextYearLabel = 'Año siguiente';
  override prevMultiYearLabel = '24 años anteriores';
  override nextMultiYearLabel = '24 años siguientes';
  override switchToMonthViewLabel = 'Elegir día';
  override switchToMultiYearViewLabel = 'Elegir mes y año';
}

const FORMATS = {
  parse: { dateInput: null },
  display: {
    dateInput: { day: '2-digit', month: '2-digit', year: 'numeric' },
    monthYearLabel: { month: 'short', year: 'numeric' },
    dateA11yLabel: { day: 'numeric', month: 'long', year: 'numeric' },
    monthYearA11yLabel: { month: 'long', year: 'numeric' },
  },
};

/**
 * A date with a calendar, dd/mm/aaaa in Spanish. List it in the `providers` of the component whose template has the picker;
 * import this file from lazy screens only (PLAN D62).
 */
export function provideDateKeyPicker(): Provider[] {
  return [
    { provide: MAT_DATE_LOCALE, useValue: 'es-MX' },
    NativeDateAdapter,
    { provide: DateAdapter, useClass: DateKeyAdapter },
    { provide: MAT_DATE_FORMATS, useValue: FORMATS },
    { provide: MatDatepickerIntl, useClass: SpanishDatepickerIntl },
  ];
}
