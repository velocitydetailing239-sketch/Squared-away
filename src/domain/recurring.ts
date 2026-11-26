import type { AppData, ISODate, Recurring, Schedule, Transaction } from './types';
import { addDays, addMonths, clampDay, diffDays, maxDate, minDate, monthOf, ordinal, dowName, dayOfWeek } from './dates';

/** All dates a schedule fires between `from` and `to`, inclusive. */
export function occurrences(s: Schedule, from: ISODate, to: ISODate): ISODate[] {
  if (from > to) return [];
  const out: ISODate[] = [];
  if (s.freq === 'monthly' || s.freq === 'semimonthly') {
    const days = s.freq === 'monthly' ? [s.day] : [...s.days].sort((a, b) => a - b);
    for (let m = monthOf(from); m <= monthOf(to); m = addMonths(m, 1)) {
      for (const day of days) {
        const d = clampDay(m, day);
        if (d >= from && d <= to && !out.includes(d)) out.push(d);
      }
    }
  } else {
    const step = s.freq === 'weekly' ? 7 : 14;
    const k = Math.ceil(diffDays(s.anchor, from) / step);
    for (let d = addDays(s.anchor, k * step); d <= to; d = addDays(d, step)) out.push(d);
  }
  return out.sort();
}

export function recurringOccurrences(r: Recurring, from: ISODate, to: ISODate): ISODate[] {
  const f = maxDate(from, r.startDate);
  const t = r.endDate ? minDate(to, r.endDate) : to;
  return occurrences(r.schedule, f, t);
}

export function scheduleLabel(s: Schedule): string {
  switch (s.freq) {
    case 'monthly': return `Monthly on the ${ordinal(s.day)}`;
    case 'semimonthly': return `Twice a month (${ordinal(s.days[0])} & ${ordinal(s.days[1])})`;
    case 'weekly': return `Weekly on ${dowName(dayOfWeek(s.anchor))}`;
    case 'biweekly': return `Every 2 weeks (${dowName(dayOfWeek(s.anchor))})`;
  }
}

/** True if this recurring item points at something that still exists. */
export function recurringTargetValid(data: AppData, r: Recurring): boolean {
  if (r.kind === 'expense') return data.categories.some((c) => c.id === r.categoryId);
  if (r.kind === 'goal') return data.goals.some((g) => g.id === r.goalId);
  if (r.kind === 'debt') return data.debts.some((d) => d.id === r.debtId);
  return true;
}

export function recurringTx(r: Recurring, date: ISODate, loggedOn: ISODate, createdAt: string, id: string, amount = r.amount): Transaction {
  return {
    id,
    kind: r.kind,
    amount,
    date,
    loggedOn,
    createdAt,
    categoryId: r.kind === 'expense' ? r.categoryId : undefined,
    goalId: r.kind === 'goal' ? r.goalId : undefined,
    debtId: r.kind === 'debt' ? r.debtId : undefined,
    note: r.name,
    source: 'recurring',
    recurringId: r.id,
    occurrence: date,
  };
}

const posted = (data: AppData, r: Recurring, d: ISODate) =>
  data.transactions.some((t) => t.recurringId === r.id && t.occurrence === d);

/** Posts every auto-post occurrence due through `today`. Pure: returns a new AppData. */
export function autoPostRecurring(
  data: AppData,
  today: ISODate,
  newId: () => string,
  nowIso: string,
): { data: AppData; posted: Transaction[] } {
  const created: Transaction[] = [];
  let changed = false;
  const recurring = data.recurring.map((r) => {
    if (!r.active || !r.autoPost || !recurringTargetValid(data, r)) return r;
    const from = r.postedThrough ? addDays(r.postedThrough, 1) : r.startDate;
    if (from > today) return r;
    for (const d of recurringOccurrences(r, from, today)) {
      if (r.skipped.includes(d) || posted(data, r, d)) continue;
      created.push(recurringTx(r, d, d, nowIso, newId()));
    }
    changed = true;
    return { ...r, postedThrough: today };
  });
  if (!changed) return { data, posted: [] };
  return { data: { ...data, recurring, transactions: [...data.transactions, ...created] }, posted: created };
}

export interface DueItem {
  recurring: Recurring;
  date: ISODate;
}

/** Manual (non-auto-post) items whose date has arrived and haven't been logged or skipped. */
export function dueItems(data: AppData, today: ISODate, lookbackDays = 45): DueItem[] {
  const from = addDays(today, -lookbackDays);
  const out: DueItem[] = [];
  for (const r of data.recurring) {
    if (!r.active || r.autoPost || !recurringTargetValid(data, r)) continue;
    for (const d of recurringOccurrences(r, from, today)) {
      if (!r.skipped.includes(d) && !posted(data, r, d)) out.push({ recurring: r, date: d });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Everything scheduled after today, through today + days. */
export function upcomingItems(data: AppData, today: ISODate, days = 10): DueItem[] {
  const out: DueItem[] = [];
  const to = addDays(today, days);
  for (const r of data.recurring) {
    if (!r.active || !recurringTargetValid(data, r)) continue;
    for (const d of recurringOccurrences(r, addDays(today, 1), to)) out.push({ recurring: r, date: d });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function nextOccurrence(r: Recurring, after: ISODate): ISODate | undefined {
  return recurringOccurrences(r, addDays(after, 1), addDays(after, 400))[0];
}
