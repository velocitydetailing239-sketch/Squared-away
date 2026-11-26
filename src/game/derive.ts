/**
 * The game engine. A pure function: (financial data, today) → game state.
 *
 * It replays the campaign one day at a time from `campaignStart`, so XP, HP, streaks,
 * missions and bosses are always a function of the real record. Nothing is stored, so
 * deleting a fake transaction removes whatever it earned, and rewards can't drift from reality.
 */
import type { AppData, Cents, Debt, Goal, ID, ISODate, MonthKey, Transaction } from '../domain/types';
import {
  addDays, eachDay, firstOfMonth, fmtMonth, lastOfMonth, maxDate, minDate, monthOf, weekStartOf,
} from '../domain/dates';
import { categoryMap, dailyAllowance, dailyFlexBudget, flexLimitForMonth, isFlexible, limitsForMonth } from '../domain/budget';
import { debtTimeline, paidInMonth, type DebtEvent } from '../domain/debt';
import { goalSaved as goalSavedTotal } from '../domain/goals';
import { money } from '../domain/money';
import { HP, MONTH_MIN_REPORT_RATIO, WEEK_MIN_REPORT_DAYS, XP, debtExtraXp, regenAmount } from './rules';
import { levelFromXp, levelInfo, rankFor, type LevelInfo, type Rank } from './levels';
import { newDayStreak, shieldAvailable, stepDayStreak, stepWeekStreak, type WeekStreak } from './streaks';
import { dailyQuests, evaluateQuest, weeklyQuests, type Quest, type QuestEvalContext, type QuestGenContext, type QuestStatus } from './quests';
import { ACHIEVEMENTS, achievementById, type AchievementDef } from './achievements';
import { CRATE_TRACK } from './cosmetics';
import { L } from './lexicon';

export type GameEventType =
  | 'xp' | 'hp' | 'level' | 'achievement' | 'streak'
  | 'boss-hit' | 'boss-heal' | 'boss-defeated'
  | 'crate-ready' | 'crate-opened';

export interface GameEvent {
  /** Stable, deterministic id (same inputs → same id), used to show each pop-up once. */
  id: string;
  date: ISODate;
  type: GameEventType;
  title: string;
  detail?: string;
  xp?: number;
  hp?: number;
  amount?: Cents;
  level?: number;
  ref?: string;
  /** Habit XP earned while wounded is halved. */
  halved?: boolean;
}

export interface BossState {
  debt: Debt;
  maxHp: Cents;
  hp: Cents;
  defeated: boolean;
  defeatedOn?: ISODate;
  timeline: DebtEvent[];
  paidThisMonth: Cents;
  totalPaid: Cents;
  totalInterest: Cents;
}

export interface CrateState {
  goal: Goal;
  saved: Cents;
  pct: number;
  ready: boolean;
  opened: boolean;
  /** Opened: what it gave. Unopened: what the next crate you open contains (null = track complete). */
  rewardId: string | null;
}

export interface GameState {
  xp: number;
  level: number;
  levelInfo: LevelInfo;
  rank: Rank;
  hp: number;
  wounded: boolean;
  dayStreak: { current: number; best: number; todayReported: boolean; shieldReady: boolean; shieldUsedOn?: ISODate };
  weekStreak: WeekStreak;
  events: GameEvent[];
  daily: QuestStatus[];
  weekly: QuestStatus[];
  weekEnds: ISODate;
  bosses: BossState[];
  crates: CrateState[];
  achievements: { def: AchievementDef; unlockedOn?: ISODate }[];
  achievedIds: Set<string>;
  cratesOpened: number;
  /** Net goal contributions since campaign start. */
  campaignSaved: Cents;
  hpByDay: Record<ISODate, number>;
  xpByMonth: Record<MonthKey, number>;
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const arr = m.get(k);
  if (arr) arr.push(v);
  else m.set(k, [v]);
}

export function deriveGame(data: AppData, today: ISODate): GameState {
  const start = minDate(data.campaignStart, today);
  const cats = categoryMap(data);
  const wk = data.settings.weekStartsOn;
  const txns = data.transactions;

  // ---------- Indexes ----------
  const reportedDays = new Set<ISODate>(data.checkIns.filter((d) => d <= today));
  const flexByDay = new Map<ISODate, Cents>();
  const catByDay = new Map<ISODate, Map<ID, Cents>>();
  const goalTxByDay = new Map<ISODate, Transaction[]>();
  const goalNetByDay = new Map<ISODate, Cents>();
  const debtTxs = new Map<ID, Transaction[]>();
  for (const t of txns) {
    if (t.source === 'manual' && t.loggedOn <= today) reportedDays.add(t.loggedOn);
    if (t.date > today) continue;
    if (t.kind === 'expense' && t.categoryId) {
      const m = catByDay.get(t.date) ?? new Map<ID, Cents>();
      m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount);
      catByDay.set(t.date, m);
      if (isFlexible(cats.get(t.categoryId))) flexByDay.set(t.date, (flexByDay.get(t.date) ?? 0) + t.amount);
    } else if (t.kind === 'goal') {
      push(goalTxByDay, t.date, t);
      goalNetByDay.set(t.date, (goalNetByDay.get(t.date) ?? 0) + t.amount);
    } else if (t.kind === 'debt' && t.debtId) {
      push(debtTxs, t.debtId, t);
    }
  }

  const sumDays = (m: Map<ISODate, Cents>, from: ISODate, to: ISODate) => {
    let s = 0;
    const end = minDate(to, today);
    for (let d = from; d <= end; d = addDays(d, 1)) s += m.get(d) ?? 0;
    return s;
  };
  const flexSpent = (from: ISODate, to: ISODate) => sumDays(flexByDay, from, to);
  const catSpent = (id: ID, from: ISODate, to: ISODate) => {
    let s = 0;
    const end = minDate(to, today);
    for (let d = from; d <= end; d = addDays(d, 1)) s += catByDay.get(d)?.get(id) ?? 0;
    return s;
  };
  const flexBudget = (from: ISODate, to: ISODate) => {
    let s = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) s += dailyFlexBudget(data, d);
    return Math.round(s);
  };
  const debtPaid = (id: ID, from: ISODate, to: ISODate) =>
    (debtTxs.get(id) ?? []).filter((t) => t.date >= from && t.date <= to).reduce((a, t) => a + t.amount, 0);

  const goalsById = new Map(data.goals.map((g) => [g.id, g]));
  const timelines = new Map(data.debts.map((d) => [d.id, debtTimeline(d, txns, today)]));
  const debtEventsByDay = new Map<ISODate, { debt: Debt; ev: DebtEvent }[]>();
  for (const debt of data.debts) {
    for (const ev of timelines.get(debt.id)!.events) push(debtEventsByDay, ev.date, { debt, ev });
  }

  // ---------- Running state ----------
  let xp = 0;
  let hp = HP.max;
  let level = 1;
  let lowPoint = false;
  const events: GameEvent[] = [];
  const done = new Set<string>();
  const achieved = new Map<string, ISODate>();
  const xpByMonth: Record<MonthKey, number> = {};
  const hpByDay: Record<ISODate, number> = {};
  const allowanceByDay = new Map<ISODate, Cents>();

  const once = (id: string) => {
    if (done.has(id)) return false;
    done.add(id);
    return true;
  };

  const unlock = (id: string, date: ISODate) => {
    if (achieved.has(id)) return;
    achieved.set(id, date);
    const def = achievementById(id);
    events.push({ id: `ach:${id}`, date, type: 'achievement', title: def?.name ?? id, detail: def?.desc, ref: id });
  };

  /** progress = savings/debt/budget-adherence XP, never reduced. Habit XP is halved while wounded. */
  const award = (id: string, date: ISODate, amount: number, title: string, opts: { progress?: boolean; detail?: string; ref?: string } = {}) => {
    if (amount <= 0 || !once(id)) return;
    const halved = !opts.progress && hp < HP.woundedBelow;
    const gained = halved ? Math.ceil(amount / 2) : amount;
    xp += gained;
    const m = monthOf(date);
    xpByMonth[m] = (xpByMonth[m] ?? 0) + gained;
    events.push({ id, date, type: 'xp', title, detail: opts.detail, xp: gained, halved: halved || undefined, ref: opts.ref });
    const newLevel = levelFromXp(xp);
    while (level < newLevel) {
      level++;
      events.push({ id: `level:${level}`, date, type: 'level', title: `Promoted to level ${level}`, detail: rankFor(level).name, level });
      if (level >= 5) unlock('level-5', date);
      if (level >= 10) unlock('level-10', date);
    }
  };

  const changeHp = (id: string, date: ISODate, delta: number, title: string, detail?: string) => {
    if (!once(id)) return;
    const before = hp;
    hp = Math.max(0, Math.min(HP.max, hp + delta));
    if (hp === before) return;
    events.push({ id, date, type: 'hp', title, detail, hp: hp - before });
    if (hp < HP.woundedBelow) lowPoint = true;
    if (hp === HP.max && lowPoint) {
      unlock('comeback', date);
      lowPoint = false;
    }
  };

  let dayStreak = newDayStreak();
  let weekStreak: WeekStreak = { current: 0, best: 0 };
  let month = '';
  let limits: Record<ID, Cents> = {};
  let flexLimit = 0;
  let catMonthSpent = new Map<ID, Cents>();
  let flexMonthSpent = 0;
  const goalRunning = new Map<ID, Cents>(data.goals.map((g) => [g.id, g.startingAmount]));
  let campaignSaved = 0;
  let campaignSavedMax = 0;
  interface DebtRun { bal: Cents; defeated: boolean; monthPaid: Cents; balAtMonthStart: Cents | null }
  const debtRun = new Map<ID, DebtRun>();

  const evalCtx: QuestEvalContext = {
    reported: (d) => reportedDays.has(d),
    catSpent,
    flexSpent,
    allowance: (d) => allowanceByDay.get(d) ?? 0,
    goalNet: (from, to) => sumDays(goalNetByDay, from, to),
    debtPaid,
    debtMin: (id) => data.debts.find((x) => x.id === id)?.minPayment ?? 0,
  };

  const genCtx = (d: ISODate, ws: ISODate): QuestGenContext => ({
    categories: data.categories,
    goals: data.goals
      .filter((g) => !g.archived && g.createdOn <= d)
      .map((g) => ({ id: g.id, name: g.name, funded: (goalRunning.get(g.id) ?? 0) >= g.target })),
    debts: data.debts
      .filter((x) => !x.archived)
      .map((x) => ({ id: x.id, name: x.name, open: !!debtRun.get(x.id) && !debtRun.get(x.id)!.defeated })),
    monthlyIncome: data.settings.monthlyIncome,
    weekFlexBudget: flexBudget(ws, addDays(ws, 6)),
  });

  const closeMonth = (m: MonthKey) => {
    const date = lastOfMonth(m);
    const days = eachDay(maxDate(firstOfMonth(m), start), date);
    const reportedCount = days.filter((x) => reportedDays.has(x)).length;
    const lim = limitsForMonth(data, m);
    const snap = data.closedMonths[m];
    if (days.length >= 7 && reportedCount >= Math.ceil(days.length * MONTH_MIN_REPORT_RATIO)) {
      const considered = data.categories.filter((c) =>
        snap ? c.id in snap.limits : !c.archived || (catMonthSpent.get(c.id) ?? 0) > 0,
      );
      let under = 0;
      let allUnder = considered.length > 0;
      for (const c of considered) {
        const spent = catMonthSpent.get(c.id) ?? 0;
        const limit = lim[c.id] ?? 0;
        if (spent <= limit) {
          if (limit > 0) under++;
        } else allUnder = false;
      }
      award(`month-cats:${m}`, date, under * XP.monthCategoryUnder, `${under} categories under budget`, { progress: true, detail: fmtMonth(m) });
      if (allUnder) {
        award(`month-all:${m}`, date, XP.monthAllUnder, 'Every category under budget', { progress: true, detail: fmtMonth(m) });
        unlock('month-under', date);
      }
    }
    for (const debt of data.debts) {
      const r = debtRun.get(debt.id);
      if (!r || r.defeated || r.balAtMonthStart === null || r.balAtMonthStart <= 0) continue;
      if (debt.minPayment > 0 && r.monthPaid < debt.minPayment) {
        changeHp(`hp:min:${m}:${debt.id}`, date, -HP.missedMinimum, `Missed minimum on ${debt.name}`, `${money(r.monthPaid)} of ${money(debt.minPayment)} paid in ${fmtMonth(m)}`);
      }
    }
  };

  const evalWeek = (ws: ISODate) => {
    const we = addDays(ws, 6);
    const reportedCount = eachDay(ws, we).filter((x) => reportedDays.has(x)).length;
    const spent = flexSpent(ws, we);
    const budget = flexBudget(ws, we);
    if (reportedCount < WEEK_MIN_REPORT_DAYS) {
      weekStreak = stepWeekStreak(weekStreak, false);
      events.push({ id: `week:${ws}`, date: we, type: 'streak', title: 'Week unverified', detail: `Only ${reportedCount} of 7 days reported. ${WEEK_MIN_REPORT_DAYS} needed to count.` });
      return;
    }
    if (spent <= budget) {
      weekStreak = stepWeekStreak(weekStreak, true);
      award(`week:${ws}`, we, XP.weekUnderBudget, 'Week held under budget', { progress: true, detail: `${money(spent)} of ${money(budget)} pace` });
      changeHp(`hp:week:${ws}`, we, HP.weekBonus, 'Week held', 'Bonus for a full week under budget');
      unlock('week-under', we);
      if (weekStreak.current >= 4) unlock('weeks-4', we);
      const bonus = XP.weekStreak[weekStreak.current];
      if (bonus) award(`streak-week:${weekStreak.current}`, we, bonus, `${weekStreak.current} weeks holding the line`, { progress: true });
    } else {
      weekStreak = stepWeekStreak(weekStreak, false);
      events.push({ id: `week:${ws}`, date: we, type: 'streak', title: 'Week lost', detail: `${money(spent - budget)} over pace (${money(spent)} of ${money(budget)})` });
    }
  };

  let weekQuests: Quest[] = [];
  let weekQuestsStart = '';
  let dailyStatus: QuestStatus[] = [];
  let weeklyStatus: QuestStatus[] = [];

  for (const d of eachDay(start, today)) {
    const isToday = d === today;
    const endedThrough = isToday ? addDays(d, -1) : d;
    const m = monthOf(d);

    // 1. Month boundary
    if (m !== month) {
      if (month) closeMonth(month);
      month = m;
      limits = limitsForMonth(data, m);
      flexLimit = flexLimitForMonth(data, m);
      catMonthSpent = new Map();
      flexMonthSpent = 0;
      for (const r of debtRun.values()) {
        r.monthPaid = 0;
        r.balAtMonthStart = r.bal;
      }
      if (d !== start) changeHp(`hp:month:${m}`, d, HP.monthStart, 'Resupplied', `${fmtMonth(m)} begins`);
    }

    // 2. Week boundary
    const ws = weekStartOf(d, wk);
    if (ws === d && d !== start && addDays(d, -7) >= start) evalWeek(addDays(d, -7));

    // 3. Debts enter the field on their balance date (or campaign start)
    for (const debt of data.debts) {
      if (debtRun.has(debt.id) || maxDate(debt.balanceAsOf, start) !== d) continue;
      const bal = debt.balanceAsOf < start ? debtTimeline(debt, txns, addDays(start, -1)).balance : debt.balance;
      debtRun.set(debt.id, { bal, defeated: bal <= 0, monthPaid: 0, balAtMonthStart: debt.balanceAsOf < firstOfMonth(m) ? bal : null });
    }

    // 4. Start-of-day allowance
    const allowance = dailyAllowance(flexLimit, flexMonthSpent, d);
    allowanceByDay.set(d, allowance);

    // 5. Missions for the day / week
    const dq = dailyQuests(d, genCtx(d, ws));
    if (ws !== weekQuestsStart) {
      weekQuestsStart = ws;
      weekQuests = weeklyQuests(ws, genCtx(d, ws));
    }

    // 6. Spending → over-budget damage
    let breachToday = false;
    for (const [cid, amt] of catByDay.get(d) ?? []) {
      const before = catMonthSpent.get(cid) ?? 0;
      const after = before + amt;
      catMonthSpent.set(cid, after);
      const cat = cats.get(cid);
      if (isFlexible(cat)) flexMonthSpent += amt;
      const limit = limits[cid] ?? cat?.limit ?? 0;
      const name = cat?.name ?? 'A category';
      if (after > limit && before <= limit) {
        breachToday = true;
        changeHp(`hp:breach:${m}:${cid}`, d, -HP.breach, `${name} over budget`, `${money(after - limit)} over its ${money(limit)} limit`);
      }
      const severe = limit * HP.severeThreshold;
      if (limit > 0 && after > severe && before <= severe) {
        changeHp(`hp:severe:${m}:${cid}`, d, -HP.severeBreach, `${name} past 125% of budget`, `${money(after)} spent of ${money(limit)}`);
      }
    }

    // 7. Reporting in
    const reported = reportedDays.has(d);
    const step = stepDayStreak(dayStreak, { date: d, reported, isToday });
    dayStreak = step.state;
    if (step.outcome === 'shielded') {
      events.push({ id: `shield:${d}`, date: d, type: 'streak', title: `${L.shield} absorbed a missed day`, detail: `Streak held at ${dayStreak.current} days. Next plate arrives next month.` });
    } else if (step.outcome === 'broken') {
      events.push({ id: `streak-broken:${d}`, date: d, type: 'streak', title: 'Report-in streak broken', detail: 'Missed a day with no armor plate left this month. Report in today to start fresh.' });
    }
    if (reported) {
      award(`report:${d}`, d, XP.dailyReport, 'Daily report filed');
      unlock('first-report', d);
      const bonus = XP.dayStreak[dayStreak.current];
      if (bonus) award(`streak-day:${dayStreak.current}`, d, bonus, `${dayStreak.current}-day report streak`);
      if (dayStreak.current >= 7) unlock('streak-7', d);
      if (dayStreak.current >= 30) unlock('streak-30', d);
      if (dayStreak.current >= 100) unlock('streak-100', d);
    }

    // 8. Savings → crate milestones
    for (const t of goalTxByDay.get(d) ?? []) {
      const g = goalsById.get(t.goalId ?? '');
      if (g) {
        const before = goalRunning.get(g.id) ?? 0;
        const after = before + t.amount;
        goalRunning.set(g.id, after);
        for (const pct of [25, 50, 75, 100]) {
          const threshold = Math.ceil((g.target * pct) / 100);
          if (g.target <= 0 || before >= threshold || after < threshold) continue;
          award(`goal:${g.id}:${pct}`, d, XP.goalMilestone[pct], pct === 100 ? `${g.name} fully funded` : `${g.name} ${pct}% funded`, { progress: true, ref: g.id });
          if (pct === 100) {
            unlock('goal-funded', d);
            if (once(`crate-ready:${g.id}`)) events.push({ id: `crate-ready:${g.id}`, date: d, type: 'crate-ready', title: `${L.chest} ready: ${g.name}`, detail: 'Open it to claim your reward.', ref: g.id });
          }
        }
      }
      campaignSaved += t.amount;
      if (campaignSaved > campaignSavedMax) {
        for (const [threshold, x] of XP.savingsTotals) {
          if (campaignSavedMax < threshold && campaignSaved >= threshold) {
            award(`saved:${threshold}`, d, x, `${money(threshold, { whole: true })} saved this campaign`, { progress: true });
          }
        }
        campaignSavedMax = campaignSaved;
        if (campaignSavedMax >= 100_000) unlock('saved-1k', d);
        if (campaignSavedMax >= 500_000) unlock('saved-5k', d);
      }
    }
    for (const g of data.goals) {
      if (g.openedOn === d && once(`crate-opened:${g.id}`)) {
        events.push({ id: `crate-opened:${g.id}`, date: d, type: 'crate-opened', title: `Opened: ${g.name}`, ref: g.id });
        unlock('crate-opened', d);
      }
    }

    // 9. Debt bosses: damage, interest, extra-payment XP, defeat
    for (const { debt, ev } of debtEventsByDay.get(d) ?? []) {
      const r = debtRun.get(debt.id);
      if (!r) continue;
      r.bal = ev.balance;
      if (ev.type === 'interest') {
        events.push({ id: `heal:${debt.id}:${d}`, date: d, type: 'boss-heal', title: `${debt.name} regrouped`, detail: `${money(ev.amount)} interest added`, amount: ev.amount, ref: debt.id });
        continue;
      }
      events.push({
        id: `hit:${ev.txId}`, date: d, type: 'boss-hit', title: `${money(ev.amount)} damage to ${debt.name}`,
        detail: ev.balance > 0 ? `${money(ev.balance)} left` : 'Target down', amount: ev.amount, ref: debt.id,
      });
      const extraBefore = Math.max(0, r.monthPaid - debt.minPayment);
      r.monthPaid += ev.amount;
      const extraAfter = Math.max(0, r.monthPaid - debt.minPayment);
      const gain = debtExtraXp(extraAfter) - debtExtraXp(extraBefore);
      if (gain > 0) {
        award(`extra:${debt.id}:${ev.txId}`, d, gain, `Extra rounds on ${debt.name}`, { progress: true, detail: `${money(extraAfter)} above the minimum this month`, ref: debt.id });
        unlock('extra-payment', d);
      }
      if (ev.balance <= 0 && !r.defeated) {
        r.defeated = true;
        award(`boss:${debt.id}`, d, XP.bossDefeated, `${L.defeated}: ${debt.name}`, { progress: true, ref: debt.id });
        events.push({ id: `defeat:${debt.id}`, date: d, type: 'boss-defeated', title: `${L.defeated}: ${debt.name}`, ref: debt.id });
        unlock('boss-1', d);
        const tracked = data.debts.filter((x) => !x.archived && x.originalBalance > 0);
        if (tracked.length && tracked.every((x) => debtRun.get(x.id)?.defeated)) unlock('boss-all', d);
      }
    }

    // 10. End of a finished day: recovery
    if (!isToday) {
      if (reported && !breachToday && (flexByDay.get(d) ?? 0) <= allowance) {
        let anyOver = false;
        for (const [cid, spent] of catMonthSpent) if (spent > (limits[cid] ?? cats.get(cid)?.limit ?? 0)) anyOver = true;
        changeHp(`hp:regen:${d}`, d, regenAmount(hp, anyOver), 'Held the line', anyOver ? 'Within today’s allowance (slower while a category is over budget)' : 'Reported in and stayed within the daily allowance');
      }
      if (reported && (flexByDay.get(d) ?? 0) === 0) unlock('dark-day', d);
    }

    // 11. Missions
    const dStatus = dq.map((q) => evaluateQuest(q, evalCtx, endedThrough));
    const wStatus = weekQuests.map((q) => evaluateQuest(q, evalCtx, endedThrough));
    for (const st of [...dStatus, ...wStatus]) {
      if (st.state === 'complete') award(st.quest.id, st.completedOn ?? d, st.quest.xp, `${L.questComplete}: ${st.quest.title}`, { progress: st.quest.progressXp });
    }
    if (isToday) {
      dailyStatus = dStatus;
      weeklyStatus = wStatus;
    }

    hpByDay[d] = hp;
  }

  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ---------- Snapshot for the UI ----------
  const curMonth = monthOf(today);
  const bosses: BossState[] = data.debts
    .filter((x) => !x.archived)
    .map((debt) => {
      const tl = timelines.get(debt.id)!;
      return {
        debt,
        maxHp: Math.max(tl.peak, 1),
        hp: Math.max(0, tl.balance),
        defeated: tl.balance <= 0,
        defeatedOn: tl.defeatedOn,
        timeline: tl.events,
        paidThisMonth: paidInMonth(debt, txns, curMonth),
        totalPaid: tl.events.filter((e) => e.type === 'payment').reduce((a, e) => a + e.amount, 0),
        totalInterest: tl.events.filter((e) => e.type === 'interest').reduce((a, e) => a + e.amount, 0),
      };
    });

  const opened = data.goals
    .filter((g) => g.openedOn)
    .sort((a, b) => (a.openedOn! === b.openedOn! ? a.id.localeCompare(b.id) : a.openedOn! < b.openedOn! ? -1 : 1));
  const cratesOpened = opened.length;
  const nextReward = CRATE_TRACK[cratesOpened] ?? null;
  const crates: CrateState[] = data.goals
    .filter((g) => !g.archived)
    .map((goal) => {
      const saved = goalSavedTotal(goal, txns, today);
      const isOpened = !!goal.openedOn;
      return {
        goal,
        saved,
        pct: goal.target > 0 ? Math.min(1, saved / goal.target) : 0,
        ready: goal.target > 0 && saved >= goal.target,
        opened: isOpened,
        rewardId: isOpened ? goal.rewardId ?? null : nextReward,
      };
    });

  const tm = monthOf(today);
  return {
    xp,
    level,
    levelInfo: levelInfo(xp),
    rank: rankFor(level),
    hp,
    wounded: hp < HP.woundedBelow,
    dayStreak: {
      current: dayStreak.current,
      best: dayStreak.best,
      todayReported: reportedDays.has(today),
      shieldReady: shieldAvailable(dayStreak, tm),
      shieldUsedOn: dayStreak.shieldsUsed[tm],
    },
    weekStreak,
    events,
    daily: dailyStatus,
    weekly: weeklyStatus,
    weekEnds: addDays(weekStartOf(today, wk), 6),
    bosses,
    crates,
    achievements: ACHIEVEMENTS.map((def) => ({ def, unlockedOn: achieved.get(def.id) })),
    achievedIds: new Set(achieved.keys()),
    cratesOpened,
    campaignSaved,
    hpByDay,
    xpByMonth,
  };
}
