import type { Cents, Goal, ISODate, Transaction } from './types';
import { diffDays } from './dates';

export function goalSaved(goal: Goal, txns: readonly Transaction[], through?: ISODate): Cents {
  let s = goal.startingAmount;
  for (const t of txns) {
    if (t.kind === 'goal' && t.goalId === goal.id && (!through || t.date <= through)) s += t.amount;
  }
  return s;
}

export interface GoalPace {
  remaining: Cents;
  /** Per-month amount needed to hit the target date. null if no date or already funded. */
  monthlyNeeded: Cents | null;
  monthsLeft: number | null;
  overdue: boolean;
}

export function goalPace(goal: Goal, saved: Cents, today: ISODate): GoalPace {
  const remaining = Math.max(0, goal.target - saved);
  if (!goal.targetDate || remaining === 0) return { remaining, monthlyNeeded: null, monthsLeft: null, overdue: false };
  const days = diffDays(today, goal.targetDate);
  if (days <= 0) return { remaining, monthlyNeeded: remaining, monthsLeft: 0, overdue: true };
  const monthsLeft = Math.max(1, Math.ceil(days / 30.44));
  return { remaining, monthlyNeeded: Math.ceil(remaining / monthsLeft), monthsLeft, overdue: false };
}
