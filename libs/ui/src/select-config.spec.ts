import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every non-spec `.ts` file under `dir`. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [path] : [];
  });
}

/** The relative modules a file imports, resolved to their `.ts` files. */
function relativeImports(file: string, text: string): string[] {
  return [...text.matchAll(/from '(\.{1,2}\/[^']+)'/g)]
    .map((m) => resolve(dirname(file), m[1]))
    .flatMap((base) => [`${base}.ts`, join(base, 'index.ts')].filter((p) => existsSync(p)).slice(0, 1));
}

/**
 * PLAN D62 keeps `providePlatformSelect` out of the apps' root providers, so each component that renders a `mat-option` with a
 * null value («Todos», «Ninguno», «Sin …») must provide it itself; without it the null option is never shown as the selection
 * (review round 2: Bancos' «Layout de alta masiva» «Ninguno»).
 */
describe('providePlatformSelect', () => {
  it('is provided by every component that renders a null mat-option', () => {
    const missing: string[] = [];
    for (const app of ['admin', 'clients', 'candidates']) {
      for (const file of sources(`apps/${app}/src`)) {
        const text = readFileSync(file, 'utf8');
        if (!text.includes('<mat-option')) continue;
        const nullOption =
          /\[value\]="null"/.test(text) ||
          /value:\s*null\b/.test(text) ||
          relativeImports(file, text).some((dep) => /value:\s*null\b/.test(readFileSync(dep, 'utf8')));
        if (nullOption && !text.includes('providePlatformSelect()')) missing.push(file);
      }
    }
    expect(missing).toEqual([]);
  });
});
