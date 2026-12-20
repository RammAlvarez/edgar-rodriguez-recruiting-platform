import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasPlaceholders, parseInline, parseMarkdown } from './markdown-parse';

describe('parseMarkdown (avisos de privacidad, PLAN D128)', () => {
  it('reads headings, paragraphs and both kinds of list', () => {
    const blocks = parseMarkdown('# Aviso\n\nUn párrafo\nque sigue.\n\n## 1. Datos\n\n- uno\n- dos\n\n1. primero\n2. segundo');
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'heading', 'list', 'list']);
    expect(blocks[1]).toEqual({ kind: 'paragraph', inlines: [{ text: 'Un párrafo que sigue.', bold: false, italic: false }] });
    expect(blocks[2]).toMatchObject({ kind: 'heading', level: 2 });
    expect(blocks[3]).toMatchObject({ kind: 'list', ordered: false, items: [[{ text: 'uno' }], [{ text: 'dos' }]] });
    expect(blocks[4]).toMatchObject({ kind: 'list', ordered: true });
  });

  it('marks bold and italic and leaves a lone asterisk as text', () => {
    expect(parseInline('Hola **mundo** y *tú* 3 * 4')).toEqual([
      { text: 'Hola ', bold: false, italic: false },
      { text: 'mundo', bold: true, italic: false },
      { text: ' y ', bold: false, italic: false },
      { text: 'tú', bold: false, italic: true },
      { text: ' 3 * 4', bold: false, italic: false },
    ]);
  });

  it('never turns markup into HTML: tags stay text', () => {
    const [block] = parseMarkdown('<script>alert(1)</script> **<b>x</b>**');
    expect(block).toEqual({
      kind: 'paragraph',
      inlines: [
        { text: '<script>alert(1)</script> ', bold: false, italic: false },
        { text: '<b>x</b>', bold: true, italic: false },
      ],
    });
  });

  it('parses both version-1 texts and finds their placeholders', () => {
    for (const file of ['docs/AVISO_DE_PRIVACIDAD_CANDIDATOS.md', 'docs/AVISO_DE_PRIVACIDAD_CLIENTES.md']) {
      const text = readFileSync(file, 'utf8');
      const blocks = parseMarkdown(text);
      expect(blocks[0]).toMatchObject({ kind: 'heading', level: 1 });
      expect(blocks.filter((b) => b.kind === 'heading' && b.level === 2)).toHaveLength(9);
      expect(hasPlaceholders(text)).toBe(true);
    }
    expect(hasPlaceholders('Sin datos pendientes.')).toBe(false);
  });
});
