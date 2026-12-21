import { describe, expect, it } from 'vitest';
import { routes } from '../app.routes';
import { DigestToggle, digestChecked, digestToast } from './digest-toggle';

describe('«Recibir resumen diario» (PLAN D146)', () => {
  it('says what changes', () => {
    expect(digestToast(true)).toContain('un correo al día');
    expect(digestToast(false)).toContain('Ya no recibirás el resumen diario');
  });

  it('shows off until the preference loads, then what was saved (review round 1)', () => {
    expect(digestChecked(undefined)).toBe(false);
    expect(digestChecked(null)).toBe(false);
    expect(digestChecked({ dailyDigest: true })).toBe(true);
    expect(digestChecked({ dailyDigest: false })).toBe(false);
  });

  it('is in the account menu of the portal, loaded lazily', async () => {
    const shell = routes.find((r) => r.path === '' && r.children)!;
    const load = shell.data!['menuExtra'] as () => Promise<unknown>;
    expect(await load()).toBe(DigestToggle);
  });
});
