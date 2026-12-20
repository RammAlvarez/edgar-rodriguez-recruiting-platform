/**
 * The one search normaliser (audit §9 #19, PLAN D131), the same rules as the API's `SearchText`:
 * - text: lowercase, no accents (ñ → n), single spaces; a query matches when every word is found, in any order
 *   («juan perez» finds «PÉREZ GARCÍA JUAN»);
 * - phones: digits only, so «811-000-0101» and «811 000 0101» find 8110000101 (3 digits or more);
 * - CURP / RFC: a prefix of 4 characters or more, without spaces, in any case.
 */
export function searchKey(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a query, normalised. */
export function searchWords(query: string | null | undefined): string[] {
  const key = searchKey(query);
  return key ? key.split(' ') : [];
}

/** The digits of a query when it reads as a phone (only digits, spaces, dashes, dots, parentheses or «+»), else null. */
export function searchDigits(query: string | null | undefined): string | null {
  const q = (query ?? '').trim();
  if (!/^[\d\s\-().+]+$/.test(q)) return null;
  const digits = q.replace(/\D/g, '');
  return digits.length >= 3 ? digits : null;
}

/** An identifier prefix (CURP / RFC) when the query is one alphanumeric word of 4 characters or more, uppercase. */
export function searchId(query: string | null | undefined): string | null {
  const q = (query ?? '').replace(/\s+/g, '').toUpperCase();
  return /^[A-ZÑ&0-9]{4,}$/.test(q) && /[A-Z]/.test(q) ? q : null;
}

export interface Searchable {
  /** Free text: names, vacante, client… every word of the query must appear in one of them. */
  readonly text?: readonly (string | null | undefined)[];
  /** Phones, compared by digits. */
  readonly phones?: readonly (string | null | undefined)[];
  /** CURP, RFC: compared by prefix. */
  readonly ids?: readonly (string | null | undefined)[];
}

/** Whether a row matches a query under the rules above. An empty query matches everything. */
export function matchesSearch(query: string | null | undefined, row: Searchable): boolean {
  const words = searchWords(query);
  if (words.length === 0) return true;
  const digits = searchDigits(query);
  if (digits && (row.phones ?? []).some((p) => (p ?? '').replace(/\D/g, '').includes(digits))) return true;
  const id = searchId(query);
  if (id && (row.ids ?? []).some((x) => (x ?? '').toUpperCase().startsWith(id))) return true;
  const haystack = (row.text ?? []).map(searchKey).join(' ');
  return words.every((w) => haystack.includes(w));
}
