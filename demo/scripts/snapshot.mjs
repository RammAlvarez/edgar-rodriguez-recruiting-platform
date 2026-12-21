#!/usr/bin/env node
// npm run demo:snapshot -- <name>  saves the current demo state (database, accounts, documents) as <name>.
// npm run demo:restore -- <name>   puts it back (a few seconds; restarts the API and the auth emulator).
// npm run demo:restore -- --list   lists the snapshots.
import { listSnapshots, restoreSnapshot, saveSnapshot } from '../lib/snapshots.mjs';

const [command, name] = process.argv.slice(2);
if (command === 'restore' && (name === '--list' || !name)) {
  console.log(listSnapshots().join('\n') || '(no snapshots)');
} else if (!name) {
  console.error(`usage: npm run demo:${command} -- <name>`);
  process.exit(2);
} else if (command === 'save') {
  await saveSnapshot(name);
} else {
  await restoreSnapshot(name);
}
