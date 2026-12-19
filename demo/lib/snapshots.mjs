// Snapshots of the demo state: the database (a template copy inside the demo Postgres), the auth emulator's accounts (its
// export) and the documents in the demo MinIO. A snapshot named after a section is the state *before* that section runs:
// `demo:restore -- C` leaves the demo ready to present section C.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { files } from './config.mjs';
import { cloneDatabase, databaseExists, exportAuth, log, mc, psql, s3Container, startApi, startAuth, stopApi, stopAuth } from './stack.mjs';

const BUCKETS = ['documents', 'exports'];
export const snapshotDb = (name) => `snap_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
const snapshotDir = (name) => resolve(files.snapshots, name);

export function listSnapshots() {
  return psql("SELECT datname FROM pg_database WHERE datname LIKE 'snap\\_%' ORDER BY 1")
    .split('\n')
    .filter(Boolean)
    .map((d) => d.slice(5));
}

export async function saveSnapshot(name) {
  const started = Date.now();
  const dir = snapshotDir(name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await exportAuth(resolve(dir, 'auth'));
  // A template copy needs the database without connections: the API pauses for a few seconds.
  await stopApi();
  psql(`DROP DATABASE IF EXISTS ${snapshotDb(name)}`);
  psql(`CREATE DATABASE ${snapshotDb(name)} TEMPLATE platform`);
  await startApi();
  for (const bucket of BUCKETS) {
    execFileSync('docker', ['exec', '-u', '0', s3Container, 'rm', '-rf', `/tmp/snap/${bucket}`]);
    execFileSync('docker', ['exec', '-u', '0', s3Container, 'mkdir', '-p', `/tmp/snap/${bucket}`]);
    mc('mirror', '--quiet', '--overwrite', `demo/${bucket}`, `/tmp/snap/${bucket}`);
  }
  execFileSync('docker', ['cp', `${s3Container}:/tmp/snap`, resolve(dir, 's3')]);
  if (existsSync(files.mfa)) cpSync(files.mfa, resolve(dir, 'mfa.json'));
  writeFileSync(files.current, name);
  log(`snapshot «${name}» saved in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

export async function restoreSnapshot(name) {
  const started = Date.now();
  const dir = snapshotDir(name);
  if (!databaseExists(snapshotDb(name)) || !existsSync(resolve(dir, 'auth'))) {
    throw new Error(`No snapshot «${name}». Saved: ${listSnapshots().join(', ') || 'none'} (npm run demo:prepare creates them).`);
  }
  await stopApi();
  await stopAuth();
  rmSync(files.authData, { recursive: true, force: true });
  cpSync(resolve(dir, 'auth'), files.authData, { recursive: true });
  cloneDatabase(snapshotDb(name));
  execFileSync('docker', ['exec', '-u', '0', s3Container, 'rm', '-rf', '/tmp/snap']);
  execFileSync('docker', ['cp', resolve(dir, 's3'), `${s3Container}:/tmp/snap`]);
  for (const bucket of BUCKETS) mc('mirror', '--quiet', '--overwrite', '--remove', `/tmp/snap/${bucket}`, `demo/${bucket}`);
  if (existsSync(resolve(dir, 'mfa.json'))) cpSync(resolve(dir, 'mfa.json'), files.mfa);
  else rmSync(files.mfa, { force: true });
  await startAuth();
  await startApi();
  writeFileSync(files.current, name);
  log(`snapshot «${name}» restored in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
