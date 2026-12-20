import { describe, expect, it } from 'vitest';
import { INVALID_LINK, noteLink, pastedLink } from './note-link';

describe('noteLink (audit E-16)', () => {
  it('adds https:// when the scheme is missing', () => {
    expect(noteLink('www.heb.com.mx/empleos')).toEqual({ href: 'https://www.heb.com.mx/empleos' });
    expect(noteLink('https://example.com')).toEqual({ href: 'https://example.com' });
    expect(noteLink('mailto:rh@example.com')).toEqual({ href: 'mailto:rh@example.com' });
  });

  it('says why a link is refused', () => {
    expect(noteLink('javascript:alert(1)')).toEqual({ error: INVALID_LINK });
    expect(noteLink('no es un enlace')).toEqual({ error: INVALID_LINK });
    expect(noteLink('heb')).toEqual({ error: INVALID_LINK });
  });

  it('links a pasted address, never ordinary text', () => {
    expect(pastedLink(' https://example.com/x ')).toBe('https://example.com/x');
    expect(pastedLink('www.example.com')).toBe('https://www.example.com');
    expect(pastedLink('Llamar el lunes')).toBeNull();
  });
});
