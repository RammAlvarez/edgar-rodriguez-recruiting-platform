#!/usr/bin/env node
// npm run demo:ui: Playwright's UI mode for presenting. Each step waits for «Continuar ▶» (DEMO_PAUSE=1) and every click
// waits DEMO_STEP_MS (600 by default) with its target outlined. Set either to change it: DEMO_STEP_MS=0 npm run demo:ui.
import { playwright } from './playwright.mjs';

process.exit(
  playwright(['--ui', ...process.argv.slice(2)], {
    DEMO_PAUSE: process.env.DEMO_PAUSE ?? '1',
    DEMO_STEP_MS: process.env.DEMO_STEP_MS ?? '600',
  }),
);
