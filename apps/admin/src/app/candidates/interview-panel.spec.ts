import { describe, expect, it } from 'vitest';
import { clashMessage } from './interview-panel';

describe('clashMessage (PLAN D120)', () => {
  it('names the person, the other interview in Monterrey time and its vacante', () => {
    expect(clashMessage('Diana López', { scheduledAt: new Date('2026-12-22T16:00:00Z'), openingName: 'HEB – Cajero' })).toBe(
      'Ojo: Diana López ya tiene una entrevista el 22/12/2026 10:00 (HEB – Cajero).',
    );
  });
});
