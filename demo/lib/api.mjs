// The demo API, auth emulator and «mailbox», for the seed and for the stories' setup steps.
// Locally no email is sent: the API (Development) writes each one to its log, and the emulator keeps the sign-in links.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { API_KEY, INTERNAL_SECRET, PROJECT_ID, URLS, files } from './config.mjs';

/** The password of every account the demo creates with one (invented, local emulator only). */
export const DEMO_PASSWORD = 'demo-reclutamiento';

const identity = (method) => `${URLS.auth}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=${API_KEY}`;

async function post(url, body, headers = {}) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { ok: response.ok, status: response.status, body: await response.json().catch(() => ({})) };
}

/** Creates (or finds) a verified emulator account with the demo password. */
export async function signUp(email, displayName) {
  let r = await post(identity('signUp'), { email, password: DEMO_PASSWORD, displayName, returnSecureToken: true });
  if (!r.ok && r.body?.error?.message === 'EMAIL_EXISTS') r = await post(identity('signInWithPassword'), { email, password: DEMO_PASSWORD, returnSecureToken: true });
  if (!r.ok) throw new Error(`Emulator sign-up of ${email} failed: ${JSON.stringify(r.body)}`);
  await post(`${URLS.auth}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:update`, { localId: r.body.localId, emailVerified: true }, { Authorization: 'Bearer owner' });
  return r.body.localId;
}

/** Signs in with the demo password: { idToken, refreshToken, localId, expiresIn }. */
/** Whether a password-setup link (the admin app's «Define tu contraseña», PLAN D113) still has a usable one-time code. */
export async function setupLinkWorks(link) {
  const code = link ? new URL(link).searchParams.get('codigo') : null;
  if (!code) return false;
  return (await post(identity('resetPassword'), { oobCode: code })).ok;
}

export async function signIn(email, password = DEMO_PASSWORD) {
  const r = await post(identity('signInWithPassword'), { email, password, returnSecureToken: true });
  if (!r.ok) throw new Error(`Emulator sign-in of ${email} failed: ${JSON.stringify(r.body)}`);
  return r.body;
}

export async function internal(path, payload) {
  return post(`${URLS.api}/internal/${path}`, payload, { 'X-Internal-Secret': INTERNAL_SECRET });
}

/** A `/v1` client for one user. A 409 (already there) is returned, not thrown. */
export function client(token) {
  return async function api(method, path, payload) {
    const response = await fetch(`${URLS.api}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok && response.status !== 409) throw new Error(`${method} ${path} failed (${response.status}): ${JSON.stringify(body)}`);
    return body;
  };
}

/** The API as `email` (an account with the demo password). Staff with the verificación en dos pasos are not supported. */
export async function as(email) {
  return client((await signIn(email)).idToken);
}

// ---------- mailbox ----------

/** The emails the API «sent» since it started logging: { to, subject, text, at }, oldest first. */
export function mails() {
  const out = [];
  for (const line of readFileSync(files.apiLog, 'utf8').split('\n')) {
    if (!line.includes('Email (not sent')) continue;
    try {
      const entry = JSON.parse(line);
      if (entry.To && entry.Subject !== undefined) out.push({ to: entry.To, subject: entry.Subject, text: entry.Text ?? '', at: entry['@t'] });
    } catch {
      /* a line that is not JSON */
    }
  }
  return out;
}

/** Waits for the newest email to `to` (optionally whose subject contains `subject`) sent after `since` (ISO time). */
export async function waitForMail(to, { subject, since, timeoutMs = 20_000 } = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const found = mails()
      .filter((m) => m.to.toLowerCase() === to.toLowerCase() && (!subject || m.subject.includes(subject)) && (!since || m.at >= since))
      .at(-1);
    if (found) return found;
    if (Date.now() > until) throw new Error(`No email to ${to}${subject ? ` («${subject}»)` : ''}.`);
    await sleep(300);
  }
}

export const firstLink = (text) => /https?:\/\/[^\s)>"]+/.exec(text)?.[0] ?? null;

/** The newest sign-in or password link the emulator holds for `email` (requestType EMAIL_SIGNIN, PASSWORD_RESET…). */
export async function waitForOobLink(email, { requestType = 'EMAIL_SIGNIN', after = 0, timeoutMs = 20_000 } = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const r = await fetch(`${URLS.auth}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
    const codes = ((await r.json()).oobCodes ?? []).filter((c) => c.email?.toLowerCase() === email.toLowerCase() && c.requestType === requestType);
    if (codes.length > after) return codes.at(-1).oobLink;
    if (Date.now() > until) throw new Error(`No ${requestType} link for ${email}.`);
    await sleep(300);
  }
}

export async function oobCount(email, requestType = 'EMAIL_SIGNIN') {
  const r = await fetch(`${URLS.auth}/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
  return ((await r.json()).oobCodes ?? []).filter((c) => c.email?.toLowerCase() === email.toLowerCase() && c.requestType === requestType).length;
}

// ---------- TOTP (the verificación en dos pasos) ----------


function base32(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/[\s=]/g, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** The 6-digit code an authenticator app would show now for a base32 secret. */
export function totp(secret, at = Date.now()) {
  const step = Math.floor(at / 30_000);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', base32(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, '0');
}
