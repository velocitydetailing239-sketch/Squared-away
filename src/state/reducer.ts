import type { AppData, Category, ClosedMonth, Debt, Goal, ID, ISODate, Recurring, Settings, Transaction } from '../domain/types';
import { addMonths, monthOf } from '../domain/dates';
import { limitsForMonth } from '../domain/budget';
import { autoPostRecurring } from '../domain/recurring';
import { uid } from '../domain/ids';

export type Action =
  | { type: 'tx/add'; tx: Transaction }
  | { type: 'tx/update'; tx: Transaction }
  | { type: 'tx/delete'; id: ID }
  | { type: 'cat/upsert'; cat: Category }
  | { type: 'cat/remove'; id: ID }
  | { type: 'cat/move'; id: ID; dir: -1 | 1 }
  | { type: 'rec/upsert'; rec: Recurring }
  | { type: 'rec/delete'; id: ID }
  | { type: 'rec/skip'; id: ID; date: ISODate }
  | { type: 'goal/upsert'; goal: Goal }
  | { type: 'goal/delete'; id: ID }
  | { type: 'goal/open'; id: ID; date: ISODate; rewardId: string | null }
  | { type: 'debt/upsert'; debt: Debt }
  | { type: 'debt/delete'; id: ID }
  | { type: 'checkin'; date: ISODate }
  | { type: 'checkin/undo'; date: ISODate }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'equip'; slot: 'headgear' | 'gear' | 'title'; value: string }
  | { type: 'game/seen'; ids: string[] }
  | { type: 'month/seen'; month: string }
  | { type: 'reconcile'; today: ISODate; now: string }
  | { type: 'replace'; data: AppData };

const upsert = <T extends { id: ID }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

const SEEN_CAP = 600;

/**
 * Close every month before today's that isn't closed yet: snapshot its limits and
 * queue its After-Action Report. Pure.
 */
export function closeMonths(data: AppData, today: ISODate): AppData {
  const current = monthOf(today);
  const keys = Object.keys(data.closedMonths).sort();
  let m = keys.length ? addMonths(keys[keys.length - 1], 1) : monthOf(data.campaignStart);
  if (m >= current) return data;
  const closed: Record<string, ClosedMonth> = { ...data.closedMonths };
  for (; m < current; m = addMonths(m, 1)) {
    const hasActivity = data.transactions.some((t) => t.date.startsWith(m));
    closed[m] = { month: m, limits: { ...limitsForMonth(data, m) }, closedOn: today, seen: !hasActivity };
  }
  // Only the most recent unseen report pops up; older ones are in History.
  const unseen = Object.keys(closed).filter((k) => !closed[k].seen).sort();
  for (const k of unseen.slice(0, -1)) closed[k] = { ...closed[k], seen: true };
  return { ...data, closedMonths: closed };
}

/** Day-change housekeeping: post due recurring items, close finished months. */
export function reconcile(data: AppData, today: ISODate, now: string): AppData {
  const posted = autoPostRecurring(data, today, () => uid('t_'), now).data;
  return closeMonths(posted, today);
}

export function reducer(state: AppData, action: Action): AppData {
  switch (action.type) {
    case 'tx/add':
      return { ...state, transactions: [...state.transactions, action.tx] };
    case 'tx/update':
      return { ...state, transactions: upsert(state.transactions, action.tx) };
    case 'tx/delete':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) };

    case 'cat/upsert':
      return { ...state, categories: upsert(state.categories, action.cat) };
    case 'cat/remove': {
      // Categories with history are archived (history stays intact); unused ones are deleted.
      const used = state.transactions.some((t) => t.categoryId === action.id);
      return {
        ...state,
        categories: used
          ? state.categories.map((c) => (c.id === action.id ? { ...c, archived: true } : c))
          : state.categories.filter((c) => c.id !== action.id),
        recurring: state.recurring.map((r) => (r.categoryId === action.id ? { ...r, active: false } : r)),
      };
    }
    case 'cat/move': {
      const sorted = [...state.categories].sort((a, b) => a.order - b.order);
      const i = sorted.findIndex((c) => c.id === action.id);
      const j = i + action.dir;
      if (i < 0 || j < 0 || j >= sorted.length) return state;
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
      return { ...state, categories: sorted.map((c, idx) => ({ ...c, order: idx })) };
    }

    case 'rec/upsert':
      return { ...state, recurring: upsert(state.recurring, action.rec) };
    case 'rec/delete':
      return { ...state, recurring: state.recurring.filter((r) => r.id !== action.id) };
    case 'rec/skip':
      return {
        ...state,
        recurring: state.recurring.map((r) => (r.id === action.id ? { ...r, skipped: [...r.skipped, action.date] } : r)),
      };

    case 'goal/upsert':
      return { ...state, goals: upsert(state.goals, action.goal) };
    case 'goal/delete':
      return {
        ...state,
        goals: state.goals.filter((g) => g.id !== action.id),
        transactions: state.transactions.filter((t) => t.goalId !== action.id),
        recurring: state.recurring.filter((r) => r.goalId !== action.id),
      };
    case 'goal/open':
      return {
        ...state,
        goals: state.goals.map((g) =>
          g.id === action.id && !g.openedOn ? { ...g, openedOn: action.date, rewardId: action.rewardId ?? undefined } : g,
        ),
      };

    case 'debt/upsert':
      return { ...state, debts: upsert(state.debts, action.debt) };
    case 'debt/delete':
      return {
        ...state,
        debts: state.debts.filter((d) => d.id !== action.id),
        transactions: state.transactions.filter((t) => t.debtId !== action.id),
        recurring: state.recurring.filter((r) => r.debtId !== action.id),
      };

    case 'checkin':
      return state.checkIns.includes(action.date) ? state : { ...state, checkIns: [...state.checkIns, action.date] };
    case 'checkin/undo':
      return { ...state, checkIns: state.checkIns.filter((d) => d !== action.date) };

    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'equip':
      return { ...state, game: { ...state.game, equipped: { ...state.game.equipped, [action.slot]: action.value } } };
    case 'game/seen': {
      const set = new Set(state.game.seenEventIds);
      const fresh = action.ids.filter((id) => !set.has(id));
      if (!fresh.length) return state;
      const seenEventIds = [...state.game.seenEventIds, ...fresh].slice(-SEEN_CAP);
      return { ...state, game: { ...state.game, seenEventIds } };
    }
    case 'month/seen': {
      const cm = state.closedMonths[action.month];
      if (!cm || cm.seen) return state;
      return { ...state, closedMonths: { ...state.closedMonths, [action.month]: { ...cm, seen: true } } };
    }
    case 'reconcile':
      return reconcile(state, action.today, action.now);
    case 'replace':
      return action.data;
  }
}
