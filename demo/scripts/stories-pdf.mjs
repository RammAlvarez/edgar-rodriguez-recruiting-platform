#!/usr/bin/env node
// npm run demo:stories-pdf [-- <out.pdf>] [--png <page.png>]: prints docs/DEMO_HISTORIAS_DE_USUARIO.md as an A4 PDF
// (docs/DEMO_HISTORIAS_DE_USUARIO.pdf by default) with Playwright's Chromium, or the demo's Chrome when that one is not
// installed. No pandoc and no Markdown package: the document uses only headings, paragraphs, lists (one level of nesting),
// numbered lists, blockquotes, rules, tables, links, lines of images, **bold**, *italic* and `code`, which the small converter below
// covers. An image whose file name ends in «-celular» is laid out as a phone, and in «-recorte» as a small dialog. --png also saves the whole document as one image at
// the PDF's text width, to check the layout.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
            .replace(/\[([^\]]+)\]\((https?:[^)]+|#[^)]+)\)/g, '<a href="$2">$1</a>')
            // A link to a file of the repository goes nowhere from a PDF: its text is enough.
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/☐ ◇/g, '<span class="box"></span><span class="off">◇</span>')
            .replace(/☐/g, '<span class="box"></span>'),
    )
    .join('');
}

/** GitHub's heading anchors, so the index's links work in the PDF too. */
const slug = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replaceAll(' ', '-');

/** A line of images: phones side by side, screens at the full width. */
function figures(line) {
  const all = [...line.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map(([, alt, src]) => {
    const file = resolve(dirname(source), src);
    if (!existsSync(file)) throw new Error(`Missing image: ${src}`);
    const kind = /-celular\.\w+$/.test(src) ? 'phone' : /-recorte\.\w+$/.test(src) ? 'small' : 'wide';
    return `<figure class="${kind}"><img src="${pathToFileURL(file).href}" alt="${escape(alt)}"><figcaption>${escape(alt)}</figcaption></figure>`;
  });
  return `<div class="figs">${all.join('')}</div>`;
}

const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));

/** Markdown → HTML for this document's subset. Lines continued with indentation join the item or paragraph above. */
function toHtml(markdown) {
  const html = [];
  let paragraph = [];
  let quote = [];
  let table = [];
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
  const flushTable = () => {
    if (table.length) {
      const [head, , ...body] = table;
      const row = (tag) => (line) => `<tr>${cells(line).map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
      html.push(`<table><thead>${row('th')(head)}</thead><tbody>${body.map(row('td')).join('')}</tbody></table>`);
    }
    table = [];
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
    flushTable();
    closeListsTo(-1);
  };

  for (const line of markdown.split('\n')) {
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const item = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flushParagraph();
      flushQuote();
      flushTable();
      continue;
    }
    if (line.startsWith('![')) {
      flushAll();
      html.push(figures(line));
      continue;
    }
    if (line.startsWith('|')) {
      if (!table.length) flushAll();
      table.push(line);
      continue;
    }
    if (heading) {
      flushAll();
      const level = heading[1].length;
      html.push(`<h${level} id="${slug(heading[2])}">${inline(heading[2])}</h${level}>`);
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
  // Each story (an h3 and what follows it) stays on one page when it fits; the first of a chapter goes with the chapter's heading.
  return html.join('\n').replace(/(?:<h2[^>]*>[^\n]*\n<blockquote>[^\n]*\n)?<h3[\s\S]*?(?=<h[123][ >]|<hr>|$(?![\s\S]))/g, '<section>$&</section>');
}

// The same look as docs/GUIA_DE_USO.pdf.
const css = `
  @page { size: A4; margin: 17mm 16mm 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.5 "Helvetica Neue", Arial, sans-serif; color: #1f2933; }
  h1 { font-size: 21pt; line-height: 1.2; color: #0b3d63; margin: 0 0 8pt; }
  h2 { font-size: 18pt; color: #0b3d63; border-bottom: 2pt solid #0b3d63; padding-bottom: 4pt; margin: 0 0 10pt;
       break-before: page; break-after: avoid; }
  h2#índice { break-before: auto; margin-top: 18pt; font-size: 15pt; }
  h3 { font-size: 13.5pt; color: #0b3d63; margin: 20pt 0 4pt; break-after: avoid; }
  p { margin: 5pt 0; orphans: 3; widows: 3; }
  h3 + p { break-after: avoid; font-size: 9pt; color: #616e7c; margin: 0 0 5pt; }
  a { color: #0b5cad; text-decoration: none; }
  ul { margin: 5pt 0; padding-left: 0; list-style: none; }
  ul ul { padding-left: 16pt; margin: 2pt 0; }
  ol { margin: 5pt 0; padding-left: 20pt; }
  li { margin: 4pt 0; break-inside: avoid; }
  ul > li { padding-left: 15pt; text-indent: -15pt; }
  ul > li > ul { text-indent: 0; }
  .box { display: inline-block; width: 9pt; height: 9pt; border: 1pt solid #52606d; border-radius: 2pt; margin: 0 6pt 0 0;
         vertical-align: -1pt; text-indent: 0; }
  .off { color: #b45309; }
  li.dot { padding-left: 12pt; text-indent: -9pt; }
  li.dot::before { content: '•'; display: inline-block; width: 9pt; text-indent: 0; }
  .figs { display: flex; justify-content: center; align-items: flex-start; gap: 8mm; margin: 8pt 0 11pt; break-inside: avoid; }
  figure { margin: 0; break-inside: avoid; text-align: center; }
  figure img { display: block; width: 100%; height: auto; border: .75pt solid #cbd5df; border-radius: 4pt; }
  section { break-inside: avoid; }
  .wide { width: calc(var(--fit, 1) * 152mm); }
  .small { width: calc(var(--fit, 1) * 88mm); }
  .phone { width: 50mm; flex: none; }
  figcaption { font-size: 8.5pt; line-height: 1.35; color: #616e7c; margin-top: 3pt; }
  table { border-collapse: collapse; width: 100%; margin: 7pt 0 11pt; font-size: 9pt; line-height: 1.4; break-inside: avoid; }
  th { background: #0b3d63; color: #fff; text-align: left; }
  th, td { border: .6pt solid #cbd5df; padding: 4pt 6pt; vertical-align: top; }
  td:first-child { white-space: nowrap; }
  tbody tr:nth-child(even) { background: #f5f8fb; }
  blockquote { margin: 9pt 0; padding: 5pt 11pt; border-left: 3pt solid #8fb3d1; background: #f2f7fb; break-inside: avoid; }
  code { font: 9pt Menlo, monospace; background: #eef1f4; padding: 0 2pt; border-radius: 2pt; }
  hr { display: none; }
  h2#índice + table { break-inside: auto; font-size: 8.5pt; line-height: 1.25; }
  h2#índice + table td { padding: 1.2pt 6pt; }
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
// A file, not setContent: only a file: page may load the document's images.
const work = mkdtempSync(join(tmpdir(), 'stories-pdf-'));
const url = pathToFileURL(join(work, 'stories.html')).href;
writeFileSync(join(work, 'stories.html'), page);
try {
  // The text area of the page: A4 less the margins of @page, at 96 dpi.
  const area = { width: Math.floor((178 / 25.4) * 96), height: Math.floor((262 / 25.4) * 96) };
  const tab = await browser.newPage({ viewport: area });
  await tab.emulateMedia({ media: 'print' });
  await tab.goto(url, { waitUntil: 'load' });
  // A story that runs a little over its page gets smaller screens (down to 68 %) rather than a page with one image.
  await tab.evaluate((height) => {
    for (const story of document.querySelectorAll('section')) {
      const fits = (k) => {
        story.style.setProperty('--fit', String(k));
        return story.getBoundingClientRect().height <= height - 12;
      };
      let k = 1;
      while (!fits(k) && k > 0.68) k -= 0.02;
      if (!fits(k)) story.style.removeProperty('--fit');
    }
  }, area.height);
  await tab.pdf({
    path: out,
    preferCSSPageSize: true,
    printBackground: true,
    outline: true,
    tagged: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="width:100%;font:8pt Arial,sans-serif;color:#7b8794;text-align:center">Historias de usuario — Demo de Reclutamiento · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
  console.log(`[demo] ${out}`);
  if (png) {
    // The text width of an A4 page with these margins at 96 dpi (210 − 32 mm), the whole length, in a page of its own.
    const view = await browser.newPage({ viewport: { width: 673, height: 1000 } });
    await view.goto(url, { waitUntil: 'load' });
    await view.screenshot({ path: png, fullPage: true });
    console.log(`[demo] ${png}`);
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
