#!/usr/bin/env node
// npm run demo:run -- <section> [more playwright args]: runs one section (or all, with no section) without the UI, from its
// snapshot, and puts back the snapshot you were working from afterwards. For rehearsals and checks:
//   npm run demo:run -- B                                   fast
//   DEMO_STEP_MS=600 DEMO_PAUSE=1 DEMO_AUTOCONTINUE=1 npm run demo:run -- B   at demo speed, clicking «Continuar» itself
//   npm run demo:run -- B -g "HU-R4"                        one story (from the section's snapshot; the story's own setup only)
import { readFileSync, existsSync } from 'node:fs';
import { files } from '../lib/config.mjs';
import { restoreSnapshot } from '../lib/snapshots.mjs';
import { SECTIONS, playwright, sectionFile } from './playwright.mjs';

const args = process.argv.slice(2);
const section = args[0] && SECTIONS.includes(args[0].toUpperCase()) ? args.shift().toUpperCase() : null;
const working = existsSync(files.current) ? readFileSync(files.current, 'utf8').trim() : null;
const keep = args.includes('--keep');
const rest = args.filter((a) => a !== '--keep');

const started = Date.now();
await restoreSnapshot(section ?? 'A');
const status = playwright(section ? [sectionFile(section), ...rest] : rest);
console.log(`[demo] ${section ? `section ${section}` : 'all sections'}: ${((Date.now() - started) / 1000).toFixed(0)} s, ${status === 0 ? 'passed' : 'FAILED'}`);
if (!keep && working) await restoreSnapshot(working);
process.exit(status);
