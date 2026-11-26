import { describe, expect, it } from 'vitest';
import { newDayStreak, stepDayStreak, stepWeekStreak, type DayStreak } from './streaks';

function run(days: [string, boolean][], today = '2099-01-01') {
  let s: DayStreak = newDayStreak();
  const outcomes: string[] = [];
  for (const [date, reported] of days) {
    const r = stepDayStreak(s, { date, reported, isToday: date === today });
    s = r.state;
    outcomes.push(r.outcome);
  }
  return { s, outcomes };
}

describe('report-in streak', () => {
  it('extends on reported days and tracks best', () => {
    const { s } = run([['2026-03-01', true], ['2026-03-02', true], ['2026-03-03', true]]);
    expect(s.current).toBe(3);
    expect(s.best).toBe(3);
  });

  it('does not break while today is still in progress', () => {
    const { s, outcomes } = run([['2026-03-01', true], ['2026-03-02', false]], '2026-03-02');
    expect(outcomes[1]).toBe('pending');
    expect(s.current).toBe(1);
  });

  it('uses one armor plate per month, then breaks', () => {
    const { s, outcomes } = run([
      ['2026-03-01', true],
      ['2026-03-02', false], // plate absorbs
      ['2026-03-03', true],
      ['2026-03-04', false], // no plate left
    ]);
    expect(outcomes).toEqual(['extended', 'shielded', 'extended', 'broken']);
    expect(s.current).toBe(0);
    expect(s.best).toBe(2);
    expect(s.shieldsUsed['2026-03']).toBe('2026-03-02');
  });

  it('issues a fresh plate each month', () => {
    const { outcomes } = run([
      ['2026-03-30', true],
      ['2026-03-31', false],
      ['2026-04-01', true],
      ['2026-04-02', false],
    ]);
    expect(outcomes).toEqual(['extended', 'shielded', 'extended', 'shielded']);
  });

  it('does not spend a plate when there is no streak to protect', () => {
    const { s, outcomes } = run([['2026-03-01', false], ['2026-03-02', true]]);
    expect(outcomes[0]).toBe('idle');
    expect(Object.keys(s.shieldsUsed)).toHaveLength(0);
  });
});

describe('week streak', () => {
  it('counts consecutive held weeks and resets on a miss', () => {
    let w = { current: 0, best: 0 };
    w = stepWeekStreak(w, true);
    w = stepWeekStreak(w, true);
    w = stepWeekStreak(w, false);
    w = stepWeekStreak(w, true);
    expect(w).toEqual({ current: 1, best: 2 });
  });
});
