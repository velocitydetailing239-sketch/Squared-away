import type { Cents } from './types';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdWhole = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function money(c: Cents, opts: { whole?: boolean; signed?: boolean } = {}): string {
  const f = opts.whole ? usdWhole : usd;
  const s = f.format(Math.abs(c) / 100);
  if (c < 0) return `-${s}`;
  if (opts.signed && c > 0) return `+${s}`;
  return s;
}

/** Parse user input like "12.5", "$1,200", "7." into cents. Returns null if empty/invalid. */
export function parseMoney(input: string): Cents | null {
  const s = input.replace(/[$,\s]/g, '');
  if (!s || !/^\d*\.?\d{0,2}$/.test(s) || s === '.') return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** Cents -> editable string ("12.50" -> "12.5" style trimmed). */
export function centsToInput(c: Cents): string {
  if (!c) return '';
  const s = (c / 100).toFixed(2);
  return s.endsWith('.00') ? s.slice(0, -3) : s;
}

export const sumBy = <T>(arr: readonly T[], f: (x: T) => number): number => arr.reduce((a, x) => a + f(x), 0);
