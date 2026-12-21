/**
 * The Markdown subset of the avisos de privacidad (PLAN D128): `#` / `##` / `###` headings, paragraphs, `- ` and `1. ` lists,
 * `**bold**` and `*italic*`. Parsed into plain data that a template renders as text nodes: no HTML from the text ever reaches
 * the page, so a `<script>` in a published aviso shows as the characters it is. Plain TypeScript (tested with Vitest).
 */
export interface Inline {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
}

export type Block =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3; readonly inlines: readonly Inline[] }
  | { readonly kind: 'paragraph'; readonly inlines: readonly Inline[] }
  | { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly (readonly Inline[])[] };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const NUMBERED = /^\d+[.)]\s+(.*)$/;

/** `**bold**` and `*italic*` (not nested in each other); an unmatched marker stays as text. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (t: string, bold: boolean, italic: boolean) => {
    if (!t) return;
    const last = out.at(-1);
    if (last && last.bold === bold && last.italic === italic) out[out.length - 1] = { text: last.text + t, bold, italic };
    else out.push({ text: t, bold, italic });
  };
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2);
      if (end > i + 2) {
        for (const inner of parseItalic(text.slice(i + 2, end))) push(inner.text, true, inner.italic);
        i = end + 2;
        continue;
      }
    }
    if (text[i] === '*' && text[i + 1] !== '*' && text[i + 1] !== ' ') {
      const end = text.indexOf('*', i + 1);
      if (end > i + 1 && text[end + 1] !== '*') {
        push(text.slice(i + 1, end), false, true);
        i = end + 1;
        continue;
      }
    }
    const next = text.indexOf('*', i + 1);
    const stop = next === -1 ? text.length : next;
    push(text.slice(i, stop), false, false);
    i = stop;
  }
  return out;
}

function parseItalic(text: string): Inline[] {
  return parseInline(text).map((s) => ({ text: s.text, bold: false, italic: s.italic }));
}

/** Blocks are separated by blank lines; a list runs while its lines keep the same marker kind. */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', inlines: parseInline(paragraph.join(' ')) });
    paragraph = [];
    if (list) blocks.push({ kind: 'list', ordered: list.ordered, items: list.items.map(parseInline) });
    list = null;
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, inlines: parseInline(heading[2]) });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (paragraph.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    if (list) {
      // A continuation line of the last item.
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

/** Whether the text still has «[DATO]» placeholders to fill in (Catálogos warns «Faltan datos por completar»). */
export function hasPlaceholders(source: string): boolean {
  return /\[[^\]\n]+\]/.test(source);
}
