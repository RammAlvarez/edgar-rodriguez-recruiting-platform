// The demo environment: its own containers, auth emulator, API and apps, on ports apart from the normal local stack, so a
// demo run never writes to the development database. Every demo script and the stories read their addresses from here.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const demoDir = resolve(root, 'demo');
/** Git-ignored: logs, process ids, snapshots, the browser profile and the saved session. */
export const stateDir = resolve(demoDir, '.state');
mkdirSync(stateDir, { recursive: true });

const port = (name, fallback) => Number(process.env[name] ?? fallback);

export const PORTS = {
  db: port('DEMO_DB_PORT', 5444),
  s3: port('DEMO_S3_PORT', 9010),
  s3Console: port('DEMO_S3_CONSOLE_PORT', 9011),
  auth: port('DEMO_AUTH_PORT', 9299),
  authHub: port('DEMO_AUTH_HUB_PORT', 4420),
  authLogging: port('DEMO_AUTH_LOGGING_PORT', 4520),
  api: port('DEMO_API_PORT', 5090),
  admin: port('DEMO_ADMIN_PORT', 4320),
  candidates: port('DEMO_CANDIDATES_PORT', 4321),
  clients: port('DEMO_CLIENTS_PORT', 4322),
  cdp: port('DEMO_CDP_PORT', 9333),
};

export const PROJECT_ID = 'demo-reclutamiento';
export const COMPOSE_PROJECT = 'recruiting-demo';
export const API_KEY = 'demo-api-key';
export const INTERNAL_SECRET = 'demo-internal-secret-0123456789-abcdef';

export const URLS = {
  api: `http://localhost:${PORTS.api}`,
  admin: `http://localhost:${PORTS.admin}`,
  candidates: `http://localhost:${PORTS.candidates}`,
  clients: `http://localhost:${PORTS.clients}`,
  auth: `http://127.0.0.1:${PORTS.auth}`,
  authHub: `http://127.0.0.1:${PORTS.authHub}`,
};

export const DATABASE = 'platform';
export const dbUrl = (role = 'platform_api', database = DATABASE) => `postgres://${role}:${role}@localhost:${PORTS.db}/${database}`;

/** The API's environment: built from scratch, so nothing from the repo's .env (normal ports) leaks in. */
export function apiEnv() {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DOTNET_ROOT: process.env.DOTNET_ROOT ?? '',
    ASPNETCORE_ENVIRONMENT: 'Development',
    ASPNETCORE_URLS: URLS.api,
    DATABASE_URL: dbUrl(),
    MIGRATIONS_DATABASE_URL: dbUrl('platform_owner'),
    INTERNAL_SECRET,
    API_URL: URLS.api,
    FIREBASE_PROJECT_ID: PROJECT_ID,
    FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORTS.auth}`,
    S3_ENDPOINT: `http://localhost:${PORTS.s3}`,
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'minioadmin',
    S3_SECRET_ACCESS_KEY: 'minioadmin',
    S3_BUCKET_DOCUMENTS: 'documents',
    S3_BUCKET_EXPORTS: 'exports',
    S3_FORCE_PATH_STYLE: 'true',
    APP_ORIGINS: [URLS.admin, URLS.candidates, URLS.clients].join(','),
    ADMIN_APP_URL: URLS.admin,
    CANDIDATES_APP_URL: URLS.candidates,
    CLIENTS_APP_URL: URLS.clients,
    EMAIL_FROM: 'Plataforma (demo) <no-reply@localhost>',
    // The demo moves fast through the API in setup steps: no request limits.
    RATE_LIMIT_PORTAL_PER_MINUTE: '0',
    RATE_LIMIT_STAFF_PER_MINUTE: '0',
    RATE_LIMIT_UPLOADS_PER_HOUR: '0',
    RATE_LIMIT_PROFILE_PER_10_MINUTES: '0',
    RATE_LIMIT_COMMENTS_PER_HOUR: '0',
  };
}

/** The env docker compose gets: the repo's compose file, the demo's project name and ports. */
export function composeEnv() {
  return {
    ...process.env,
    PLATFORM_DB_PORT: String(PORTS.db),
    PLATFORM_S3_PORT: String(PORTS.s3),
    PLATFORM_S3_CONSOLE_PORT: String(PORTS.s3Console),
  };
}

export const files = {
  apiLog: resolve(stateDir, 'api.log'),
  authLog: resolve(stateDir, 'auth.log'),
  appsLog: resolve(stateDir, 'apps.log'),
  pids: resolve(stateDir, 'pids.json'),
  apiBuild: resolve(stateDir, 'api-build'),
  dist: resolve(stateDir, 'dist'),
  authData: resolve(stateDir, 'auth-current'),
  snapshots: resolve(stateDir, 'snapshots'),
  browserProfile: resolve(stateDir, 'chrome-profile'),
  session: resolve(stateDir, 'session.json'),
  current: resolve(stateDir, 'current-snapshot.txt'),
  /** The verificación en dos pasos keys the stories turned on, by email (part of each snapshot). */
  mfa: resolve(stateDir, 'mfa.json'),
};
