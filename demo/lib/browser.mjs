// The presenter's browser: one Chrome window the demo starts itself, with a debugging (CDP) port, reused by every test run
// and every story file (Playwright's UI mode starts a new run per file). Its profile lives in demo/.state, so the main
// user's session survives between runs. Other roles open their own windows (new contexts) in the same browser.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { PORTS, files } from './config.mjs';
import { listener } from './stack.mjs';

const CHROME_PATHS = [
  process.env.DEMO_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

/** The flags Playwright itself uses to keep Chrome quiet: no first-run, no infobars, no translate, no keychain prompt. */
const FLAGS = [
  '--test-type',
  '--disable-infobars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-search-engine-choice-screen',
  '--disable-features=Translate,OptimizationHints,MediaRouter,DialMediaRouteProvider,AutofillServerCommunication,PasswordManagerOnboarding',
  '--disable-sync',
  '--disable-component-update',
  '--disable-background-networking',
  '--disable-client-side-phishing-detection',
  '--disable-default-apps',
  '--disable-popup-blocking',
  '--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble',
  '--password-store=basic',
  '--use-mock-keychain',
  '--no-service-autorun',
  '--window-position=40,40',
  '--window-size=1440,900',
];

export const cdpUrl = () => `http://127.0.0.1:${PORTS.cdp}`;

/** Starts the demo Chrome unless it is already listening on the CDP port. */
export async function ensureBrowser() {
  if (listener(PORTS.cdp)) return;
  const chrome = CHROME_PATHS.find((p) => existsSync(p));
  if (!chrome) throw new Error('Google Chrome not found: set DEMO_CHROME to a Chrome or Chromium executable.');
  const child = spawn(chrome, [`--remote-debugging-port=${PORTS.cdp}`, `--user-data-dir=${files.browserProfile}`, ...FLAGS, 'about:blank'], {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${cdpUrl()}/json/version`)).ok) return;
    } catch {
      /* starting */
    }
    await sleep(100);
  }
  throw new Error('The demo Chrome did not open its debugging port.');
}

/** Closes the demo Chrome (only the process on the CDP port; the demo stack keeps running). */
export async function closeBrowser() {
  const pid = listener(PORTS.cdp);
  if (!pid) return;
  process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 50 && listener(PORTS.cdp); i++) await sleep(100);
}
