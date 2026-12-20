import { describe, expect, it } from 'vitest';
import { daysSince, isActiveApplication, isActiveOpening } from './work-queue';

describe('work queues (PLAN D142)', () => {
  it('keeps applications in process and vacantes abiertas or en proceso under «Activas»', () => {
    expect((['new', 'contacted', 'interview', 'suitable'] as const).every((stage) => isActiveApplication({ stage }))).toBe(true);
    expect((['hired', 'not_suitable', 'discarded'] as const).some((stage) => isActiveApplication({ stage }))).toBe(false);
    expect((['open', 'in_progress'] as const).every((status) => isActiveOpening({ status }))).toBe(true);
    expect((['filled', 'paused', 'cancelled'] as const).some((status) => isActiveOpening({ status }))).toBe(false);
  });

  it('counts whole days since a stage change', () => {
    const now = new Date('2027-01-10T12:00:00Z');
    expect(daysSince('2027-01-04T15:00:00Z', now)).toBe(5);
    expect(daysSince('2027-01-10T11:00:00Z', now)).toBe(0);
    expect(daysSince(null, now)).toBeNull();
  });
});
