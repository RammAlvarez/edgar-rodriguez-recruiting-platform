import { describe, expect, it } from 'vitest';
import { visibilityChip } from './visibility';

describe('visibility chip (PLAN D144)', () => {
  it('names the portal users in the header', () => {
    expect(visibilityChip(true, 2).label).toBe('Visible para el cliente · 2 usuarios');
    expect(visibilityChip(true, '1').label).toBe('Visible para el cliente · 1 usuario');
    expect(visibilityChip(true, 0).label).toBe(
      'Visible para el cliente · sin usuarios en el portal',
    );
    expect(visibilityChip(true, 0).tooltip).toContain('cuando invites');
  });

  it('says «Oculta» when the client does not see it', () => {
    expect(visibilityChip(false, 3).label).toBe('Oculta al cliente');
    expect(visibilityChip(false, 3).tone).toBe('');
  });

  it('is short in tables', () => {
    expect(visibilityChip(true, undefined, true).label).toBe('Visible');
    expect(visibilityChip(false, undefined, true).label).toBe('Oculta');
    expect(visibilityChip(true).label).toBe('Visible para el cliente');
  });
});
