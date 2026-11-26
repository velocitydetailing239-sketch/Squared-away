import { SCHEMA_VERSION, type AppData, type Category, type Transaction, type TxKind } from '../domain/types';

let n = 0;

export function cat(id: string, limit: number, opts: Partial<Category> = {}): Category {
  return { id, name: id, icon: '•', limit, fixed: false, essential: true, order: n++, ...opts };
}

/** Minimal data set: one flexible category "food" ($300) and one fixed "rent" ($1,000). */
export function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    campaignStart: '2026-03-01',
    isSample: false,
    settings: { monthlyIncome: 300_000, gameEnabled: true, theme: 'night', weekStartsOn: 1 },
    categories: [cat('food', 30_000), cat('rent', 100_000, { fixed: true }), cat('fun', 10_000, { essential: false })],
    transactions: [],
    recurring: [],
    goals: [],
    debts: [],
    checkIns: [],
    closedMonths: {},
    game: { equipped: { headgear: 'cover', gear: 'utilities', title: 'rank' }, seenEventIds: [] },
    ...overrides,
  };
}

let t = 0;
export function tx(
  date: string,
  amount: number,
  opts: Partial<Transaction> & { kind?: TxKind } = {},
): Transaction {
  const kind = opts.kind ?? 'expense';
  return {
    id: `tx${t++}`,
    kind,
    amount,
    date,
    loggedOn: opts.loggedOn ?? date,
    createdAt: `${opts.loggedOn ?? date}T12:00:00.000Z`,
    categoryId: kind === 'expense' ? opts.categoryId ?? 'food' : undefined,
    source: 'manual',
    ...opts,
  };
}

/** One small expense logged on each day in [from, to]. */
export function dailyLogs(days: string[], amount = 500, categoryId = 'food'): Transaction[] {
  return days.map((d) => tx(d, amount, { categoryId }));
}
