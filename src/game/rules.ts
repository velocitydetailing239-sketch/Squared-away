/**
 * Every tunable number in the game lives here.
 *
 * Design rule: XP tracks real financial progress, not activity.
 *  - Logging is worth a flat 10 XP per day no matter how many entries you make.
 *  - Staying under budget, saving, and paying down debt are worth far more.
 *  - "Under budget" only counts on days/weeks you actually reported in, so
 *    not logging can never look like discipline.
 */

export const XP = {
  /** Once per day you report in (any manual entry or a "no spending today" report). */
  dailyReport: 5,
  /** A completed week where flexible spending stayed within pace. */
  weekUnderBudget: 50,
  /** Each category that finished a month at or under its limit. */
  monthCategoryUnder: 10,
  /** Every category finished the month under its limit. */
  monthAllUnder: 200,
  /** Savings goal milestones (percent of target), awarded once each. */
  goalMilestone: { 25: 40, 50: 60, 75: 80, 100: 150 } as Record<number, number>,
  /** Net saved during the campaign (cents) → XP, awarded once each. */
  savingsTotals: [
    [50_000, 50],
    [100_000, 100],
    [250_000, 200],
    [500_000, 300],
    [1_000_000, 500],
  ] as [number, number][],
  bossDefeated: 500,
  /** Report-in streak milestones (days) → XP, once each. */
  dayStreak: { 7: 25, 30: 100, 100: 300, 365: 750 } as Record<number, number>,
  /** Weeks-under-budget streak milestones → XP, once each. */
  weekStreak: { 4: 100, 12: 250, 26: 500, 52: 1000 } as Record<number, number>,
};

/**
 * XP for paying above a debt's monthly minimum. Square-root curve: every extra dollar
 * counts, splitting a payment into pieces earns nothing extra, and one big windfall
 * doesn't dwarf months of steady habits.  $25 → 75, $100 → 150, $1,000 → 474.
 */
export const debtExtraXp = (extraCents: number): number =>
  extraCents > 0 ? Math.round(15 * Math.sqrt(extraCents / 100)) : 0;

export const HP = {
  max: 100,
  /** A category goes over its monthly limit. */
  breach: 15,
  /** The same category passes 125% of its limit. */
  severeBreach: 10,
  severeThreshold: 1.25,
  /** Missed a debt's minimum payment for a month. */
  missedMinimum: 10,
  /** A reported-in day where flexible spending stayed within the daily allowance. */
  regen: 4,
  /** Same, but some category is still over its limit this month (an open wound heals slowly). */
  regenOpenWound: 2,
  /** Regen while wounded, regardless of open wounds (the medevac path back). */
  regenWounded: 6,
  /** Completed a week under budget. */
  weekBonus: 5,
  /** Fresh month. */
  monthStart: 20,
  /** Below this you're wounded: habit XP (reports, missions, streak bonuses) is halved. */
  woundedBelow: 30,
};

/** Minimum reported-in days for a week to count as "under budget". */
export const WEEK_MIN_REPORT_DAYS = 4;
/** Minimum fraction of a month's days reported in for month-end budget rewards. */
export const MONTH_MIN_REPORT_RATIO = 0.5;

/** HP recovered for a held day. */
export function regenAmount(hp: number, anyCategoryOver: boolean): number {
  if (hp < HP.woundedBelow) return HP.regenWounded;
  return anyCategoryOver ? HP.regenOpenWound : HP.regen;
}
