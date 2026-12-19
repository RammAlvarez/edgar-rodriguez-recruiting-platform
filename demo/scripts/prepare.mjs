#!/usr/bin/env node
// npm run demo:prepare [-- <from>]: runs the sections in order, fast, saving each one's snapshot first (snapshot X = the
// state before section X), and «fin» after the last. Starts from «base» (or from snapshot <from>). Ends restored to the
// first section prepared, ready to present; --keep stays at «fin».
import { restoreSnapshot, saveSnapshot } from '../lib/snapshots.mjs';
import { SECTIONS, playwright, sectionFile } from './playwright.mjs';

const args = process.argv.slice(2);
const from = (args.find((a) => !a.startsWith('--')) ?? 'A').toUpperCase();
if (!SECTIONS.includes(from)) {
  console.error(`Unknown section ${from}: ${SECTIONS.join(', ')}`);
  process.exit(2);
}

const timings = [];
await restoreSnapshot(from === 'A' ? 'base' : from);
for (const section of SECTIONS.slice(SECTIONS.indexOf(from))) {
  await saveSnapshot(section);
  const started = Date.now();
  const status = playwright([sectionFile(section)], { DEMO_PREPARE: '1', DEMO_PAUSE: '0' });
  timings.push(`${section}: ${((Date.now() - started) / 1000).toFixed(0)} s`);
  if (status !== 0) {
    console.error(`[demo] section ${section} failed; snapshots up to ${section} are saved.`);
    process.exit(status);
  }
}
await saveSnapshot('fin');
console.log(`[demo] prepared: ${timings.join(' · ')}`);
if (!args.includes('--keep')) await restoreSnapshot(from);
