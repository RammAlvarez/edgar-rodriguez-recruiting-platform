import { describe, expect, it } from 'vitest';
import type { NotificationDto } from '../data/api-types';
import { groupByDay } from './notification-bell';

const item = (id: string, createdAt: string): NotificationDto =>
  ({ id, kind: 'document_uploaded', title: id, body: null, link: null, createdAt: new Date(createdAt), read: false }) as NotificationDto;

describe('groupByDay (PLAN D141)', () => {
  // 20 December 2026, 10:00 in Monterrey (16:00 UTC).
  const now = new Date('2026-12-20T16:00:00Z');

  it('puts the items under Hoy, Ayer or their date in Monterrey', () => {
    const days = groupByDay(
      [
        item('a', '2026-12-20T15:00:00Z'),
        // 23:30 on the 19th in Monterrey, already the 20th in UTC: still «Ayer».
        item('b', '2026-12-20T05:30:00Z'),
        item('c', '2026-12-17T18:00:00Z'),
      ],
      now,
    );
    expect(days.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([
      ['Hoy', ['a']],
      ['Ayer', ['b']],
      ['17/12/2026', ['c']],
    ]);
  });

  it('gives nothing for no items', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});
