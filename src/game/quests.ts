import type { Category, Cents, ID, ISODate } from '../domain/types';
import { addDays, daysInMonth, eachDay, monthOf, minDate } from '../domain/dates';
import { money } from '../domain/money';
import { pick, rngFor } from './rng';
import { WEEK_MIN_REPORT_DAYS } from './rules';

export type QuestType =
  | 'hold-line'
  | 'avoid-cat-day'
  | 'no-spend-day'
  | 'avoid-cat-streak'
  | 'cat-under-week'
  | 'lean-week'
  | 'fund-goal'
  | 'extra-debt';

export interface Quest {
  id: string;
  scope: 'daily' | 'weekly';
  type: QuestType;
  title: string;
  brief: string;
  xp: number;
  /** Savings/debt missions are "progress" XP and are never reduced while wounded. */
  progressXp: boolean;
  start: ISODate;
  end: ISODate;
  categoryId?: ID;
  debtId?: ID;
  amount?: Cents;
  days?: number;
}

export interface QuestGenContext {
  categories: Category[];
  goals: { id: ID; name: string; funded: boolean }[];
  debts: { id: ID; name: string; open: boolean }[];
  monthlyIncome: Cents;
  /** Pro-rated flexible budget for the week being generated. */
  weekFlexBudget: Cents;
}

export interface QuestEvalContext {
  reported(d: ISODate): boolean;
  catSpent(categoryId: ID, from: ISODate, to: ISODate): Cents;
  flexSpent(from: ISODate, to: ISODate): Cents;
  /** Start-of-day daily allowance. */
  allowance(d: ISODate): Cents;
  goalNet(from: ISODate, to: ISODate): Cents;
  debtPaid(debtId: ID, from: ISODate, to: ISODate): Cents;
  debtMin(debtId: ID): Cents;
}

export interface QuestStatus {
  quest: Quest;
  state: 'active' | 'complete' | 'failed';
  /** 0..1 */
  progress: number;
  /** 'cap' = bar shows money used against a limit; 'goal' = bar fills toward a target. */
  meter: 'cap' | 'goal';
  detail: string;
  completedOn?: ISODate;
}

const dollars = (c: Cents, step = 100) => Math.max(step, Math.floor(c / step) * step);

export function dailyQuests(date: ISODate, ctx: QuestGenContext): Quest[] {
  const rng = rngFor(`daily:${date}`);
  const base = { scope: 'daily' as const, start: date, end: date, progressXp: false };
  const quests: Quest[] = [
    {
      ...base,
      id: `q:${date}:hold`,
      type: 'hold-line',
      title: 'Hold the line',
      brief: 'Keep day-to-day spending within today’s allowance, and report in.',
      xp: 8,
    },
  ];
  const treats = ctx.categories.filter((c) => !c.archived && !c.fixed && !c.essential);
  if (treats.length && rng() < 0.7) {
    const c = pick(rng, treats);
    quests.push({
      ...base,
      id: `q:${date}:avoid:${c.id}`,
      type: 'avoid-cat-day',
      title: `Radio silence: ${c.name}`,
      brief: `No ${c.name} spending today. Report in to confirm.`,
      xp: 5,
      categoryId: c.id,
    });
  } else {
    quests.push({
      ...base,
      id: `q:${date}:dark`,
      type: 'no-spend-day',
      title: 'Go dark',
      brief: 'Zero day-to-day spending today. Scheduled bills don’t count.',
      xp: 12,
    });
  }
  return quests;
}

export function weeklyQuests(weekStart: ISODate, ctx: QuestGenContext): Quest[] {
  const rng = rngFor(`weekly:${weekStart}`);
  const end = addDays(weekStart, 6);
  const base = { scope: 'weekly' as const, start: weekStart, end };
  const quests: Quest[] = [];

  // 1. A money mission: fund a crate or hit a target beyond its minimum.
  const money1: Quest[] = [];
  const openGoals = ctx.goals.filter((g) => !g.funded);
  if (openGoals.length) {
    const amount = Math.min(10_000, Math.max(2_500, dollars(ctx.monthlyIncome * 0.015, 500)));
    money1.push({
      ...base,
      id: `q:${weekStart}:fund`,
      type: 'fund-goal',
      title: 'Resupply run',
      brief: `Put ${money(amount, { whole: true })} toward any supply crate this week (net of withdrawals).`,
      xp: 30,
      progressXp: true,
      amount,
    });
  }
  const openDebts = ctx.debts.filter((d) => d.open);
  if (openDebts.length) {
    const d = pick(rng, openDebts);
    const amount = rng() < 0.5 ? 2_500 : 5_000;
    money1.push({
      ...base,
      id: `q:${weekStart}:extra:${d.id}`,
      type: 'extra-debt',
      title: `Extra rounds: ${d.name}`,
      brief: `Pay ${money(amount, { whole: true })} beyond this month’s minimum on ${d.name}, with a payment this week.`,
      xp: 30,
      progressXp: true,
      debtId: d.id,
      amount,
    });
  }
  if (money1.length) quests.push(pick(rng, money1));

  // 2. A category-discipline mission.
  const treats = ctx.categories.filter((c) => !c.archived && !c.fixed && !c.essential);
  const flex = ctx.categories.filter((c) => !c.archived && !c.fixed && c.limit > 0);
  if (treats.length && rng() < 0.5) {
    const c = pick(rng, treats);
    quests.push({
      ...base,
      id: `q:${weekStart}:streak:${c.id}`,
      type: 'avoid-cat-streak',
      title: `Ration discipline: ${c.name}`,
      brief: `No ${c.name} for 3 days in a row this week (report in each day).`,
      xp: 25,
      progressXp: false,
      categoryId: c.id,
      days: 3,
    });
  } else if (flex.length) {
    const c = pick(rng, flex);
    const amount = dollars((c.limit * 7) / daysInMonth(monthOf(weekStart)));
    quests.push({
      ...base,
      id: `q:${weekStart}:catweek:${c.id}`,
      type: 'cat-under-week',
      title: `Supply discipline: ${c.name}`,
      brief: `Keep ${c.name} at or under ${money(amount, { whole: true })} this week (its weekly share).`,
      xp: 30,
      progressXp: false,
      categoryId: c.id,
      amount,
    });
  }

  // 3. Lean week: beat the week's flexible pace by 10%.
  if (ctx.weekFlexBudget > 0) {
    const amount = dollars(ctx.weekFlexBudget * 0.9);
    quests.push({
      ...base,
      id: `q:${weekStart}:lean`,
      type: 'lean-week',
      title: 'Lean week',
      brief: `Keep all day-to-day spending under ${money(amount, { whole: true })} this week (10% under pace).`,
      xp: 40,
      progressXp: false,
      amount,
    });
  }
  return quests;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1);

/**
 * Evaluate a mission. `endedThrough` is the last day that's fully over
 * (yesterday while today is in progress).
 */
export function evaluateQuest(q: Quest, ctx: QuestEvalContext, endedThrough: ISODate): QuestStatus {
  const ended = q.end <= endedThrough;
  const s = (state: QuestStatus['state'], progress: number, meter: QuestStatus['meter'], detail: string, completedOn?: ISODate): QuestStatus => ({
    quest: q,
    state,
    progress: clamp01(progress),
    meter,
    detail,
    completedOn,
  });

  switch (q.type) {
    case 'hold-line': {
      const spent = ctx.flexSpent(q.start, q.end);
      const allow = ctx.allowance(q.start);
      const detail = `${money(spent)} of ${money(allow)} allowance`;
      const prog = allow > 0 ? spent / allow : spent > 0 ? 1 : 0;
      if (spent > allow) return s('failed', 1, 'cap', `Over by ${money(spent - allow)}`);
      if (!ended) return s('active', prog, 'cap', detail);
      return ctx.reported(q.start) ? s('complete', prog, 'cap', detail, q.end) : s('failed', prog, 'cap', 'Didn’t report in');
    }
    case 'avoid-cat-day':
    case 'no-spend-day': {
      const spent = q.type === 'no-spend-day' ? ctx.flexSpent(q.start, q.end) : ctx.catSpent(q.categoryId!, q.start, q.end);
      if (spent > 0) return s('failed', 1, 'cap', `Spent ${money(spent)}`);
      if (!ended) return s('active', 0, 'cap', 'Clean so far');
      return ctx.reported(q.start) ? s('complete', 0, 'cap', 'Clean day', q.end) : s('failed', 0, 'cap', 'Didn’t report in');
    }
    case 'avoid-cat-streak': {
      const need = q.days ?? 3;
      let run = 0, best = 0;
      let completedOn: ISODate | undefined;
      const last = minDate(q.end, endedThrough);
      for (const d of q.start <= last ? eachDay(q.start, last) : []) {
        run = ctx.reported(d) && ctx.catSpent(q.categoryId!, d, d) === 0 ? run + 1 : 0;
        best = Math.max(best, run);
        if (best >= need && !completedOn) completedOn = d;
      }
      if (completedOn) return s('complete', 1, 'goal', `${need} clean days`, completedOn);
      const daysLeft = q.start > endedThrough ? 7 : Math.max(0, eachDay(q.start, q.end).filter((d) => d > endedThrough).length);
      if (ended || run + daysLeft < need) return s('failed', best / need, 'goal', `Best run: ${best} of ${need} days`);
      return s('active', best / need, 'goal', `Current run: ${run} of ${need} days`);
    }
    case 'cat-under-week':
    case 'lean-week': {
      const cap = q.amount ?? 0;
      const spent = q.type === 'lean-week' ? ctx.flexSpent(q.start, q.end) : ctx.catSpent(q.categoryId!, q.start, q.end);
      const detail = `${money(spent)} of ${money(cap)}`;
      if (spent > cap) return s('failed', 1, 'cap', `Over by ${money(spent - cap)}`);
      if (!ended) return s('active', cap ? spent / cap : 0, 'cap', detail);
      const reportedDays = eachDay(q.start, q.end).filter((d) => ctx.reported(d)).length;
      if (reportedDays < WEEK_MIN_REPORT_DAYS) return s('failed', cap ? spent / cap : 0, 'cap', `Only ${reportedDays} of 7 days reported`);
      return s('complete', cap ? spent / cap : 0, 'cap', detail, q.end);
    }
    case 'fund-goal': {
      const target = q.amount ?? 0;
      let completedOn: ISODate | undefined;
      for (const d of eachDay(q.start, q.end)) {
        if (ctx.goalNet(q.start, d) >= target) { completedOn = d; break; }
      }
      const net = ctx.goalNet(q.start, q.end);
      const detail = `${money(Math.max(0, net))} of ${money(target)}`;
      if (completedOn) return s('complete', 1, 'goal', detail, completedOn);
      return s(ended ? 'failed' : 'active', target ? net / target : 0, 'goal', detail);
    }
    case 'extra-debt': {
      const id = q.debtId!;
      const need = ctx.debtMin(id) + (q.amount ?? 0);
      let completedOn: ISODate | undefined;
      let bestPaid = 0;
      for (const d of eachDay(q.start, q.end)) {
        const paidMonth = ctx.debtPaid(id, `${monthOf(d)}-01`, d);
        bestPaid = Math.max(bestPaid, paidMonth);
        if (paidMonth >= need && ctx.debtPaid(id, q.start, d) > 0) { completedOn = d; break; }
      }
      const detail = `${money(bestPaid)} of ${money(need)} this month`;
      if (completedOn) return s('complete', 1, 'goal', detail, completedOn);
      return s(ended ? 'failed' : 'active', need ? bestPaid / need : 0, 'goal', detail);
    }
  }
}
