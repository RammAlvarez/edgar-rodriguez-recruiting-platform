#!/usr/bin/env node
// npm run demo:env [-- --fresh]: starts the demo environment (containers, auth emulator, API, apps) on its own ports.
// The first run (or --fresh) creates the database, seeds the starting point and saves it as snapshot «base».
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { PORTS, URLS, files } from '../lib/config.mjs';
import { saveSnapshot } from '../lib/snapshots.mjs';
import { databaseExists, listener, log, mc, migrate, pgContainer, psql, startApi, startApps, startAuth, startContainers, stopApi, stopAuth } from '../lib/stack.mjs';
import { seed } from './seed.mjs';

const fresh = process.argv.includes('--fresh');

await startContainers();
if (fresh) {
  log('fresh start: dropping the demo database, accounts, documents and snapshots…');
  await stopApi();
  await stopAuth();
  for (const name of psql("SELECT datname FROM pg_database WHERE datname LIKE 'snap\\_%'").split('\n').filter(Boolean)) psql(`DROP DATABASE ${name}`);
  rmSync(files.authData, { recursive: true, force: true });
  rmSync(files.snapshots, { recursive: true, force: true });
  rmSync(files.current, { force: true });
  for (const bucket of ['documents', 'exports']) mc('rm', '--recursive', '--force', '--quiet', `demo/${bucket}`);
}
const empty = !databaseExists('platform') || psql("SELECT to_regclass('platform.users') IS NULL", 'platform') === 't';
if (fresh || empty) {
  // An empty database with the roles and grants of db/roles.sql (what the container's init script does on a new volume).
  psql('DROP DATABASE IF EXISTS platform WITH (FORCE)');
  psql('CREATE DATABASE platform');
  execFileSync('docker', ['exec', pgContainer, 'psql', '-U', 'postgres', '-d', 'platform', '-v', 'ON_ERROR_STOP=1', '-q',
    '-v', 'owner_password=platform_owner', '-v', 'api_password=platform_api', '-v', 'readonly_password=platform_readonly',
    '-f', '/docker-entrypoint-initdb.d/roles.sql.inc'], { stdio: ['ignore', 'ignore', 'inherit'] });
}
migrate();
if (!listener(PORTS.auth)) await startAuth();
if (!listener(PORTS.api)) await startApi();
if (!databaseExists('snap_base')) {
  log('seeding the starting point…');
  await seed();
  await saveSnapshot('base');
}
if (!listener(PORTS.admin)) await startApps();

log('ready:');
log(`  Administración ${URLS.admin}`);
log(`  Candidatos     ${URLS.candidates}`);
log(`  Clientes       ${URLS.clients}`);
log(`  API ${URLS.api} · auth emulator ${URLS.auth} · Postgres localhost:${PORTS.db} · MinIO localhost:${PORTS.s3}`);
log('next: npm run demo:prepare (all snapshots), then npm run demo:ui');
