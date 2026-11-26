import { describe, expect, it } from 'vitest';
import { categoryStatuses, dailyAllowance, flexLimitForMonth, monthTotals, planSummary, safeToSpend } from './budget';
import { cat, makeData, tx } from '../test/helpers';

describe('budget math', () => {
  it('excludes fixed bills from the flexible pool', () => {
    const data = makeData();
    expect(flexLimitForMonth(data, '2026-03')).toBe(40_000); // food 300 + fun 100
  });

  it('computes safe-to-spend from the remaining flexible pool and days left', () => {
    // March has 31 days. On the 22nd, 10 days remain including today.
    const data = makeData({
      transactions: [
        tx('2026-03-05', 10_000), // food
        tx('2026-03-10', 100_000, { categoryId: 'rent' }), // fixed, ignored
        tx('2026-03-22', 1_500), // spent today
      ],
    });
    const s = safeToSpend(data, '2026-03-22');
    expect(s.daysLeft).toBe(10);
    expect(s.pool).toBe(30_000);
    expect(s.allowance).toBe(3_000);
    expect(s.spentToday).toBe(1_500);
    expect(s.amount).toBe(1_500);
  });

  it('never gives a negative allowance, but shows overspend today as negative', () => {
    const data = makeData({ transactions: [tx('2026-03-02', 45_000), tx('2026-03-10', 2_000)] });
    const s = safeToSpend(data, '2026-03-10');
    expect(s.allowance).toBe(0);
    expect(s.amount).toBe(-2_000);
    expect(dailyAllowance(10_000, 20_000, '2026-03-10')).toBe(0);
  });

  it('reports per-category status including overspend', () => {
    const data = makeData({ transactions: [tx('2026-03-03', 12_000, { categoryId: 'fun' })] });
    const fun = categoryStatuses(data, '2026-03').find((s) => s.category.id === 'fun')!;
    expect(fun.over).toBe(true);
    expect(fun.remaining).toBe(-2_000);
    expect(fun.pct).toBeCloseTo(1.2);
  });

  it('uses snapshotted limits for closed months', () => {
    const data = makeData({
      closedMonths: { '2026-02': { month: '2026-02', limits: { food: 50_000, rent: 100_000, fun: 0 }, closedOn: '2026-03-01', seen: true } },
    });
    const food = categoryStatuses(data, '2026-02').find((s) => s.category.id === 'food')!;
    expect(food.limit).toBe(50_000);
  });

  it('totals income, spending, savings and debt separately', () => {
    const data = makeData({
      transactions: [
        tx('2026-03-01', 200_000, { kind: 'income' }),
        tx('2026-03-02', 5_000),
        tx('2026-03-03', 10_000, { kind: 'goal', goalId: 'g' }),
        tx('2026-03-04', 7_500, { kind: 'debt', debtId: 'd' }),
      ],
    });
    const t = monthTotals(data, '2026-03');
    expect(t).toMatchObject({ income: 200_000, spent: 5_000, saved: 10_000, debtPaid: 7_500, net: 177_500 });
  });

  it('flags an over-planned budget', () => {
    const data = makeData({ categories: [cat('a', 350_000)] });
    expect(planSummary(data).unassigned).toBe(-50_000);
  });
});
