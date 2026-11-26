import { describe, expect, it } from 'vitest';
import { debtTimeline, interestFor, payoffProjection } from './debt';
import type { Debt } from './types';
import { tx } from '../test/helpers';

const card: Debt = {
  id: 'cc', name: 'Card', icon: '💳', originalBalance: 120_000, balance: 120_000,
  balanceAsOf: '2026-03-01', apr: 24, minPayment: 5_000,
};

describe('debt', () => {
  it('estimates monthly interest as balance × APR / 12', () => {
    expect(interestFor(120_000, 24)).toBe(2_400);
    expect(interestFor(0, 24)).toBe(0);
    expect(interestFor(-500, 24)).toBe(0);
  });

  it('applies payments and posts interest on the 1st of each following month', () => {
    const txns = [tx('2026-03-10', 20_000, { kind: 'debt', debtId: 'cc' }), tx('2026-04-15', 10_000, { kind: 'debt', debtId: 'cc' })];
    const tl = debtTimeline(card, txns, '2026-04-30');
    // 1200 - 200 = 1000 → +20 interest on Apr 1 → 1020 - 100 = 920
    expect(tl.events.map((e) => e.type)).toEqual(['payment', 'interest', 'payment']);
    expect(tl.events[1]).toMatchObject({ date: '2026-04-01', amount: 2_000 });
    expect(tl.balance).toBe(92_000);
    expect(tl.peak).toBe(120_000);
  });

  it('ignores payments dated before the recorded balance', () => {
    const tl = debtTimeline(card, [tx('2026-02-20', 50_000, { kind: 'debt', debtId: 'cc' })], '2026-03-31');
    expect(tl.balance).toBe(120_000);
  });

  it('records the defeat date when the balance hits zero', () => {
    const tl = debtTimeline(card, [tx('2026-03-20', 120_000, { kind: 'debt', debtId: 'cc' })], '2026-06-30');
    expect(tl.defeatedOn).toBe('2026-03-20');
    expect(tl.balance).toBe(0);
    expect(tl.events.filter((e) => e.type === 'interest')).toHaveLength(0);
  });

  it('projects payoff, and detects payments that never cover interest', () => {
    const p = payoffProjection(120_000, 0, 10_000);
    expect(p).toEqual({ months: 12, totalInterest: 0 });
    const withInterest = payoffProjection(120_000, 24, 10_000);
    expect(withInterest.months).toBe(14);
    expect(withInterest.totalInterest).toBeGreaterThan(0);
    expect(payoffProjection(120_000, 24, 2_000).months).toBeNull();
  });
});
