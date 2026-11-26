import { SCHEMA_VERSION, type AppData } from '../domain/types';

export class DataError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

function arr(o: Obj, key: string): Obj[] {
  const v = o[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every(isObj)) throw new DataError(`"${key}" must be a list`);
  return v as Obj[];
}

function check(cond: boolean, msg: string) {
  if (!cond) throw new DataError(msg);
}

/**
 * Migrations keyed by the version they upgrade *from*. Add one per schema bump:
 *   1: (d) => ({ ...d, newField: default, schemaVersion: 2 })
 */
const MIGRATIONS: Record<number, (d: Obj) => Obj> = {};

export function migrate(raw: unknown): AppData {
  // Accept either the storage envelope { schemaVersion, data } or bare AppData.
  let d: unknown = isObj(raw) && isObj(raw.data) ? raw.data : raw;
  check(isObj(d), 'Not a Squared Away data file');
  let obj = d as Obj;
  let v = isInt(obj.schemaVersion) ? (obj.schemaVersion as number) : 1;
  check(v <= SCHEMA_VERSION, `This file is from a newer version of the app (schema ${v})`);
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    check(!!step, `No migration from schema ${v}`);
    obj = step(obj);
    v++;
  }
  d = obj;
  return validate(d);
}

/** Structural validation + defaults for optional sections. Throws DataError with a readable message. */
export function validate(input: unknown): AppData {
  check(isObj(input), 'Data must be an object');
  const o = input as Obj;
  const settings = isObj(o.settings) ? o.settings : {};
  const categories = arr(o, 'categories');
  const transactions = arr(o, 'transactions');
  const recurring = arr(o, 'recurring');
  const goals = arr(o, 'goals');
  const debts = arr(o, 'debts');

  categories.forEach((c, i) => {
    check(typeof c.id === 'string' && typeof c.name === 'string', `Category #${i + 1} is missing id/name`);
    check(isInt(c.limit), `Category "${c.name}" has an invalid limit`);
  });
  const catIds = new Set(categories.map((c) => c.id));
  transactions.forEach((t, i) => {
    const where = `Transaction #${i + 1}`;
    check(typeof t.id === 'string', `${where} is missing an id`);
    check(['expense', 'income', 'goal', 'debt'].includes(t.kind as string), `${where} has an unknown kind`);
    check(isInt(t.amount), `${where} amount must be whole cents`);
    check(isDate(t.date), `${where} has an invalid date`);
    if (t.kind === 'expense') check(catIds.has(t.categoryId as string), `${where} points at a missing category`);
    if (!isDate(t.loggedOn)) t.loggedOn = t.date;
    if (typeof t.createdAt !== 'string') t.createdAt = `${t.date}T12:00:00.000Z`;
    if (t.source !== 'recurring') t.source = 'manual';
  });
  recurring.forEach((r, i) => {
    check(typeof r.id === 'string' && isInt(r.amount) && isObj(r.schedule), `Recurring item #${i + 1} is invalid`);
    check(isDate(r.startDate), `Recurring item "${r.name}" has an invalid start date`);
    if (!Array.isArray(r.skipped)) r.skipped = [];
    if (typeof r.active !== 'boolean') r.active = true;
  });
  goals.forEach((g, i) => {
    check(typeof g.id === 'string' && isInt(g.target), `Goal #${i + 1} is invalid`);
    if (!isInt(g.startingAmount)) g.startingAmount = 0;
  });
  debts.forEach((d, i) => {
    check(typeof d.id === 'string' && isInt(d.balance) && isDate(d.balanceAsOf), `Debt #${i + 1} is invalid`);
    if (!isInt(d.originalBalance)) d.originalBalance = d.balance;
    if (typeof d.apr !== 'number') d.apr = 0;
    if (!isInt(d.minPayment)) d.minPayment = 0;
  });

  const game = isObj(o.game) ? o.game : {};
  const equipped = isObj(game.equipped) ? game.equipped : {};
  const today = new Date().toISOString().slice(0, 10);

  return {
    schemaVersion: SCHEMA_VERSION,
    campaignStart: isDate(o.campaignStart) ? (o.campaignStart as string) : today,
    isSample: o.isSample === true,
    settings: {
      monthlyIncome: isInt(settings.monthlyIncome) ? (settings.monthlyIncome as number) : 0,
      gameEnabled: settings.gameEnabled !== false,
      theme: (typeof settings.theme === 'string' ? settings.theme : 'night') as AppData['settings']['theme'],
      weekStartsOn: settings.weekStartsOn === 0 ? 0 : 1,
    },
    categories: categories as unknown as AppData['categories'],
    transactions: transactions as unknown as AppData['transactions'],
    recurring: recurring as unknown as AppData['recurring'],
    goals: goals as unknown as AppData['goals'],
    debts: debts as unknown as AppData['debts'],
    checkIns: Array.isArray(o.checkIns) ? (o.checkIns as unknown[]).filter(isDate) as string[] : [],
    closedMonths: isObj(o.closedMonths) ? (o.closedMonths as AppData['closedMonths']) : {},
    game: {
      equipped: {
        headgear: typeof equipped.headgear === 'string' ? equipped.headgear : 'cover',
        gear: typeof equipped.gear === 'string' ? equipped.gear : 'utilities',
        title: typeof equipped.title === 'string' ? equipped.title : 'rank',
      },
      seenEventIds: Array.isArray(game.seenEventIds) ? (game.seenEventIds as string[]) : [],
    },
  };
}
