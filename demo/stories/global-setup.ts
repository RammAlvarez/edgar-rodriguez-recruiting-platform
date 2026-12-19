import { URLS } from '../lib/config.mjs';

/** The demo environment must be up (npm run demo:env): say so instead of failing at the first story. */
export default async function globalSetup(): Promise<void> {
  try {
    if ((await fetch(`${URLS.api}/health`)).ok && (await fetch(`${URLS.admin}/config.json`)).ok) return;
  } catch {
    /* down */
  }
  throw new Error('The demo environment is not running: npm run demo:env');
}
