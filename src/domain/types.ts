/**
 * Core data model. Everything the app persists lives in `AppData`.
 * The game layer is *derived* from this data (see game/derive.ts) and is never stored,
 * so XP/HP always reflect the real financial record — edit or delete a transaction and
 * the game recalculates.
 */

export type ID = string;
/** Local calendar date: 'YYYY-MM-DD'. */
export type ISODate = string;
/** Calendar month: 'YYYY-MM'. */
export type MonthKey = string;
/** Integer cents. All money is stored in cents so totals never drift. */
export type Cents = number;

export type TxKind = 'expense' | 'income' | 'goal' | 'debt';

export interface Category {
  id: ID;
  name: string;
  icon: string;
  /** Monthly limit in cents. */
  limit: Cents;
  /** Fixed bills (rent, phone). Excluded from safe-to-spend and weekly pace. */
  fixed: boolean;
  /** Non-essential categories (dining out, fun) are what missions target. */
  essential: boolean;
  archived?: boolean;
  order: number;
}

export interface Transaction {
  id: ID;
  kind: TxKind;
  /** Positive cents. Goal withdrawals are the only negative amounts. */
  amount: Cents;
  /** When the money moved. Decides which month/day it counts toward. */
  date: ISODate;
  /** The day it was entered. Report-in streaks use this, so they can't be backfilled. */
  loggedOn: ISODate;
  createdAt: string;
  categoryId?: ID;
  goalId?: ID;
  debtId?: ID;
  note?: string;
  source: 'manual' | 'recurring';
  recurringId?: ID;
  /** The scheduled date this transaction fulfils (recurring only). */
  occurrence?: ISODate;
}

export type Schedule =
  | { freq: 'monthly'; day: number }
  | { freq: 'semimonthly'; days: [number, number] }
  | { freq: 'weekly'; anchor: ISODate }
  | { freq: 'biweekly'; anchor: ISODate };

export interface Recurring {
  id: ID;
  name: string;
  kind: TxKind;
  amount: Cents;
  categoryId?: ID;
  goalId?: ID;
  debtId?: ID;
  schedule: Schedule;
  startDate: ISODate;
  endDate?: ISODate;
  /** true = post automatically on the due date. false = shows as "due" until you log or skip it. */
  autoPost: boolean;
  /** Auto-post bookkeeping: last date already processed. */
  postedThrough?: ISODate;
  skipped: ISODate[];
  active: boolean;
}

export interface Goal {
  id: ID;
  name: string;
  icon: string;
  target: Cents;
  /** Already saved before you started tracking. Counts toward the goal, not toward XP. */
  startingAmount: Cents;
  targetDate?: ISODate;
  createdOn: ISODate;
  /** Set when the supply crate is opened. */
  openedOn?: ISODate;
  rewardId?: string;
  archived?: boolean;
}

export interface Debt {
  id: ID;
  name: string;
  icon: string;
  /** Highest balance — the boss's max HP. */
  originalBalance: Cents;
  /** Balance at the start of `balanceAsOf`. Payments dated on/after that day reduce it. */
  balance: Cents;
  balanceAsOf: ISODate;
  /** APR as a percentage, e.g. 24.99 */
  apr: number;
  minPayment: Cents;
  dueDay?: number;
  archived?: boolean;
}

export interface ClosedMonth {
  month: MonthKey;
  /** Category limits snapshotted at close, so history doesn't change when you edit next month's plan. */
  limits: Record<ID, Cents>;
  closedOn: ISODate;
  /** The After-Action Report has been viewed. */
  seen: boolean;
}

export type ThemeId = 'night' | 'woodland' | 'desert' | 'dress-blues' | 'arctic' | 'ember';

export interface Settings {
  /** Expected monthly take-home pay. */
  monthlyIncome: Cents;
  gameEnabled: boolean;
  theme: ThemeId;
  weekStartsOn: 0 | 1;
}

export interface GameUserState {
  equipped: { headgear: string; gear: string; title: string };
  /** Event ids already shown as pop-ups (trimmed to the most recent few hundred). */
  seenEventIds: string[];
}

export interface AppData {
  schemaVersion: number;
  /** First day the game engine scores. */
  campaignStart: ISODate;
  isSample: boolean;
  settings: Settings;
  categories: Category[];
  transactions: Transaction[];
  recurring: Recurring[];
  goals: Goal[];
  debts: Debt[];
  /** "No spending today" reports. */
  checkIns: ISODate[];
  closedMonths: Record<MonthKey, ClosedMonth>;
  game: GameUserState;
}

export const SCHEMA_VERSION = 1;
