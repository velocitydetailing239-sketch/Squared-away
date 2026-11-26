import { describe, expect, it } from 'vitest';
import { deriveGame } from './derive';
import { HP, XP, debtExtraXp, regenAmount } from './rules';
import { eachDay } from '../domain/dates';
import type { Debt, Goal, Transaction } from '../domain/types';
import { dailyLogs, makeData, tx } from '../test/helpers';

// March 2026: the 2nd is a Monday. Weeks start Monday.
const WEEK1 = eachDay('2026-03-02', '2026-03-08');
const xpFrom = (events: { id: string; xp?: number }[], prefix: string) =>
  events.filter((e) => e.id.startsWith(prefix)).reduce((a, e) => a + (e.xp ?? 0), 0);

describe('anti-farming: rewards track financial progress, not activity', () => {
  it('50 entries in a day earn the same as one entry with the same total', () => {
    const many: Transaction[] = WEEK1.flatMap((d) => Array.from({ length: 50 }, () => tx(d, 10)));
    const one: Transaction[] = WEEK1.map((d) => tx(d, 500));
    const a = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: many }), '2026-03-09');
    const b = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: one }), '2026-03-09');
    expect(a.xp).toBe(b.xp);
  });

  it('staying under budget beats a logging spree that overspends', () => {
    const spree = WEEK1.flatMap((d) => Array.from({ length: 50 }, () => tx(d, 150))); // $75/day
    const disciplined = WEEK1.map((d) => tx(d, 800)); // $8/day
    const a = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: spree }), '2026-03-09');
    const b = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: disciplined }), '2026-03-09');
    expect(b.xp).toBeGreaterThan(a.xp);
    expect(b.events.some((e) => e.id === 'week:2026-03-02' && e.type === 'xp')).toBe(true);
    expect(a.events.find((e) => e.id === 'week:2026-03-02')?.title).toBe('Week lost');
  });

  it('not logging never counts as being under budget', () => {
    const data = makeData({ campaignStart: '2026-03-02', transactions: [tx('2026-03-02', 100), tx('2026-03-03', 100)] });
    const g = deriveGame(data, '2026-03-09');
    const week = g.events.find((e) => e.id === 'week:2026-03-02');
    expect(week?.title).toBe('Week unverified');
    expect(week?.xp).toBeUndefined();
  });

  it('backdated entries do not build a report-in streak', () => {
    const backfilled = WEEK1.map((d) => tx(d, 500, { loggedOn: '2026-03-08' }));
    const g = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: backfilled }), '2026-03-09');
    expect(g.dayStreak.current).toBe(1);
    expect(xpFrom(g.events, 'report:')).toBe(XP.dailyReport);
  });

  it('deleting a transaction removes whatever it earned', () => {
    const goal: Goal = { id: 'g', name: 'Fund', icon: '📦', target: 100_000, startingAmount: 0, createdOn: '2026-03-01' };
    const deposit = tx('2026-03-03', 60_000, { kind: 'goal', goalId: 'g' });
    const withIt = deriveGame(makeData({ goals: [goal], transactions: [deposit] }), '2026-03-04');
    const without = deriveGame(makeData({ goals: [goal], transactions: [] }), '2026-03-04');
    expect(withIt.xp).toBeGreaterThan(without.xp);
    expect(without.xp).toBe(0);
  });
});

describe('HP', () => {
  it('takes damage once when a category goes over, and again past 125%', () => {
    const data = makeData({
      transactions: [
        tx('2026-03-03', 9_000, { categoryId: 'fun' }),
        tx('2026-03-04', 2_000, { categoryId: 'fun' }), // $110 of $100 → breach
        tx('2026-03-05', 4_000, { categoryId: 'fun' }), // $150 → past 125%
        tx('2026-03-06', 1_000, { categoryId: 'fun' }), // already over: no further damage
      ],
    });
    const g = deriveGame(data, '2026-03-06');
    const damage = g.events.filter((e) => e.type === 'hp' && (e.hp ?? 0) < 0);
    expect(damage.map((e) => e.hp)).toEqual([-15, -10]);
    expect(damage[0].date).toBe('2026-03-04');
  });

  it('heals slowly while a category is still over budget (open wound)', () => {
    const data = makeData({
      transactions: [tx('2026-03-02', 11_000, { categoryId: 'fun' }), ...dailyLogs(eachDay('2026-03-03', '2026-03-06'), 100)],
    });
    const g = deriveGame(data, '2026-03-07');
    expect(g.hpByDay['2026-03-02']).toBe(85);
    expect(g.hpByDay['2026-03-03']).toBe(85 + HP.regenOpenWound);
  });

  it('regen is faster when clean, fastest when wounded', () => {
    expect(regenAmount(80, false)).toBe(HP.regen);
    expect(regenAmount(80, true)).toBe(HP.regenOpenWound);
    expect(regenAmount(20, true)).toBe(HP.regenWounded);
  });

  it('never exceeds max HP, and a new month resupplies', () => {
    const data = makeData({ transactions: [tx('2026-03-30', 11_000, { categoryId: 'fun' }), ...dailyLogs(eachDay('2026-03-01', '2026-04-10'), 100)] });
    const g = deriveGame(data, '2026-04-11');
    expect(Math.max(...Object.values(g.hpByDay))).toBe(HP.max);
    expect(g.hpByDay['2026-04-01']).toBeGreaterThan(g.hpByDay['2026-03-31']);
  });

  it('halves habit XP while wounded, but never savings/debt XP', () => {
    const goal: Goal = { id: 'g', name: 'Fund', icon: '📦', target: 100_000, startingAmount: 0, createdOn: '2026-03-01' };
    const data = makeData({
      goals: [goal],
      transactions: [
        tx('2026-03-02', 40_000), // food past 125%
        tx('2026-03-02', 130_000, { categoryId: 'rent' }), // rent past 125%? 1300/1000 → yes
        tx('2026-03-02', 20_000, { categoryId: 'fun' }), // fun past 125%
        tx('2026-03-02', 25_000, { kind: 'goal', goalId: 'g' }),
      ],
    });
    const g = deriveGame(data, '2026-03-02');
    expect(g.hp).toBe(25);
    expect(g.wounded).toBe(true);
    const report = g.events.find((e) => e.id === 'report:2026-03-02')!;
    expect(report.xp).toBe(Math.ceil(XP.dailyReport / 2));
    expect(report.halved).toBe(true);
    expect(g.events.find((e) => e.id === 'goal:g:25')!.xp).toBe(40);
  });
});

describe('streaks and shields', () => {
  it('an armor plate absorbs one missed day per month', () => {
    const days = eachDay('2026-03-02', '2026-03-12').filter((d) => d !== '2026-03-06');
    const g = deriveGame(makeData({ campaignStart: '2026-03-02', transactions: dailyLogs(days) }), '2026-03-13');
    expect(g.events.some((e) => e.id === 'shield:2026-03-06')).toBe(true);
    expect(g.dayStreak.current).toBe(10);
    expect(g.dayStreak.shieldReady).toBe(false);
  });
});

describe('bosses (debts)', () => {
  const loan: Debt = { id: 'd', name: 'Loan', icon: '🚗', originalBalance: 20_000, balance: 20_000, balanceAsOf: '2026-03-01', apr: 0, minPayment: 5_000 };

  it('extra-payment XP is the same whether you pay once or in pieces', () => {
    const single = [tx('2026-03-10', 15_000, { kind: 'debt', debtId: 'd' })];
    const split = ['2026-03-10', '2026-03-11', '2026-03-12'].map((d) => tx(d, 5_000, { kind: 'debt', debtId: 'd' }));
    const a = deriveGame(makeData({ debts: [loan], transactions: single }), '2026-03-20');
    const b = deriveGame(makeData({ debts: [loan], transactions: split }), '2026-03-20');
    expect(xpFrom(a.events, 'extra:')).toBe(debtExtraXp(10_000)); // $100 above minimum
    expect(xpFrom(b.events, 'extra:')).toBe(debtExtraXp(10_000));
  });

  it('minimum payments deal damage but earn no extra-payment XP', () => {
    const g = deriveGame(makeData({ debts: [loan], transactions: [tx('2026-03-10', 5_000, { kind: 'debt', debtId: 'd' })] }), '2026-03-20');
    expect(xpFrom(g.events, 'extra:')).toBe(0);
    expect(g.bosses[0].hp).toBe(15_000);
    expect(g.events.some((e) => e.type === 'boss-hit' && e.amount === 5_000)).toBe(true);
  });

  it('defeating a boss awards XP, a commendation and a defeat event', () => {
    const g = deriveGame(makeData({ debts: [loan], transactions: [tx('2026-03-10', 20_000, { kind: 'debt', debtId: 'd' })] }), '2026-03-11');
    expect(g.bosses[0].defeated).toBe(true);
    expect(g.events.find((e) => e.id === 'boss:d')?.xp).toBe(500);
    expect(g.events.some((e) => e.type === 'boss-defeated')).toBe(true);
    expect(g.achievedIds.has('boss-1')).toBe(true);
    expect(g.achievedIds.has('boss-all')).toBe(true);
  });

  it('missing a minimum payment costs HP at month end', () => {
    const g = deriveGame(makeData({ debts: [{ ...loan, balanceAsOf: '2026-02-01' }] }), '2026-04-02');
    expect(g.events.some((e) => e.id === 'hp:min:2026-03:d')).toBe(true);
  });
});

describe('savings crates', () => {
  it('awards each milestone once, even after a withdrawal and re-deposit', () => {
    const goal: Goal = { id: 'g', name: 'Fund', icon: '📦', target: 100_000, startingAmount: 0, createdOn: '2026-03-01' };
    const txns = [
      tx('2026-03-02', 50_000, { kind: 'goal', goalId: 'g' }),
      tx('2026-03-03', -40_000, { kind: 'goal', goalId: 'g' }),
      tx('2026-03-04', 40_000, { kind: 'goal', goalId: 'g' }),
    ];
    const g = deriveGame(makeData({ goals: [goal], transactions: txns }), '2026-03-05');
    expect(g.events.filter((e) => e.id.startsWith('goal:g:')).map((e) => e.id)).toEqual(['goal:g:25', 'goal:g:50']);
  });

  it('money already saved before tracking does not earn milestone XP', () => {
    const goal: Goal = { id: 'g', name: 'Fund', icon: '📦', target: 100_000, startingAmount: 60_000, createdOn: '2026-03-01' };
    const g = deriveGame(makeData({ goals: [goal], transactions: [tx('2026-03-02', 20_000, { kind: 'goal', goalId: 'g' })] }), '2026-03-03');
    expect(g.events.filter((e) => e.id.startsWith('goal:g:')).map((e) => e.id)).toEqual(['goal:g:75']);
  });

  it('marks a fully funded crate as ready, showing its reward up front', () => {
    const goal: Goal = { id: 'g', name: 'Fund', icon: '📦', target: 10_000, startingAmount: 0, createdOn: '2026-03-01' };
    const g = deriveGame(makeData({ goals: [goal], transactions: [tx('2026-03-02', 10_000, { kind: 'goal', goalId: 'g' })] }), '2026-03-03');
    expect(g.crates[0].ready).toBe(true);
    expect(g.crates[0].rewardId).toBe('theme:desert');
  });
});

describe('month rewards', () => {
  it('rewards a fully logged month under budget', () => {
    const g = deriveGame(makeData({ transactions: dailyLogs(eachDay('2026-03-01', '2026-03-31'), 300) }), '2026-04-01');
    expect(g.events.some((e) => e.id === 'month-all:2026-03')).toBe(true);
    expect(g.achievedIds.has('month-under')).toBe(true);
  });

  it('gives no month reward when most days went unreported', () => {
    const g = deriveGame(makeData({ transactions: dailyLogs(eachDay('2026-03-01', '2026-03-10'), 300) }), '2026-04-01');
    expect(g.events.some((e) => e.id.startsWith('month-'))).toBe(false);
  });
});

describe('determinism', () => {
  it('produces identical events for identical input', () => {
    const data = makeData({ transactions: dailyLogs(eachDay('2026-03-01', '2026-03-20'), 700) });
    const a = deriveGame(data, '2026-03-21').events.map((e) => e.id);
    const b = deriveGame(data, '2026-03-21').events.map((e) => e.id);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
  });
});
