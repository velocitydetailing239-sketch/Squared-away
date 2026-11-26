import type { ISODate, MonthKey } from './types';

// All date math runs on 'YYYY-MM-DD' strings through UTC so DST never shifts a day.

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (y: number, m: number, d: number): ISODate => `${y}-${pad(m)}-${pad(d)}`;

export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function toUTC(d: ISODate): Date {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd));
}

export const fromUTC = (dt: Date): ISODate => toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());

export function addDays(d: ISODate, n: number): ISODate {
  const dt = toUTC(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUTC(dt);
}

/** b - a in whole days. */
export const diffDays = (a: ISODate, b: ISODate): number =>
  Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);

export const monthOf = (d: ISODate): MonthKey => d.slice(0, 7);
export const dayOfMonth = (d: ISODate): number => Number(d.slice(8, 10));

export function daysInMonth(m: MonthKey): number {
  const [y, mm] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mm, 0)).getUTCDate();
}

export const firstOfMonth = (m: MonthKey): ISODate => `${m}-01`;
export const lastOfMonth = (m: MonthKey): ISODate => `${m}-${pad(daysInMonth(m))}`;
export const clampDay = (m: MonthKey, day: number): ISODate => `${m}-${pad(Math.max(1, Math.min(day, daysInMonth(m))))}`;

export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mm] = m.split('-').map(Number);
  const idx = y * 12 + (mm - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export const monthDiff = (a: MonthKey, b: MonthKey): number => {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
};

/** 0 = Sunday … 6 = Saturday */
export const dayOfWeek = (d: ISODate): number => toUTC(d).getUTCDay();

export function weekStartOf(d: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  const back = (dayOfWeek(d) - weekStartsOn + 7) % 7;
  return addDays(d, -back);
}

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Days remaining in the month, counting `d` itself. */
export const daysLeftInMonth = (d: ISODate): number => daysInMonth(monthOf(d)) - dayOfMonth(d) + 1;

export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const fmtShort = (d: ISODate) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${dayOfMonth(d)}`;
export const fmtDay = (d: ISODate) => `${DOW[dayOfWeek(d)]}, ${fmtShort(d)}`;
export const fmtMonth = (m: MonthKey) => `${MONTHS_LONG[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const fmtMonthShort = (m: MonthKey) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const dowName = (n: number) => DOW[n];

export function relativeDay(d: ISODate, today: ISODate): string {
  const diff = diffDays(d, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  return fmtDay(d);
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
