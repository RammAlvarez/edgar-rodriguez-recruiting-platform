#!/usr/bin/env node
// npm run demo:stories-pdf [-- <out.pdf>] [--png <page.png>]: prints docs/DEMO_HISTORIAS_DE_USUARIO.md as an A4 PDF
// (docs/DEMO_HISTORIAS_DE_USUARIO.pdf by default) with Playwright's Chromium, or the demo's Chrome when that one is not
// installed. No pandoc and no Markdown package: the document uses only headings, paragraphs, lists (one level of nesting),
// numbered lists, blockquotes, rules, **bold**, *italic* and `code`, which the small converter below covers. --png also saves the whole
// document as one image at the PDF's text width, to check the layout.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const source = resolve(root, 'docs/DEMO_HISTORIAS_DE_USUARIO.md');
const args = process.argv.slice(2);
const pngAt = args.indexOf('--png');
const png = pngAt >= 0 ? resolve(args[pngAt + 1]) : null;
const out = resolve(args.find((a, i) => !a.startsWith('--') && (pngAt < 0 || i !== pngAt + 1)) ?? resolve(root, 'docs/DEMO_HISTORIAS_DE_USUARIO.pdf'));

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Inline Markdown: `code` first (its content is literal), then **bold** and *italic*. */
function inline(text) {
  return text
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 1
        ? `<code>${escape(part.slice(1, -1))}</code>`
        : escape(part)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
            .replace(/☐/g, '<span class="box">☐</span>'),
    )
    .join('');
}

/** Markdown → HTML for this document's subset. Lines continued with indentation join the item or paragraph above. */
function toHtml(markdown) {
  const html = [];
  let paragraph = [];
  let quote = [];
  // Open lists, innermost last: { indent, items: [string[]] } — an item is its lines plus nested HTML.
  const lists = [];

  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushQuote = () => {
    if (quote.length) html.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
    quote = [];
  };
  const renderList = (list) =>
    `<${list.tag}>${list.items
      .map((item) => `<li${list.tag === 'ul' && !item.text[0].startsWith('☐') ? ' class="dot"' : ''}>${inline(item.text.join(' '))}${item.children}</li>`)
      .join('')}</${list.tag}>`;
  const closeListsTo = (indent) => {
    while (lists.length && lists.at(-1).indent > indent) {
      const done = renderList(lists.pop());
      if (lists.length) lists.at(-1).items.at(-1).children += done;
      else html.push(done);
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushQuote();
    closeListsTo(-1);
  };

  for (const line of markdown.split('\n')) {
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const item = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flushParagraph();
      flushQuote();
      continue;
    }
    if (heading) {
      flushAll();
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (/^---+\s*$/.test(line)) {
      flushAll();
      html.push('<hr>');
    } else if (line.startsWith('>')) {
      flushParagraph();
      closeListsTo(-1);
      quote.push(line.replace(/^>\s?/, ''));
    } else if (item) {
      flushParagraph();
      flushQuote();
      const indent = item[1].length;
      closeListsTo(indent);
      const tag = item[2] === '-' ? 'ul' : 'ol';
      if (!lists.length || lists.at(-1).indent < indent) lists.push({ indent, tag, items: [] });
      lists.at(-1).items.push({ text: [item[3]], children: '' });
    } else if (lists.length && /^\s+\S/.test(line)) {
      lists.at(-1).items.at(-1).text.push(line.trim());
    } else if (quote.length) {
      quote.push(line.trim());
    } else {
      closeListsTo(-1);
      paragraph.push(line.trim());
    }
  }
  flushAll();
  return html.join('\n');
}

const css = `
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  html { font: 10.5pt/1.45 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1f2933; }
  body { margin: 0; }
  h1 { font-size: 20pt; color: #0b3d63; margin: 0 0 8pt; }
  h2 { font-size: 14.5pt; color: #0b3d63; border-bottom: 1.5pt solid #0b3d63; padding-bottom: 3pt; margin: 18pt 0 8pt;
       break-after: avoid; }
  h3 { font-size: 11.5pt; color: #12324a; margin: 13pt 0 4pt; break-after: avoid; }
  p { margin: 4pt 0; }
  ul { margin: 3pt 0 6pt; padding-left: 0; list-style: none; }
  ul ul { padding-left: 16pt; margin: 2pt 0; }
  ol { margin: 3pt 0 6pt; padding-left: 16pt; }
  li { margin: 2.5pt 0; padding-left: 0; break-inside: avoid; }
  li > ul > li { break-inside: avoid; }
  .box { font-size: 12pt; margin-right: 3pt; }
  li.dot { padding-left: 12pt; text-indent: -9pt; }
  li.dot::before { content: '•'; display: inline-block; width: 9pt; text-indent: 0; }
  blockquote { margin: 6pt 0; padding: 4pt 10pt; border-left: 3pt solid #8fb3d1; background: #f2f7fb; color: #33475b; }
  code { font: 9pt "SFMono-Regular", Menlo, Consolas, monospace; background: #f1f3f5; padding: 0 2pt; border-radius: 2pt; }
  hr { border: 0; border-top: 0.75pt solid #c9d3dc; margin: 12pt 0; }
  strong { color: #10202e; }
`;

const page = `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>Historias de usuario — Demo de Reclutamiento</title>
<style>${css}</style></head><body>${toHtml(readFileSync(source, 'utf8'))}</body></html>`;

/** Playwright's own Chromium when installed; otherwise the Chrome the guided demo uses (DEMO_CHROME, Google Chrome, Chromium). */
async function launch() {
  try {
    return await chromium.launch();
  } catch (e) {
    const chrome = [process.env.DEMO_CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      .find((p) => p && existsSync(p));
    if (!chrome) throw e;
    return chromium.launch({ executablePath: chrome });
  }
}

const browser = await launch();
try {
  const tab = await browser.newPage();
  await tab.setContent(page, { waitUntil: 'load' });
  await tab.pdf({
    path: out,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="width:100%;font:8pt Arial,sans-serif;color:#7b8794;text-align:center">Historias de usuario — Demo de Reclutamiento · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
  });
  console.log(`[demo] ${out}`);
  if (png) {
    // The text width of an A4 page with these margins at 96 dpi (210 − 32 mm), the whole length, in a page of its own.
    const view = await browser.newPage({ viewport: { width: 673, height: 1000 } });
    await view.setContent(page, { waitUntil: 'load' });
    await view.screenshot({ path: png, fullPage: true });
    console.log(`[demo] ${png}`);
  }
} finally {
  await browser.close();
}
