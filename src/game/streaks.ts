import type { ISODate, MonthKey } from '../domain/types';
import { monthOf } from '../domain/dates';

export interface DayStreak {
  current: number;
  best: number;
  /** Months whose armor plate (shield) has been used, mapped to the day it absorbed. */
  shieldsUsed: Record<MonthKey, ISODate>;
}

export type DayStreakOutcome = 'extended' | 'pending' | 'shielded' | 'broken' | 'idle';

export const newDayStreak = (): DayStreak => ({ current: 0, best: 0, shieldsUsed: {} });

export const shieldAvailable = (s: DayStreak, month: MonthKey): boolean => !(month in s.shieldsUsed);

/**
 * Advance the report-in streak by one day.
 * - Reported in → +1.
 * - Today and not yet reported → pending (nothing breaks until the day is over).
 * - Missed a past day → the month's armor plate absorbs it if unused, otherwise the streak resets.
 */
export function stepDayStreak(
  s: DayStreak,
  day: { date: ISODate; reported: boolean; isToday: boolean },
): { state: DayStreak; outcome: DayStreakOutcome } {
  if (day.reported) {
    const current = s.current + 1;
    return { state: { ...s, current, best: Math.max(s.best, current) }, outcome: 'extended' };
  }
  if (day.isToday) return { state: s, outcome: 'pending' };
  if (s.current === 0) return { state: s, outcome: 'idle' };
  const m = monthOf(day.date);
  if (shieldAvailable(s, m)) {
    return { state: { ...s, shieldsUsed: { ...s.shieldsUsed, [m]: day.date } }, outcome: 'shielded' };
  }
  return { state: { ...s, current: 0 }, outcome: 'broken' };
}

export interface WeekStreak {
  current: number;
  best: number;
}

export function stepWeekStreak(s: WeekStreak, held: boolean): WeekStreak {
  if (!held) return { ...s, current: 0 };
  const current = s.current + 1;
  return { current, best: Math.max(s.best, current) };
}
