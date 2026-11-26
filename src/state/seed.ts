import { SCHEMA_VERSION, type AppData, type Category, type ISODate, type Transaction } from '../domain/types';
import { addDays, addMonths, clampDay, dayOfMonth, daysInMonth, firstOfMonth, lastOfMonth, minDate, monthOf } from '../domain/dates';
import { autoPostRecurring } from '../domain/recurring';
import { mulberry32 } from '../game/rng';
import { closeMonths } from './reducer';
import { deriveGame } from '../game/derive';

const usd = (d: number) => Math.round(d * 100);

const baseSettings = (income: number): AppData['settings'] => ({
  monthlyIncome: income,
  gameEnabled: true,
  theme: 'night',
  weekStartsOn: 1,
});

const baseGame = (): AppData['game'] => ({
  equipped: { headgear: 'cover', gear: 'utilities', title: 'rank' },
  seenEventIds: [],
});

export const DEFAULT_CATEGORIES: Omit<Category, 'order'>[] = [
  { id: 'c_rent', name: 'Rent', icon: '🏠', limit: 0, fixed: true, essential: true },
  { id: 'c_util', name: 'Utilities', icon: '💡', limit: 0, fixed: true, essential: true },
  { id: 'c_phone', name: 'Phone & Internet', icon: '📶', limit: 0, fixed: true, essential: true },
  { id: 'c_groc', name: 'Groceries', icon: '🛒', limit: 0, fixed: false, essential: true },
  { id: 'c_gas', name: 'Gas', icon: '⛽', limit: 0, fixed: false, essential: true },
  { id: 'c_dine', name: 'Dining Out', icon: '🍔', limit: 0, fixed: false, essential: false },
  { id: 'c_fun', name: 'Fun', icon: '🎮', limit: 0, fixed: false, essential: false },
  { id: 'c_shop', name: 'Shopping', icon: '🛍️', limit: 0, fixed: false, essential: false },
];

/** A clean slate with common categories (limits at $0) for a real start. */
export function createEmptyData(today: ISODate): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    campaignStart: today,
    isSample: false,
    settings: baseSettings(0),
    categories: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i })),
    transactions: [],
    recurring: [],
    goals: [],
    debts: [],
    checkIns: [],
    closedMonths: {},
    game: baseGame(),
  };
}

/**
 * Realistic sample data: ~2.5 months of history ending yesterday, generated relative to
 * `today` so it always looks current. Deterministic (fixed RNG seed).
 */
export function createSampleData(today: ISODate): AppData {
  const rng = mulberry32(1775);
  const rand = (a: number, b: number) => a + rng() * (b - a);
  const pickFrom = <T,>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
  const cur = monthOf(today);
  const months = [addMonths(cur, -2), addMonths(cur, -1), cur];
  const start = firstOfMonth(months[0]);
  const yesterday = addDays(today, -1);
  const day = (m: string, d: number) => clampDay(m, d);

  const categories: Category[] = [
    { id: 'c_rent', name: 'Rent', icon: '🏠', limit: usd(1250), fixed: true, essential: true, order: 0 },
    { id: 'c_util', name: 'Utilities', icon: '💡', limit: usd(160), fixed: true, essential: true, order: 1 },
    { id: 'c_phone', name: 'Phone & Internet', icon: '📶', limit: usd(110), fixed: true, essential: true, order: 2 },
    { id: 'c_ins', name: 'Car Insurance', icon: '🛡️', limit: usd(140), fixed: true, essential: true, order: 3 },
    { id: 'c_subs', name: 'Subscriptions', icon: '📺', limit: usd(45), fixed: true, essential: false, order: 4 },
    { id: 'c_groc', name: 'Groceries', icon: '🛒', limit: usd(450), fixed: false, essential: true, order: 5 },
    { id: 'c_gas', name: 'Gas', icon: '⛽', limit: usd(180), fixed: false, essential: true, order: 6 },
    { id: 'c_dine', name: 'Dining Out', icon: '🍔', limit: usd(200), fixed: false, essential: false, order: 7 },
    { id: 'c_fun', name: 'Fun', icon: '🎮', limit: usd(150), fixed: false, essential: false, order: 8 },
    { id: 'c_shop', name: 'Shopping', icon: '🛍️', limit: usd(120), fixed: false, essential: false, order: 9 },
  ];

  const data: AppData = {
    schemaVersion: SCHEMA_VERSION,
    campaignStart: start,
    isSample: true,
    settings: baseSettings(usd(3800)),
    categories,
    transactions: [],
    recurring: [
      { id: 'r_pay', name: 'Paycheck', kind: 'income', amount: usd(1900), schedule: { freq: 'semimonthly', days: [1, 15] }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_rent', name: 'Rent', kind: 'expense', categoryId: 'c_rent', amount: usd(1250), schedule: { freq: 'monthly', day: 1 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_ins', name: 'Car insurance', kind: 'expense', categoryId: 'c_ins', amount: usd(140), schedule: { freq: 'monthly', day: 3 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_phone', name: 'Phone & internet', kind: 'expense', categoryId: 'c_phone', amount: usd(110), schedule: { freq: 'monthly', day: 8 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_util', name: 'Electric & water', kind: 'expense', categoryId: 'c_util', amount: usd(150), schedule: { freq: 'monthly', day: 12 }, startDate: start, autoPost: false, skipped: [], active: true },
      { id: 'r_subs', name: 'Streaming', kind: 'expense', categoryId: 'c_subs', amount: usd(45), schedule: { freq: 'monthly', day: 18 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_car', name: 'Car loan autopay', kind: 'debt', debtId: 'd_car', amount: usd(310), schedule: { freq: 'monthly', day: 20 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_furn', name: 'Furniture loan autopay', kind: 'debt', debtId: 'd_furn', amount: usd(50), schedule: { freq: 'monthly', day: 5 }, startDate: start, autoPost: true, skipped: [], active: true },
      { id: 'r_cc', name: 'Credit card minimum', kind: 'debt', debtId: 'd_cc', amount: usd(75), schedule: { freq: 'monthly', day: 25 }, startDate: start, autoPost: false, skipped: [], active: true },
      { id: 'r_ef', name: 'Auto-save: Emergency Fund', kind: 'goal', goalId: 'g_ef', amount: usd(150), schedule: { freq: 'semimonthly', days: [1, 15] }, startDate: start, autoPost: true, skipped: [], active: true },
    ],
    goals: [
      { id: 'g_ef', name: 'Emergency Fund', icon: '🧰', target: usd(3000), startingAmount: usd(900), targetDate: lastOfMonth(addMonths(cur, 7)), createdOn: start },
      { id: 'g_phone', name: 'New Phone', icon: '📱', target: usd(600), startingAmount: usd(300), targetDate: lastOfMonth(cur), createdOn: start },
      { id: 'g_trip', name: 'Leave Trip', icon: '✈️', target: usd(1200), startingAmount: 0, targetDate: lastOfMonth(addMonths(cur, 4)), createdOn: start },
      { id: 'g_truck', name: 'Truck Down Payment', icon: '🛻', target: usd(5000), startingAmount: usd(600), targetDate: lastOfMonth(addMonths(cur, 14)), createdOn: start },
    ],
    debts: [
      { id: 'd_cc', name: 'Credit Card', icon: '💳', originalBalance: usd(2600), balance: usd(2600), balanceAsOf: start, apr: 24.99, minPayment: usd(75), dueDay: 25 },
      { id: 'd_car', name: 'Car Loan', icon: '🚗', originalBalance: usd(18500), balance: usd(12400), balanceAsOf: start, apr: 6.9, minPayment: usd(310), dueDay: 20 },
      { id: 'd_furn', name: 'Furniture Loan', icon: '🛋️', originalBalance: usd(900), balance: usd(250), balanceAsOf: start, apr: 0, minPayment: usd(50), dueDay: 5 },
    ],
    checkIns: [],
    closedMonths: {},
    game: baseGame(),
  };

  let n = 0;
  const id = () => `seed_${(n++).toString(36)}`;
  const tx = (t: Omit<Transaction, 'id' | 'createdAt' | 'source' | 'loggedOn'> & { loggedOn?: ISODate; source?: Transaction['source'] }): Transaction => ({
    id: id(),
    source: 'manual',
    loggedOn: t.loggedOn ?? t.date,
    createdAt: `${t.loggedOn ?? t.date}T18:30:00.000Z`,
    ...t,
  });

  // ---- Missed report-in days (to exercise armor plates and a broken streak) ----
  const gaps = new Set<ISODate>([day(months[0], 9), day(months[0], 22), day(months[1], 17)]);
  if (dayOfMonth(today) > 9) {
    gaps.add(day(cur, 6));
    gaps.add(day(cur, 7));
  }
  const loggedOnFor = (d: ISODate) => {
    let l = d;
    while (gaps.has(l)) l = addDays(l, 1);
    return minDate(l, yesterday);
  };

  // ---- Day-to-day spending, shaped per month ----
  const plan: Record<string, { perWeek: number; notes: string[]; min: number; max: number }> = {
    c_groc: { perWeek: 2, notes: ['Commissary', 'Grocery run', 'Warehouse club', 'Corner store'], min: 25, max: 110 },
    c_gas: { perWeek: 1.1, notes: ['Fill-up'], min: 32, max: 55 },
    c_dine: { perWeek: 3.2, notes: ['Burger joint', 'Pizza night', 'Tacos', 'Coffee', 'Wings with the guys', 'Sub shop', 'Diner breakfast', 'Ramen'], min: 6, max: 38 },
    c_fun: { perWeek: 1.3, notes: ['Movie', 'Bowling', 'Game DLC', 'Range day', 'Golf range', 'Arcade'], min: 10, max: 55 },
    c_shop: { perWeek: 0.6, notes: ['Boots', 'Online order', 'Gym clothes', 'Phone case', 'Tools'], min: 15, max: 70 },
  };
  const progress = (dayOfMonth(today) - 1) / daysInMonth(cur);
  const factors: Record<string, number>[] = [
    { c_groc: 0.93, c_gas: 0.88, c_dine: 1.12, c_fun: 0.9, c_shop: 0.7 },
    { c_groc: 0.95, c_gas: 0.9, c_dine: 0.92, c_fun: 0.85, c_shop: 0.6 },
    { c_groc: 0.9 * progress, c_gas: 0.95 * progress, c_dine: Math.min(0.92, progress * 1.05), c_fun: progress >= 0.45 ? 0.82 : 0.6 * progress, c_shop: 0.4 * progress },
  ];

  months.forEach((m, mi) => {
    const last = mi === 2 ? yesterday : lastOfMonth(m);
    if (last < firstOfMonth(m)) return;
    const days: ISODate[] = [];
    for (let d = firstOfMonth(m); d <= last; d = addDays(d, 1)) days.push(d);
    for (const cat of categories.filter((c) => plan[c.id])) {
      const p = plan[cat.id];
      const target = cat.limit * factors[mi][cat.id];
      const count = Math.max(1, Math.round((days.length / 7) * p.perWeek));
      const weights = Array.from({ length: count }, () => rand(p.min, p.max));
      const total = weights.reduce((a, b) => a + b, 0);
      let left = Math.round(target);
      weights.forEach((w, i) => {
        const amount = i === count - 1 ? left : Math.round((target * w) / total);
        left -= amount;
        if (amount <= 0) return;
        const date = pickFrom(days);
        data.transactions.push(tx({ kind: 'expense', categoryId: cat.id, amount, date, loggedOn: loggedOnFor(date), note: pickFrom(p.notes) }));
      });
    }
  });

  // Yesterday's splurge pushes Fun over budget, so the first launch shows the HP penalty + recovery path.
  if (progress >= 0.45) {
    const d = yesterday;
    data.transactions.push(tx({ kind: 'expense', categoryId: 'c_fun', amount: usd(48), date: d, loggedOn: loggedOnFor(d), note: 'Concert tickets' }));
  }

  // ---- Manually logged bills (utilities vary; card minimum is paid by hand) ----
  const utilAmounts = [usd(138.42), usd(152.18), usd(149.9)];
  months.forEach((m, mi) => {
    const u = day(m, 12);
    if (mi < 2) data.transactions.push(tx({ kind: 'expense', categoryId: 'c_util', amount: utilAmounts[mi], date: u, loggedOn: loggedOnFor(u), note: 'Electric & water', recurringId: 'r_util', occurrence: u }));
    const c = day(m, 25);
    if (c <= yesterday) data.transactions.push(tx({ kind: 'debt', debtId: 'd_cc', amount: usd(75), date: c, loggedOn: loggedOnFor(c), note: 'Credit card minimum', recurringId: 'r_cc', occurrence: c }));
  });
  // Extra card payments (above the minimum).
  [[0, 26, 100], [1, 27, 150], [2, 10, 60]].forEach(([mi, d, amt]) => {
    const date = day(months[mi], d);
    if (date <= yesterday) data.transactions.push(tx({ kind: 'debt', debtId: 'd_cc', amount: usd(amt), date, loggedOn: loggedOnFor(date), note: 'Extra payment' }));
  });
  // Savings contributions by hand.
  [[0, 20, 'g_phone', 150], [1, 16, 'g_truck', 200], [1, 28, 'g_trip', 100], [2, 2, 'g_trip', 75], [2, 10, 'g_phone', 150]].forEach(([mi, d, g, amt]) => {
    const date = day(months[mi as number], d as number);
    if (date <= yesterday) data.transactions.push(tx({ kind: 'goal', goalId: g as string, amount: usd(amt as number), date, loggedOn: loggedOnFor(date), note: 'Transfer to savings' }));
  });

  // ---- "No spending today" reports on clean days ----
  const manualDays = new Set(data.transactions.filter((t) => t.source === 'manual').map((t) => t.loggedOn));
  for (let d = start; d <= yesterday; d = addDays(d, 1)) {
    if (!gaps.has(d) && !manualDays.has(d)) data.checkIns.push(d);
  }

  // ---- Post recurring items, close past months ----
  let out = autoPostRecurring(data, today, id, `${today}T08:00:00.000Z`).data;
  out = closeMonths(out, today);
  for (const k of Object.keys(out.closedMonths)) out.closedMonths[k] = { ...out.closedMonths[k], seen: true };

  // Mark history as already seen, except yesterday's events so the first launch shows the feedback loop.
  const game = deriveGame(out, today);
  out.game.seenEventIds = game.events.filter((e) => e.date < yesterday).map((e) => e.id).slice(-600);
  return out;
}
