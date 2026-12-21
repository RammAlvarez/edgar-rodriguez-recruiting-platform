import { describe, expect, it } from 'vitest';
import { routes } from '../app.routes';
import { DigestToggle, digestToast } from './digest-toggle';

describe('«Recibir resumen diario» (PLAN D146)', () => {
  it('says what changes', () => {
    expect(digestToast(true)).toContain('un correo al día');
    expect(digestToast(false)).toContain('Ya no recibirás el resumen diario');
  });

  it('is in the account menu of the portal, loaded lazily', async () => {
    const shell = routes.find((r) => r.path === '' && r.children)!;
    const load = shell.data!['menuExtra'] as () => Promise<unknown>;
    expect(await load()).toBe(DigestToggle);
  });
});
