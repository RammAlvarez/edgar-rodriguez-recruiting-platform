// Runs Playwright on the demo config with the demo's environment defaults.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { root } from '../lib/config.mjs';

export const SECTIONS = ['A', 'B', 'C', 'D', 'E'];

/** The story file of a section (A → stories/A-*.demo.ts). */
export const sectionFile = (section) => `stories/${section.toUpperCase()}-`;

export function playwright(args, env = {}) {
  const result = spawnSync('npx', ['playwright', 'test', '-c', resolve(root, 'demo/playwright.config.ts'), ...args], {
    cwd: resolve(root, 'demo'),
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  return result.status ?? 1;
}
