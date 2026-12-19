#!/usr/bin/env node
// Serves the three demo builds (demo/.state/dist/<app>) on the demo ports, with a SPA fallback and a config.json that points
// at the demo API and auth emulator. One process for the three apps; started and stopped by demo:env / demo:stop.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { API_KEY, PORTS, PROJECT_ID, URLS, files } from './config.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

const runtimeConfig = JSON.stringify({
  apiUrl: URLS.api,
  auth: { apiKey: API_KEY, authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID, emulatorUrl: URLS.auth },
});

function serve(app, port) {
  const base = resolve(files.dist, app, 'browser');
  createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    if (path === '/config.json') {
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache' });
      res.end(runtimeConfig);
      return;
    }
    let file = normalize(join(base, path));
    if (!file.startsWith(base) || !existsSync(file) || statSync(file).isDirectory()) file = join(base, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(res);
  }).listen(port, 'localhost', () => console.log(`${app}: http://localhost:${port}`));
}

serve('admin', PORTS.admin);
serve('candidates', PORTS.candidates);
serve('clients', PORTS.clients);
