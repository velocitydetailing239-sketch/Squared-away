import { describe, expect, it } from 'vitest';
import { autoPostRecurring, dueItems, occurrences, upcomingItems } from './recurring';
import type { Recurring } from './types';
import { makeData } from '../test/helpers';

const rent: Recurring = {
  id: 'r1', name: 'Rent', kind: 'expense', categoryId: 'rent', amount: 100_000,
  schedule: { freq: 'monthly', day: 1 }, startDate: '2026-03-01', autoPost: true, skipped: [], active: true,
};

describe('schedules', () => {
  it('clamps monthly dates to the end of short months', () => {
    expect(occurrences({ freq: 'monthly', day: 31 }, '2026-01-01', '2026-04-30')).toEqual([
      '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30',
    ]);
  });

  it('handles twice-monthly paydays', () => {
    expect(occurrences({ freq: 'semimonthly', days: [15, 1] }, '2026-03-01', '2026-03-31')).toEqual(['2026-03-01', '2026-03-15']);
  });

  it('steps weekly and biweekly from the anchor', () => {
    expect(occurrences({ freq: 'biweekly', anchor: '2026-03-06' }, '2026-03-01', '2026-04-05')).toEqual([
      '2026-03-06', '2026-03-20', '2026-04-03',
    ]);
    expect(occurrences({ freq: 'weekly', anchor: '2026-03-06' }, '2026-03-10', '2026-03-20')).toEqual(['2026-03-13', '2026-03-20']);
  });
});

describe('recurring bills', () => {
  it('auto-posts due items once, and is idempotent', () => {
    const data = makeData({ recurring: [rent] });
    const first = autoPostRecurring(data, '2026-05-10', () => Math.random().toString(), 'now');
    expect(first.posted.map((t) => t.date)).toEqual(['2026-03-01', '2026-04-01', '2026-05-01']);
    const again = autoPostRecurring(first.data, '2026-05-10', () => 'x', 'now');
    expect(again.posted).toHaveLength(0);
    expect(again.data.transactions).toHaveLength(3);
  });

  it('auto-posted bills never count as a manual report-in', () => {
    const data = makeData({ recurring: [rent] });
    const { posted } = autoPostRecurring(data, '2026-03-01', () => 'id', 'now');
    expect(posted[0].source).toBe('recurring');
  });

  it('lists manual bills as due until logged or skipped', () => {
    const util: Recurring = { ...rent, id: 'u', name: 'Power', autoPost: false, schedule: { freq: 'monthly', day: 12 } };
    let data = makeData({ recurring: [util] });
    expect(dueItems(data, '2026-03-20').map((d) => d.date)).toEqual(['2026-03-12']);
    data = { ...data, recurring: [{ ...util, skipped: ['2026-03-12'] }] };
    expect(dueItems(data, '2026-03-20')).toHaveLength(0);
  });

  it('shows what is coming up', () => {
    const data = makeData({ recurring: [rent] });
    expect(upcomingItems(data, '2026-03-25', 10).map((u) => u.date)).toEqual(['2026-04-01']);
  });
});
