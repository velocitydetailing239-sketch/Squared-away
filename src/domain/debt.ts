import type { Cents, Debt, ISODate, MonthKey, Transaction } from './types';
import { addMonths, firstOfMonth, monthOf } from './dates';

/** Estimated monthly interest on a balance. */
export const interestFor = (balance: Cents, apr: number): Cents =>
  balance > 0 && apr > 0 ? Math.round((balance * apr) / 1200) : 0;

export interface DebtEvent {
  date: ISODate;
  type: 'payment' | 'interest';
  amount: Cents;
  /** Balance after this event. */
  balance: Cents;
  txId?: string;
}

export interface DebtTimeline {
  events: DebtEvent[];
  balance: Cents;
  /** Highest balance seen (boss max HP). */
  peak: Cents;
  defeatedOn?: ISODate;
}

export const debtPayments = (debt: Debt, txns: readonly Transaction[]) =>
  txns
    .filter((t) => t.kind === 'debt' && t.debtId === debt.id && t.date >= debt.balanceAsOf)
    .sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date < b.date ? -1 : 1));

/**
 * Walks a debt forward from its recorded balance: payments subtract, and interest
 * (estimated as balance × APR / 12) posts on the 1st of each month after `balanceAsOf`.
 */
export function debtTimeline(debt: Debt, txns: readonly Transaction[], through: ISODate): DebtTimeline {
  const pays = debtPayments(debt, txns).filter((t) => t.date <= through);
  let bal = debt.balance;
  let peak = Math.max(debt.originalBalance, bal);
  let defeatedOn: ISODate | undefined = bal <= 0 ? debt.balanceAsOf : undefined;
  const events: DebtEvent[] = [];
  let nextInterest = firstOfMonth(addMonths(monthOf(debt.balanceAsOf), 1));
  let i = 0;
  for (;;) {
    const pay = pays[i];
    if (nextInterest <= through && (!pay || nextInterest <= pay.date)) {
      const amt = interestFor(bal, debt.apr);
      if (amt > 0) {
        bal += amt;
        peak = Math.max(peak, bal);
        events.push({ date: nextInterest, type: 'interest', amount: amt, balance: bal });
      }
      nextInterest = firstOfMonth(addMonths(monthOf(nextInterest), 1));
      continue;
    }
    if (!pay) break;
    bal -= pay.amount;
    events.push({ date: pay.date, type: 'payment', amount: pay.amount, balance: bal, txId: pay.id });
    if (bal <= 0 && !defeatedOn) defeatedOn = pay.date;
    i++;
  }
  return { events, balance: bal, peak, defeatedOn };
}

export const debtBalanceOn = (debt: Debt, txns: readonly Transaction[], date: ISODate): Cents =>
  debtTimeline(debt, txns, date).balance;

export function paidInMonth(debt: Debt, txns: readonly Transaction[], month: MonthKey): Cents {
  return txns
    .filter((t) => t.kind === 'debt' && t.debtId === debt.id && t.date.startsWith(month))
    .reduce((a, t) => a + t.amount, 0);
}

export interface Payoff {
  /** null = the payment doesn't cover the interest; it never gets paid off. */
  months: number | null;
  totalInterest: Cents;
}

export function payoffProjection(balance: Cents, apr: number, payment: Cents, maxMonths = 600): Payoff {
  let bal = balance;
  let months = 0;
  let totalInterest = 0;
  while (bal > 0) {
    if (months >= maxMonths) return { months: null, totalInterest };
    const i = interestFor(bal, apr);
    if (payment <= i) return { months: null, totalInterest };
    bal += i - payment;
    totalInterest += i;
    months++;
  }
  return { months, totalInterest };
}
