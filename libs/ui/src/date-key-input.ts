/** «2026-03-05» → that day at local midnight; null for none. A timestamp counts by its date part. */
export function dateFromKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(T|$)/.exec(key);
  if (!match) return null;
  const [year, month, day] = match.slice(1, 4).map(Number);
  return realDate(year, month, day);
}

export function keyFromDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * A typed «5/3/2026» is day first (the browser would read it as 3 May); «2026-03-05» is taken as is. Null when it is not a
 * real date.
 */
export function parseTypedDate(text: string): Date | null {
  const match = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*$/.exec(text);
  if (!match) return dateFromKey(text.trim());
  const [day, month, year] = match.slice(1).map(Number);
  return realDate(year, month, day);
}

function realDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month - 1, day);
  date.setFullYear(year);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}
