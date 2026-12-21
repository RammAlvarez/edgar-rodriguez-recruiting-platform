/**
 * Shared helpers for the guided demo. Stories never call `.click()` / `goto` directly: they use `click`, `fill`, `opcion`,
 * `pestana`, `navega` and `paso`, which show the caption, wait `DEMO_STEP_MS` with the next target outlined, and type
 * visibly. Environment (demo/README.md):
 *   DEMO_PAUSE=1         each `paso` waits for «Continuar ▶» (UI mode sets it)
 *   DEMO_AUTOCONTINUE=1  Playwright clicks «Continuar» itself (checks nothing covers it)
 *   DEMO_STEP_MS=<ms>    wait before each click, navigation and move to a field, with the target outlined
 *   DEMO_SLOWMO=<ms>     Playwright slowMo (0 when DEMO_STEP_MS is set, unless given)
 *   DEMO_TYPE_MS=<ms>    delay between typed keys (35 by default; 0 in demo:prepare)
 *   DEMO_PREPARE=1       demo:prepare: no pauses, no delays
 */
import { type Browser, type BrowserContext, type Locator, type Page, test as base, chromium, expect } from '@playwright/test';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { DEMO_PASSWORD, signIn, totp, waitForMail } from '../lib/api.mjs';
import { ensureBrowser, cdpUrl } from '../lib/browser.mjs';
import { API_KEY, PROJECT_ID, URLS, files } from '../lib/config.mjs';

const PREPARE = process.env.DEMO_PREPARE === '1';
const PAUSE = process.env.DEMO_PAUSE === '1' && !PREPARE;
const AUTOCONTINUE = process.env.DEMO_AUTOCONTINUE === '1';
const STEP_MS = PREPARE ? 0 : Number(process.env.DEMO_STEP_MS ?? 0);
const SLOWMO = PREPARE ? 0 : Number(process.env.DEMO_SLOWMO ?? (STEP_MS ? 0 : 150));
const TYPE_MS = PREPARE ? 0 : Number(process.env.DEMO_TYPE_MS ?? 35);

export { expect };
export const PRESENTADOR = { email: 'demo@demo.test', nombre: 'Administrador Demo' };

// ---------------------------------------------------------------- windows

interface Ventana {
  context: BrowserContext;
  page: Page;
}

export interface Demo {
  browser: Browser;
  /** The presenter's window (the browser's own profile: its session survives between runs). */
  main: Page;
  /** Another role's window or a phone, opened once per run and kept until the run ends. */
  ventana(nombre: string, opciones?: { telefono?: boolean }): Promise<Page>;
}

let fronted: Page | null = null;
/** Brings a window to the front when the story moves to it (the audience follows the active window). */
async function alFrente(page: Page): Promise<void> {
  if (fronted === page) return;
  await page.bringToFront();
  fronted = page;
}

/** Window position and size through CDP (a context's window opens where Chrome likes). */
async function colocar(page: Page, bounds: { left: number; top: number; width: number; height: number }): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const { windowId } = (await cdp.send('Browser.getWindowForTarget')) as { windowId: number };
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { ...bounds, windowState: 'normal' } });
  await cdp.detach();
}

export const test = base.extend<{ demo: Demo }, { demoWorker: Demo }>({
  demoWorker: [
    // eslint-disable-next-line no-empty-pattern -- a worker fixture with no dependencies (Playwright's required shape)
    async ({}, use) => {
      await ensureBrowser();
      const browser = await chromium.connectOverCDP(cdpUrl(), { slowMo: SLOWMO });
      const context = browser.contexts()[0];
      const main = context.pages().find((p) => !p.isClosed()) ?? (await context.newPage());
      const ventanas = new Map<string, Ventana>();
      const demo: Demo = {
        browser,
        main,
        async ventana(nombre, opciones = {}) {
          const known = ventanas.get(nombre);
          if (known && !known.page.isClosed()) return known.page;
          const phone = opciones.telefono;
          const ctx = await browser.newContext(
            phone
              ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'es-MX' }
              : { viewport: null, locale: 'es-MX' },
          );
          const page = await ctx.newPage();
          const offset = 60 + 40 * ventanas.size;
          await colocar(page, phone ? { left: 980, top: 40, width: 420, height: 960 } : { left: offset + 40, top: offset, width: 1360, height: 860 }).catch(() => undefined);
          ventanas.set(nombre, { context: ctx, page });
          return page;
        },
      };
      await use(demo);
      for (const v of ventanas.values()) await v.context.close().catch(() => undefined);
      // Disconnects only: the presenter's Chrome stays open for the next run (demo:stop closes it).
      await browser.close();
    },
    { scope: 'worker' },
  ],
  demo: async ({ demoWorker }, use) => {
    pasos = 0;
    await use(demoWorker);
  },
  page: async ({ demoWorker }, use) => {
    await use(demoWorker.main);
  },
});

// ---------------------------------------------------------------- caption

let pasos = 0;

/**
 * The caption, in the browser's top layer (a popover) so dialogs and menus never cover it; it re-raises itself when they open.
 * Its content sits in a closed shadow root, so the stories' text and role locators never match the caption itself.
 */
async function caption(page: Page, args: { titulo: string; texto: string; numero: number | null; pausa: boolean; tipo: 'paso' | 'preparado' }): Promise<void> {
  await page.evaluate((a) => {
    type Host = HTMLElement & { raise?: () => void };
    const w = window as unknown as { __demoCaptionRoot?: ShadowRoot };
    let el = document.getElementById('demo-caption') as Host | null;
    if (!el || !w.__demoCaptionRoot) {
      el?.remove();
      el = document.createElement('div') as Host;
      el.id = 'demo-caption';
      el.setAttribute('popover', 'manual');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = [
        'position:fixed', 'inset:auto 16px 16px auto', 'margin:0', 'padding:0', 'border:0', 'background:transparent',
        'max-width:min(520px, calc(100vw - 32px))', 'overflow:visible', 'pointer-events:none',
      ].join(';');
      w.__demoCaptionRoot = el.attachShadow({ mode: 'closed' });
      document.body.append(el);
      const host = el;
      const raise = () => {
        if (host.matches(':popover-open')) {
          host.hidePopover();
          host.showPopover();
        }
      };
      host.raise = raise;
      let queued = false;
      const later = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          raise();
        });
      };
      document.addEventListener('toggle', (e) => e.target !== host && (e as ToggleEvent).newState === 'open' && later(), true);
      new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === 'attributes' && m.target !== host) return later();
          for (const n of m.addedNodes) {
            if (n !== host && n instanceof Element && (n.matches('[popover],dialog,.cdk-overlay-pane,.cdk-overlay-container') || n.querySelector('[popover],dialog,.cdk-overlay-pane'))) return later();
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'popover'] });
    }
    const root = w.__demoCaptionRoot!;
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    const badge = a.tipo === 'preparado' ? '<span class="badge">Preparado para la demo</span> ' : '';
    const numero = a.numero ? `<b class="num">Paso ${a.numero}</b> · ` : '';
    root.innerHTML = `<style>
        .box { padding:14px 18px; border-radius:12px; background:rgba(17,24,39,.94); color:#fff; font:15px/1.45 system-ui,-apple-system,sans-serif; box-shadow:0 10px 30px rgba(0,0,0,.35); }
        .title { font-size:12px; letter-spacing:.02em; color:#cbd5e1; margin-bottom:4px; }
        .num { color:#93c5fd; }
        .badge { background:#f59e0b; color:#111; border-radius:6px; padding:1px 6px; font-size:12px; font-weight:600; }
        .actions { text-align:right; margin-top:10px; }
        button { pointer-events:auto; cursor:pointer; border:0; border-radius:8px; padding:7px 14px; background:#3b82f6; color:#fff; font:600 14px system-ui,sans-serif; }
      </style>
      <div class="box"><div class="title">${esc(a.titulo)}</div><div>${badge}${numero}${esc(a.texto)}</div>${
        a.pausa ? '<div class="actions"><button id="demo-continuar" type="button">Continuar ▶</button></div>' : ''
      }</div>`;
    const host = el;
    host.dataset.state = a.pausa ? 'waiting' : 'shown';
    root.getElementById('demo-continuar')?.addEventListener('click', () => {
      host.dataset.state = 'continued';
      root.querySelector('.actions')?.remove();
    });
    if (host.matches(':popover-open')) host.raise!();
    else host.showPopover();
  }, args);
}

async function esperarContinuar(page: Page): Promise<void> {
  if (!PAUSE) return;
  if (AUTOCONTINUE) {
    // A real click at the button's place: it fails (the state stays «waiting») if anything covers the button.
    await page.waitForTimeout(150);
    const box = await page.evaluate(() => {
      const r = (window as unknown as { __demoCaptionRoot?: ShadowRoot }).__demoCaptionRoot?.getElementById('demo-continuar')?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    if (!box) throw new Error('«Continuar» is not on the page.');
    await page.mouse.click(box.x, box.y);
    await page.waitForFunction(() => document.getElementById('demo-caption')?.dataset.state !== 'waiting', null, { timeout: 5_000 }).catch(() => {
      throw new Error('«Continuar» could not be clicked: something covers the caption.');
    });
    return;
  }
  await page.waitForFunction(() => document.getElementById('demo-caption')?.dataset.state !== 'waiting', null, { timeout: 0, polling: 200 });
}

const titulo = () => test.info().title;

/** A numbered step: its caption, and with DEMO_PAUSE a «Continuar ▶» to wait for. */
export async function paso(page: Page, texto: string): Promise<void> {
  pasos += 1;
  const numero = pasos;
  await test.step(`Paso ${numero}: ${texto}`, async () => {
    await alFrente(page);
    await caption(page, { titulo: titulo(), texto, numero, pausa: PAUSE, tipo: 'paso' });
    await esperarContinuar(page);
  });
}

/** Setup the story needs but does not demonstrate (done through the API, out of sight), announced as such. */
export async function preparado<T>(page: Page, texto: string, accion: () => Promise<T>): Promise<T> {
  return test.step(`Preparado: ${texto}`, async () => {
    await alFrente(page);
    await caption(page, { titulo: titulo(), texto, numero: null, pausa: false, tipo: 'preparado' });
    const result = await accion();
    await caption(page, { titulo: titulo(), texto: `${texto} ✓`, numero: null, pausa: PAUSE, tipo: 'preparado' });
    await esperarContinuar(page);
    return result;
  });
}

/** A short note on the caption without a new step number (e.g. «Llegó el correo…»). */
export async function nota(page: Page, texto: string): Promise<void> {
  await alFrente(page);
  await caption(page, { titulo: titulo(), texto, numero: null, pausa: false, tipo: 'paso' });
}

// ---------------------------------------------------------------- actions

/** Outlines the next target and waits DEMO_STEP_MS, so the audience sees where the next action happens. */
async function senalar(target: Locator): Promise<void> {
  await alFrente(target.page());
  await target.waitFor({ state: 'visible' });
  if (!STEP_MS) return;
  await target.scrollIntoViewIfNeeded().catch(() => undefined);
  await target
    .evaluate((el: HTMLElement) => {
      el.dataset.demoOutline = el.style.outline;
      el.style.outline = '3px solid #f59e0b';
      el.style.outlineOffset = '2px';
    })
    .catch(() => undefined);
  await target.page().waitForTimeout(STEP_MS);
  await target
    .evaluate((el: HTMLElement) => {
      el.style.outline = el.dataset.demoOutline ?? '';
      el.style.outlineOffset = '';
      delete el.dataset.demoOutline;
    })
    .catch(() => undefined);
}

export async function click(target: Locator): Promise<void> {
  await senalar(target);
  await target.click();
}

/** Types into a field visibly (DEMO_TYPE_MS per key), replacing what was there. */
export async function fill(target: Locator, value: string): Promise<void> {
  await senalar(target);
  // Date and time inputs take the value whole (typing key by key does not work on them).
  if (/^(date|datetime-local|time|month)$/.test((await target.getAttribute('type')) ?? '')) {
    await target.fill(value);
    return;
  }
  // Focus, not click: on a phone a long floating label can sit over its own input.
  await target.focus();
  await target.fill('');
  if (TYPE_MS && value) await target.pressSequentially(value, { delay: TYPE_MS });
  else await target.fill(value);
}

/** Pastes a long text into a field at once (a person pastes it; typing it key by key would take minutes). */
export async function pega(target: Locator, value: string): Promise<void> {
  await senalar(target);
  await target.focus();
  await target.fill(value);
}

/** Picks an option of a mat-select or a native select (the option itself is not delayed: the list is already open). */
export async function opcion(select: Locator, option: string | RegExp): Promise<void> {
  await senalar(select);
  if ((await select.evaluate((el) => el.tagName)) === 'SELECT') {
    await select.selectOption(typeof option === 'string' ? { label: option } : { label: (await select.locator('option').allTextContents()).find((t) => option.test(t))! });
    return;
  }
  await select.click();
  const page = select.page();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).first().click();
}

/** Closes an open multi-select list (one Escape, then waits for it to go: a second Escape would close the form). */
export async function cerrarLista(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('.mat-mdc-select-panel')).toHaveCount(0);
}

/** Ticks a checkbox / toggle (if not ticked yet). */
export async function marcar(target: Locator, valor = true): Promise<void> {
  await senalar(target);
  await target.setChecked(valor);
}

/** Types at the cursor (a rich-text editor), visibly. */
export async function escribe(page: Page, texto: string): Promise<void> {
  await page.keyboard.type(texto, { delay: TYPE_MS });
}

/**
 * Drags a kanban card to a column (CDK drag-and-drop needs real mouse steps). Outlines the card, then the column, during
 * DEMO_STEP_MS.
 */
export async function arrastrar(card: Locator, columna: Locator): Promise<void> {
  await senalar(card);
  const page = card.page();
  const from = (await card.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + 30, { steps: 5 });
  await senalar(columna);
  const to = (await columna.boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + Math.min(to.height / 2, 120), { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

export async function pestana(page: Page, nombre: string | RegExp): Promise<void> {
  const tab = page.getByRole('tab', { name: nombre });
  // A long tab bar (Catálogos, 13 tabs) pages by moving its labels with CSS; Playwright's scroll-into-view also scrolls the
  // label container and leaves the tab under the side menu. A DOM click selects it, and the tab bar then brings it into view.
  await tab.waitFor();
  if (STEP_MS) await page.waitForTimeout(STEP_MS);
  await tab.evaluate((e) => (e as HTMLElement).click());
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Goes to an absolute URL, unless the window is there already. */
export async function navega(page: Page, url: string): Promise<void> {
  await alFrente(page);
  const same = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
  if (same(page.url(), url)) return;
  if (STEP_MS) await page.waitForTimeout(STEP_MS);
  await page.goto(url);
}

/** Closes whatever dialog, menu or side panel the previous story left open. */
export async function cerrarTodo(page: Page): Promise<void> {
  for (let i = 0; i < 4; i++) {
    // Only dialogs and menus: a toast is an overlay too, and Escape with the focus in the side menu would close the menu.
    const open = await page.locator('mat-dialog-container:visible, .mat-mdc-menu-panel:visible, .mat-mdc-select-panel:visible, .mat-mdc-autocomplete-panel:visible').count();
    if (!open) return;
    // A side panel with typed data asks «¿Descartar los cambios?» when it closes: what the last story left is dropped.
    const descartar = page.getByRole('dialog', { name: '¿Descartar los cambios?' }).getByRole('button', { name: 'Descartar' });
    if (await descartar.isVisible()) await descartar.click();
    else await page.keyboard.press('Escape');
    // Let the closing animation end before counting again (an overlay still closing must not take a second Escape).
    await page.waitForTimeout(450);
  }
}

/** Waits for a toast (snackbar) with this text. */
export async function aviso(page: Page, texto: string | RegExp): Promise<void> {
  await expect(page.locator('mat-snack-bar-container, .mat-mdc-snack-bar-container').filter({ hasText: texto }).first()).toBeVisible();
}

// ---------------------------------------------------------------- sessions

const AUTH_KEY = `firebase:authUser:${API_KEY}:[DEFAULT]`;

async function identity(method: string, body: object): Promise<Record<string, unknown>> {
  const r = await fetch(`${URLS.auth}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await r.json()) as Record<string, unknown>;
  if (!r.ok) throw new Error(`${method}: ${JSON.stringify(json)}`);
  return json;
}

/** Tokens for an account: with the demo password (staff), or through an email link (candidates and clients). */
export async function tokens(email: string): Promise<{ idToken: string; refreshToken: string; expiresIn: string }> {
  try {
    return (await signIn(email)) as { idToken: string; refreshToken: string; expiresIn: string };
  } catch {
    await identity('sendOobCode', { requestType: 'EMAIL_SIGNIN', email, continueUrl: URLS.candidates, canHandleCodeInApp: true });
    const r = await fetch(`${URLS.auth}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
    const codes = ((await r.json()) as { oobCodes: { email: string; oobCode: string; requestType: string }[] }).oobCodes;
    const code = codes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN').at(-1)!;
    return (await identity('signInWithEmailLink', { email, oobCode: code.oobCode })) as { idToken: string; refreshToken: string; expiresIn: string };
  }
}

/**
 * Signs a window in as `email` without showing a login (only logins that are part of a story appear): writes the session the
 * Firebase SDK keeps in IndexedDB, at the app's origin, then opens `url`.
 */
export async function sesion(page: Page, email: string, url: string): Promise<void> {
  const t = await tokens(email);
  const info = (await identity('lookup', { idToken: t.idToken })) as { users: Record<string, unknown>[] };
  const u = info.users[0];
  const value = {
    uid: u.localId,
    email: u.email,
    emailVerified: u.emailVerified ?? false,
    displayName: u.displayName ?? null,
    isAnonymous: false,
    providerData: ((u.providerUserInfo as Record<string, unknown>[]) ?? []).map((p) => ({
      providerId: p.providerId,
      uid: p.rawId ?? p.email,
      displayName: p.displayName ?? null,
      email: p.email ?? null,
      phoneNumber: null,
      photoURL: null,
    })),
    stsTokenManager: { refreshToken: t.refreshToken, accessToken: t.idToken, expirationTime: Date.now() + Number(t.expiresIn) * 1000 },
    createdAt: String(u.createdAt ?? Date.now()),
    lastLoginAt: String(u.lastLoginAt ?? Date.now()),
    apiKey: API_KEY,
    appName: '[DEFAULT]',
  };
  const origin = new URL(url).origin;
  await page.goto(`${origin}/config.json`);
  await page.evaluate(
    ({ key, value }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('firebaseLocalStorageDb', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('firebaseLocalStorage', 'readwrite');
          tx.objectStore('firebaseLocalStorage').put({ fbase_key: key, value });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { key: AUTH_KEY, value },
  );
  // The apps keep the session in localStorage (browserLocalPersistence); IndexedDB is the SDK's default store.
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: AUTH_KEY, value });
  // The app's first API answer (its session: /v1/me in the admin app, the portal's own data in the others).
  const me = page.waitForResponse((r) => r.url().startsWith(`${URLS.api}/v1/`), { timeout: 20_000 }).catch(() => null);
  await page.goto(url);
  await me;
  await page.waitForTimeout(400);
}

/** Signs a window out without showing it (clears the SDK's session at the app's origin). */
export async function sinSesion(page: Page, url: string): Promise<void> {
  await page.goto(`${new URL(url).origin}/config.json`);
  await page.evaluate(
    (key) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('firebaseLocalStorageDb', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
        open.onerror = () => resolve();
        open.onsuccess = () => {
          const tx = open.result.transaction('firebaseLocalStorage', 'readwrite');
          tx.objectStore('firebaseLocalStorage').delete(key);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    AUTH_KEY,
  );
  await page.evaluate((key) => {
    localStorage.removeItem(key);
    sessionStorage.clear();
  }, AUTH_KEY);
  await page.goto(url);
}

// ---------- verificación en dos pasos

function mfaKeys(): Record<string, string> {
  return existsSync(files.mfa) ? (JSON.parse(readFileSync(files.mfa, 'utf8')) as Record<string, string>) : {};
}
export function guardarClaveMfa(email: string, secret: string): void {
  writeFileSync(files.mfa, JSON.stringify({ ...mfaKeys(), [email]: secret.replace(/\s+/g, '') }, null, 2));
}
const lastStep = new Map<string, number>();
/**
 * The code an authenticator app would show now for `email` (the key the story saved when it turned the verification on).
 * The API refuses a code twice, so a second code in the same 30-second step waits for the next one.
 */
export async function codigoMfa(email: string): Promise<string> {
  const secret = mfaKeys()[email];
  if (!secret) throw new Error(`No saved key for ${email}'s verificación en dos pasos.`);
  let step = Math.floor(Date.now() / 30_000);
  if (lastStep.get(email) === step) {
    await new Promise((r) => setTimeout(r, (step + 1) * 30_000 - Date.now() + 200));
    step += 1;
  }
  lastStep.set(email, step);
  return totp(secret);
}

/**
 * The presenter's window, signed in, on the admin app: restores the session if a snapshot or a story left it signed out, and
 * types the verificación en dos pasos code if this sign-in asks for it. Navigates only when not on the admin app already.
 */
export async function presentador(page: Page, url = `${URLS.admin}/inicio`): Promise<void> {
  await alFrente(page);
  await cerrarTodo(page).catch(() => undefined);
  if (!page.url().startsWith(URLS.admin)) await page.goto(url);
  const shell = page.locator('mat-sidenav');
  const entrar = page.getByRole('button', { name: 'Entrar' });
  const verificar = page.getByRole('button', { name: 'Continuar' }).and(page.locator('form button'));
  await expect(shell.or(entrar).or(verificar).first()).toBeVisible({ timeout: 20_000 });
  // A page can look signed in with a session the auth emulator no longer knows (a snapshot restored after it was issued):
  // it would sign out at the next reload. Check the saved refresh token, and sign in again if it is gone.
  if (await entrar.isVisible() || !(await sesionVigente(page))) {
    await sesion(page, PRESENTADOR.email, url);
    await expect(shell.or(verificar).first()).toBeVisible({ timeout: 20_000 });
  }
  // The verified-code record lives in the database, so a restored snapshot can drop it while the page, idle since before the
  // restore, still looks signed in: it would land on /verificacion at its next request, in the middle of a story. Ask the
  // API now with the page's own token, and enter the code before the story starts.
  if (!page.url().includes('/verificacion') && (await faltaCodigo(page))) {
    // A fresh sign-in, rather than a jump to /verificacion with a session the restored emulator may refuse at reload.
    await sesion(page, PRESENTADOR.email, url);
    await expect(shell.or(verificar).first()).toBeVisible({ timeout: 20_000 });
    await page.waitForURL(/\/verificacion/, { timeout: 5_000 }).catch(() => undefined);
  }
  if (page.url().includes('/verificacion')) {
    await page.getByLabel('Código').fill(await codigoMfa(PRESENTADOR.email));
    await verificar.click();
    await expect(shell).toBeVisible();
  }
  // A run stopped in the middle of HU-A9 leaves the tab in «Ver como reclutador» (kept in sessionStorage).
  const cubriendo = page.locator('.cover-banner').getByRole('button', { name: 'Salir' });
  if (await cubriendo.isVisible()) await cubriendo.click();
  if (!page.url().startsWith(url) && url !== `${URLS.admin}/inicio`) await page.goto(url);
}

/** Whether the API wants the verificación en dos pasos code for the page's current session (PLAN D89). */
async function faltaCodigo(page: Page): Promise<boolean> {
  const token = await page.evaluate(async (key) => {
    const raw = localStorage.getItem(key);
    return raw ? ((JSON.parse(raw) as { stsTokenManager?: { accessToken?: string } }).stsTokenManager?.accessToken ?? null) : null;
  }, AUTH_KEY);
  if (!token) return false;
  const r = await fetch(`${URLS.api}/v1/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return false;
  const me = (await r.json()) as { mfaEnabled?: boolean; mfaVerified?: boolean };
  return !!me.mfaEnabled && !me.mfaVerified;
}

/**
 * Whether the session the window keeps (Firebase's localStorage or IndexedDB record) still works against the auth
 * emulator. Both tokens are tried: a restored emulator can still refresh an old token yet refuse its ID token at
 * `accounts:lookup`, which is what the SDK calls at the next page load, and that signs the page out mid-story (HU-A9).
 */
async function sesionVigente(page: Page): Promise<boolean> {
  type Tokens = { accessToken?: string; refreshToken?: string } | null;
  const local = await page.evaluate((key) => localStorage.getItem(key), AUTH_KEY);
  const tokens: Tokens = local
    ? ((JSON.parse(local) as { stsTokenManager?: Tokens }).stsTokenManager ?? null)
    : await page.evaluate(
        (key) =>
          new Promise<{ accessToken?: string; refreshToken?: string } | null>((resolve) => {
            const open = indexedDB.open('firebaseLocalStorageDb', 1);
            open.onerror = () => resolve(null);
            open.onupgradeneeded = () => open.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
            open.onsuccess = () => {
              const get = open.result.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').get(key);
              get.onsuccess = () => resolve(get.result?.value?.stsTokenManager ?? null);
              get.onerror = () => resolve(null);
            };
          }),
        AUTH_KEY,
      );
  if (!tokens?.refreshToken || !tokens.accessToken) return false;
  const lookup = await fetch(`${URLS.auth}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: tokens.accessToken }),
  });
  if (!lookup.ok) return false;
  const r = await fetch(`${URLS.auth}/securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken }),
  });
  return r.ok;
}

/** A link of the admin app's side menu (Inicio, Vacantes, Clientes…). */
export async function menu(page: Page, nombre: string): Promise<void> {
  await click(page.locator('mat-sidenav').getByRole('link', { name: nombre, exact: true }));
}

/** The open side panel or dialog (create/edit forms are dialogs docked to the right). */
export const panel = (page: Page): Locator => page.getByRole('dialog').last();

// ---------------------------------------------------------------- mailbox

/**
 * Shows an email the API «sent» (locally, the API writes it to its log) in a «Correo» window, like the person's inbox, and
 * returns its first link. `since` keeps an older email to the same person from being shown.
 */
export async function correo(demo: Demo, para: string, asunto: string, since?: string): Promise<{ link: string | null; texto: string; asunto: string }> {
  const mail = await waitForMail(para, { subject: asunto, since });
  await mostrarCorreo(demo, para, mail.subject, mail.text, mail.at);
  return { link: /https?:\/\/[^\s)>"]+/.exec(mail.text)?.[0] ?? null, texto: mail.text, asunto: mail.subject };
}

/** Shows a message in the «Correo» window (also the sign-in links the auth emulator holds instead of emailing them). */
export async function mostrarCorreo(demo: Demo, para: string, asunto: string, texto: string, at = new Date().toISOString()): Promise<Page> {
  const page = await demo.ventana('correo');
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const body = esc(texto).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>');
  await alFrente(page);
  await page.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Correo · ${esc(para)}</title></head>
    <body style="margin:0;font:15px/1.5 system-ui,-apple-system,sans-serif;background:#f3f4f6;color:#111">
      <div style="max-width:720px;margin:32px auto;background:#fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,.08);overflow:hidden">
        <div style="padding:14px 22px;background:#1f2937;color:#e5e7eb;font-size:13px">Bandeja de entrada de <b>${esc(para)}</b> · correo de la demo (no se envía)</div>
        <div style="padding:22px">
          <div style="font-size:20px;font-weight:600;margin-bottom:4px">${esc(asunto)}</div>
          <div style="color:#6b7280;font-size:13px;margin-bottom:18px">Para: ${esc(para)} · ${new Date(at).toLocaleString('es-MX')}</div>
          <div style="word-break:break-word">${body}</div>
        </div>
      </div>
    </body></html>`);
  return page;
}

/** Now, as the API writes it in the log (ISO), to wait only for emails sent after this moment. */
export const ahora = (): string => new Date(Date.now() - 1000).toISOString();

export { DEMO_PASSWORD, URLS };
export type { Page, Locator };
