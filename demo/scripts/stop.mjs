#!/usr/bin/env node
// npm run demo:stop [-- --browser]: stops the demo environment (browser, apps, API, auth emulator, containers). The data stays:
// the next demo:env starts where this one left. --browser closes only the demo browser window.
import { closeBrowser } from '../lib/browser.mjs';
import { log, stopApi, stopApps, stopAuth, stopContainers } from '../lib/stack.mjs';

await closeBrowser();
if (!process.argv.includes('--browser')) {
  await stopApps();
  await stopApi();
  await stopAuth();
  stopContainers();
}
log('stopped');
