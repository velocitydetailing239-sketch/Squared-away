import type { AppData, Category, Cents, ID, ISODate, MonthKey, Recurring } from './types';
import { daysInMonth, daysLeftInMonth, monthOf } from './dates';

export function categoryMap(data: AppData): Map<ID, Category> {
  return new Map(data.categories.map((c) => [c.id, c]));
}

/** Limits in force for a month: the snapshot taken at close, or the current plan. */
export function limitsForMonth(data: AppData, month: MonthKey): Record<ID, Cents> {
  const snap = data.closedMonths[month];
  if (snap) return snap.limits;
  const out: Record<ID, Cents> = {};
  for (const c of data.categories) out[c.id] = c.limit;
  return out;
}

/** Unknown/deleted categories are treated as flexible spending. */
export const isFlexible = (c: Category | undefined): boolean => !c || !c.fixed;

/** Total monthly limit across flexible (day-to-day) categories. */
export function flexLimitForMonth(data: AppData, month: MonthKey): Cents {
  const snap = data.closedMonths[month];
  const limits = limitsForMonth(data, month);
  let total = 0;
  for (const c of data.categories) {
    if (c.fixed) continue;
    if (snap ? !(c.id in snap.limits) : c.archived) continue;
    total += limits[c.id] ?? 0;
  }
  return total;
}

/**
 * Daily allowance: what's left of the flexible budget at the start of `date`,
 * split evenly across the days left (including `date`). Never negative.
 */
export function dailyAllowance(flexLimit: Cents, flexSpentBefore: Cents, date: ISODate): Cents {
  return Math.max(0, Math.floor((flexLimit - flexSpentBefore) / daysLeftInMonth(date)));
}

/** Pro-rated flexible budget for one day (used for weekly pace). */
export function dailyFlexBudget(data: AppData, date: ISODate): Cents {
  const m = monthOf(date);
  return flexLimitForMonth(data, m) / daysInMonth(m);
}

export interface CategoryStatus {
  category: Category;
  limit: Cents;
  spent: Cents;
  remaining: Cents;
  /** spent / limit (2 if the limit is 0 and there's spending). */
  pct: number;
  over: boolean;
}

export function spentByCategory(data: AppData, month: MonthKey, through?: ISODate): Map<ID, Cents> {
  const spent = new Map<ID, Cents>();
  for (const t of data.transactions) {
    if (t.kind !== 'expense' || !t.categoryId || !t.date.startsWith(month)) continue;
    if (through && t.date > through) continue;
    spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amount);
  }
  return spent;
}

export function categoryStatuses(data: AppData, month: MonthKey): CategoryStatus[] {
  const limits = limitsForMonth(data, month);
  const spent = spentByCategory(data, month);
  return [...data.categories]
    .sort((a, b) => a.order - b.order)
    .filter((c) => !c.archived || (spent.get(c.id) ?? 0) > 0)
    .map((c) => {
      const limit = limits[c.id] ?? c.limit;
      const s = spent.get(c.id) ?? 0;
      return {
        category: c,
        limit,
        spent: s,
        remaining: limit - s,
        pct: limit > 0 ? s / limit : s > 0 ? 2 : 0,
        over: s > limit,
      };
    });
}

export interface MonthTotals {
  income: Cents;
  expectedIncome: Cents;
  spent: Cents;
  fixedSpent: Cents;
  flexSpent: Cents;
  /** Net goal contributions (deposits minus withdrawals). */
  saved: Cents;
  debtPaid: Cents;
  budgeted: Cents;
  /** income - spent - saved - debtPaid */
  net: Cents;
}

export function monthTotals(data: AppData, month: MonthKey): MonthTotals {
  const cats = categoryMap(data);
  const limits = limitsForMonth(data, month);
  let income = 0, spent = 0, fixedSpent = 0, saved = 0, debtPaid = 0;
  for (const t of data.transactions) {
    if (!t.date.startsWith(month)) continue;
    if (t.kind === 'income') income += t.amount;
    else if (t.kind === 'goal') saved += t.amount;
    else if (t.kind === 'debt') debtPaid += t.amount;
    else {
      spent += t.amount;
      if (!isFlexible(cats.get(t.categoryId ?? ''))) fixedSpent += t.amount;
    }
  }
  const snap = data.closedMonths[month];
  let budgeted = 0;
  for (const c of data.categories) {
    if (snap ? c.id in snap.limits : !c.archived) budgeted += limits[c.id] ?? 0;
  }
  return {
    income,
    expectedIncome: data.settings.monthlyIncome,
    spent,
    fixedSpent,
    flexSpent: spent - fixedSpent,
    saved,
    debtPaid,
    budgeted,
    net: income - spent - saved - debtPaid,
  };
}

export interface SafeToSpend {
  /** Allowance minus what's already spent today. Can go negative. */
  amount: Cents;
  allowance: Cents;
  spentToday: Cents;
  /** Flexible budget remaining at the start of today. */
  pool: Cents;
  daysLeft: number;
  flexLimit: Cents;
  flexSpentBefore: Cents;
}

export function safeToSpend(data: AppData, today: ISODate): SafeToSpend {
  const month = monthOf(today);
  const cats = categoryMap(data);
  const flexLimit = flexLimitForMonth(data, month);
  let before = 0, spentToday = 0;
  for (const t of data.transactions) {
    if (t.kind !== 'expense' || !t.date.startsWith(month)) continue;
    if (!isFlexible(cats.get(t.categoryId ?? ''))) continue;
    if (t.date < today) before += t.amount;
    else if (t.date === today) spentToday += t.amount;
  }
  const allowance = dailyAllowance(flexLimit, before, today);
  return {
    amount: allowance - spentToday,
    allowance,
    spentToday,
    pool: flexLimit - before,
    daysLeft: daysLeftInMonth(today),
    flexLimit,
    flexSpentBefore: before,
  };
}

/** How many times per month a recurring item fires, on average. */
export function monthlyFactor(r: Pick<Recurring, 'schedule'>): number {
  switch (r.schedule.freq) {
    case 'monthly': return 1;
    case 'semimonthly': return 2;
    case 'weekly': return 52 / 12;
    case 'biweekly': return 26 / 12;
  }
}

export interface PlanSummary {
  income: Cents;
  categories: Cents;
  savingsPlanned: Cents;
  debtMinimums: Cents;
  /** income - categories - savings - debt minimums. Negative means over-planned. */
  unassigned: Cents;
}

export function planSummary(data: AppData): PlanSummary {
  const categories = data.categories.filter((c) => !c.archived).reduce((a, c) => a + c.limit, 0);
  const savingsPlanned = Math.round(
    data.recurring
      .filter((r) => r.active && r.kind === 'goal')
      .reduce((a, r) => a + r.amount * monthlyFactor(r), 0),
  );
  const debtMinimums = data.debts.filter((d) => !d.archived).reduce((a, d) => a + d.minPayment, 0);
  const income = data.settings.monthlyIncome;
  return { income, categories, savingsPlanned, debtMinimums, unassigned: income - categories - savingsPlanned - debtMinimums };
}
