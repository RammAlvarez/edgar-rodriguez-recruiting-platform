// Start, stop and check the pieces of the demo environment. Background processes are detached, log to demo/.state/*.log
// and keep their ids in demo/.state/pids.json, so any later script (or a new terminal) can stop or restart them.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { COMPOSE_PROJECT, DATABASE, PORTS, PROJECT_ID, URLS, apiEnv, composeEnv, files, root, stateDir } from './config.mjs';

export const log = (message) => console.log(`[demo] ${message}`);

// ---------- process bookkeeping ----------

function readPids() {
  return existsSync(files.pids) ? JSON.parse(readFileSync(files.pids, 'utf8')) : {};
}
function writePids(pids) {
  writeFileSync(files.pids, JSON.stringify(pids, null, 2));
}
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

function startDetached(name, command, args, { cwd = root, env = process.env, logFile, append = true } = {}) {
  const out = openSync(logFile, append ? 'a' : 'w');
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', out, out] });
  child.unref();
  writePids({ ...readPids(), [name]: child.pid });
  return child.pid;
}

/** Stops a process this demo started (its whole process group) and waits for it to go. */
export async function stopProcess(name) {
  const pids = readPids();
  const pid = pids[name];
  if (pid && alive(pid)) {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      process.kill(pid, 'SIGTERM');
    }
    for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
    if (alive(pid)) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        /* gone */
      }
    }
  }
  delete pids[name];
  writePids(pids);
}

/** The process listening on a TCP port, if any (macOS / Linux lsof). */
export function listener(port) {
  try {
    return Number(execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' }).trim().split('\n')[0]) || null;
  } catch {
    return null;
  }
}

export async function waitFor(what, check, { timeoutMs = 120_000, intervalMs = 500 } = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      if (await check()) return;
    } catch {
      /* not yet */
    }
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(intervalMs);
  }
}

const httpOk = (url) => async () => (await fetch(url)).status < 500;

// ---------- containers (the repo's db/docker-compose.yml under its own project name and ports) ----------

const compose = (...args) =>
  execFileSync('docker', ['compose', '-p', COMPOSE_PROJECT, '-f', resolve(root, 'db/docker-compose.yml'), ...args], {
    cwd: root,
    env: composeEnv(),
    stdio: 'inherit',
  });

export const pgContainer = `${COMPOSE_PROJECT}-postgres-1`;
export const s3Container = `${COMPOSE_PROJECT}-minio-1`;

export async function startContainers() {
  log('containers (Postgres, MinIO)…');
  compose('up', '-d', '--wait', 'postgres', 'minio');
}
export function stopContainers() {
  compose('stop');
}

/** psql as the superuser inside the demo container (on `postgres`, so the app database can be dropped). */
export function psql(sql, database = 'postgres') {
  return execFileSync('docker', ['exec', '-i', pgContainer, 'psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], {
    encoding: 'utf8',
  }).trim();
}

export function migrate() {
  log('migrations…');
  execFileSync(
    'dotnet',
    ['ef', 'database', 'update', '--project', 'services/platform-api/src/Platform.Infrastructure', '--startup-project', 'services/platform-api/src/Platform.Infrastructure'],
    { cwd: root, env: { ...apiEnv(), MIGRATIONS_DATABASE_URL: apiEnv().MIGRATIONS_DATABASE_URL }, stdio: ['ignore', 'ignore', 'inherit'] },
  );
}

/** mc inside the demo MinIO container, with an alias for it. */
export function mc(...args) {
  // As root: the snapshot copies under /tmp/snap come in through `docker cp`, owned by root.
  // Root's mc config goes to /tmp: in the image's default (/.mc) a root-owned file stops MinIO's own entrypoint, which runs
  // mc as a regular user, from starting the container again.
  const run = (...a) => ['exec', '-u', '0', s3Container, 'mc', '--config-dir', '/tmp/mc-root', ...a];
  execFileSync('docker', run('alias', 'set', 'demo', 'http://localhost:9000', 'minioadmin', 'minioadmin'), { stdio: 'ignore' });
  return execFileSync('docker', run(...args), { encoding: 'utf8' });
}

// ---------- auth emulator ----------

function firebaseConfig() {
  const file = resolve(stateDir, 'firebase.demo.json');
  writeFileSync(
    file,
    JSON.stringify(
      {
        emulators: {
          auth: { host: '127.0.0.1', port: PORTS.auth },
          hub: { port: PORTS.authHub },
          logging: { port: PORTS.authLogging },
          ui: { enabled: false },
          singleProjectMode: true,
        },
      },
      null,
      2,
    ),
  );
  return file;
}

export async function startAuth() {
  log('auth emulator…');
  const args = ['firebase', 'emulators:start', '--only', 'auth', '--project', PROJECT_ID, '--config', firebaseConfig()];
  if (existsSync(resolve(files.authData, 'firebase-export-metadata.json'))) args.push('--import', files.authData);
  startDetached('auth', 'npx', args, { logFile: files.authLog });
  await waitFor('the auth emulator', httpOk(`${URLS.auth}/`));
}

export async function stopAuth() {
  await stopProcess('auth');
  const stray = listener(PORTS.auth);
  if (stray) process.kill(stray, 'SIGTERM');
  await waitFor('the auth emulator to stop', () => !listener(PORTS.auth) && !listener(PORTS.authHub), { timeoutMs: 30_000 });
}

/** Writes the emulator's accounts to `dir` (the hub's export, what `firebase emulators:export` does). */
export async function exportAuth(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // The hub sometimes drops the first connection after the emulator restarted: try a few times.
  let response;
  for (let attempt = 1; ; attempt++) {
    try {
      response = await fetch(`${URLS.authHub}/_admin/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Connection: 'close' },
        body: JSON.stringify({ path: dir, initiatedBy: 'export' }),
      });
      break;
    } catch (error) {
      if (attempt === 4) throw error;
      await sleep(1000);
    }
  }
  if (!response.ok) throw new Error(`Auth emulator export failed: ${response.status} ${await response.text()}`);
}

/** Empties the emulator's accounts (a fresh demo). */
export async function clearAuth() {
  await fetch(`${URLS.auth}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
}

// ---------- API ----------

const apiDll = () => resolve(files.apiBuild, 'bin/Platform.Api/debug/Platform.Api.dll');

function newestMtime(dir, skip = /(?:^|\/)(?:bin|obj|node_modules|\.angular)(?:\/|$)/) {
  let newest = 0;
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = resolve(d, entry.name);
      if (skip.test(p)) continue;
      if (entry.isDirectory()) walk(p);
      else newest = Math.max(newest, statSync(p).mtimeMs);
    }
  };
  walk(dir);
  return newest;
}

/** Builds the API into demo/.state/api-build (its own bin and obj, apart from `npm run api`'s watch) when the source changed. */
export function buildApi({ force = false } = {}) {
  const stamp = resolve(files.apiBuild, '.stamp');
  const source = newestMtime(resolve(root, 'services/platform-api/src'));
  if (!force && existsSync(apiDll()) && existsSync(stamp) && Number(readFileSync(stamp, 'utf8')) >= source) return;
  log('building the API…');
  execFileSync('dotnet', ['build', 'services/platform-api/src/Platform.Api', '-c', 'Debug', '--artifacts-path', files.apiBuild, '-v', 'q', '-nologo'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  writeFileSync(stamp, String(source));
}

export async function startApi() {
  buildApi();
  log('API…');
  startDetached('api', 'dotnet', [apiDll()], { cwd: resolve(apiDll(), '..'), env: apiEnv(), logFile: files.apiLog });
  await waitFor('the API', async () => (await fetch(`${URLS.api}/health`)).ok);
}

export async function stopApi() {
  await stopProcess('api');
  const stray = listener(PORTS.api);
  if (stray) process.kill(stray, 'SIGTERM');
  await waitFor('the API to stop', () => !listener(PORTS.api), { timeoutMs: 30_000 });
}

// ---------- apps ----------

const APPS = ['admin', 'candidates', 'clients'];

/** `ng build` of each app into demo/.state/dist when apps/ or libs/ changed since the last demo build. */
export function buildApps({ force = false } = {}) {
  const stamp = resolve(files.dist, '.stamp');
  const source = Math.max(newestMtime(resolve(root, 'apps')), newestMtime(resolve(root, 'libs')));
  if (!force && existsSync(stamp) && Number(readFileSync(stamp, 'utf8')) >= source) return;
  for (const app of APPS) {
    log(`building ${app}…`);
    execFileSync('npx', ['ng', 'build', app, '--configuration', 'development', '--output-path', resolve(files.dist, app)], {
      cwd: root,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  writeFileSync(stamp, String(source));
}

export async function startApps() {
  buildApps();
  log('apps…');
  startDetached('apps', process.execPath, [resolve(root, 'demo/lib/static-server.mjs')], { logFile: files.appsLog });
  await waitFor('the apps', httpOk(`${URLS.admin}/config.json`));
}

export async function stopApps() {
  await stopProcess('apps');
}

// ---------- database ----------

export const databaseExists = (name) => psql(`SELECT 1 FROM pg_database WHERE datname = '${name}'`) === '1';

/** Replaces the app database with a copy of `template` (the API must be stopped: no open connections). */
export function cloneDatabase(template, target = DATABASE) {
  psql(`DROP DATABASE IF EXISTS ${target} WITH (FORCE)`);
  psql(`CREATE DATABASE ${target} TEMPLATE ${template}`);
  psql(`GRANT CONNECT, TEMPORARY ON DATABASE ${target} TO platform_api, platform_readonly`);
  psql(`GRANT CONNECT, CREATE ON DATABASE ${target} TO platform_owner`);
}
