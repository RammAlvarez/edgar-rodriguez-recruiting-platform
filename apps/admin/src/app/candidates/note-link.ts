/** What «Hipervínculo» and a pasted URL become (audit E-16, PLAN D139): a link, or the reason it was refused. */
export type NoteLink = { readonly href: string } | { readonly error: string };

export const INVALID_LINK = 'Ese enlace no es válido.';

/**
 * Adds `https://` when the scheme is missing («www.heb.com.mx» → «https://www.heb.com.mx»); allows only http, https and
 * mailto (never `javascript:`), and a host with a dot. The server sanitizes the note again.
 */
export function noteLink(input: string | null | undefined): NoteLink {
  const text = (input ?? '').trim();
  if (!text || /\s/.test(text)) return { error: INVALID_LINK };
  if (/^mailto:/i.test(text)) return /^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(text) ? { href: text } : { error: INVALID_LINK };
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text);
  if (hasScheme && !/^https?:\/\//i.test(text)) return { error: INVALID_LINK };
  const candidate = hasScheme ? text : `https://${text}`;
  try {
    const url = new URL(candidate);
    return url.hostname.includes('.') ? { href: candidate } : { error: INVALID_LINK };
  } catch {
    return { error: INVALID_LINK };
  }
}

/** A paste that is only a web address (with scheme or «www.»), linked as it lands. */
export function pastedLink(text: string | null | undefined): string | null {
  const t = (text ?? '').trim();
  if (!/^(https?:\/\/|www\.)/i.test(t)) return null;
  const link = noteLink(t);
  return 'href' in link ? link.href : null;
}
