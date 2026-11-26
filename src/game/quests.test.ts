import { describe, expect, it } from 'vitest';
import { dailyQuests, evaluateQuest, weeklyQuests, type Quest, type QuestEvalContext, type QuestGenContext } from './quests';
import { cat } from '../test/helpers';

const gen: QuestGenContext = {
  categories: [cat('dine', 20_000, { name: 'Dining Out', essential: false }), cat('groc', 45_000)],
  goals: [{ id: 'g', name: 'Fund', funded: false }],
  debts: [{ id: 'd', name: 'Card', open: true }],
  monthlyIncome: 380_000,
  weekFlexBudget: 15_000,
};

function ctx(over: Partial<QuestEvalContext> = {}): QuestEvalContext {
  return {
    reported: () => true,
    catSpent: () => 0,
    flexSpent: () => 0,
    allowance: () => 2_000,
    goalNet: () => 0,
    debtPaid: () => 0,
    debtMin: () => 5_000,
    ...over,
  };
}

describe('mission generation', () => {
  it('is deterministic per day and per week', () => {
    expect(dailyQuests('2026-03-04', gen)).toEqual(dailyQuests('2026-03-04', gen));
    expect(weeklyQuests('2026-03-02', gen)).toEqual(weeklyQuests('2026-03-02', gen));
  });

  it('always includes "Hold the line" daily and up to three weekly ops', () => {
    expect(dailyQuests('2026-03-04', gen)[0].type).toBe('hold-line');
    const w = weeklyQuests('2026-03-02', gen);
    expect(w.length).toBeGreaterThanOrEqual(2);
    expect(w.length).toBeLessThanOrEqual(3);
    expect(w.every((q) => q.end === '2026-03-08')).toBe(true);
  });
});

describe('mission evaluation', () => {
  const hold: Quest = { id: 'h', scope: 'daily', type: 'hold-line', title: '', brief: '', xp: 20, progressXp: false, start: '2026-03-04', end: '2026-03-04' };

  it('Hold the line: active today, complete once the day ends within allowance', () => {
    expect(evaluateQuest(hold, ctx({ flexSpent: () => 1_000 }), '2026-03-03').state).toBe('active');
    expect(evaluateQuest(hold, ctx({ flexSpent: () => 1_000 }), '2026-03-04').state).toBe('complete');
  });

  it('Hold the line: fails immediately when over, or if you never reported in', () => {
    expect(evaluateQuest(hold, ctx({ flexSpent: () => 2_500 }), '2026-03-03').state).toBe('failed');
    expect(evaluateQuest(hold, ctx({ reported: () => false }), '2026-03-04').state).toBe('failed');
  });

  it('No eating out for 3 days: needs 3 consecutive reported, clean days', () => {
    const q: Quest = { id: 's', scope: 'weekly', type: 'avoid-cat-streak', title: '', brief: '', xp: 40, progressXp: false, start: '2026-03-02', end: '2026-03-08', categoryId: 'dine', days: 3 };
    const ateOutWed = ctx({ catSpent: (_id, d) => (d === '2026-03-04' ? 1_200 : 0) });
    const r = evaluateQuest(q, ateOutWed, '2026-03-07');
    expect(r.state).toBe('complete');
    expect(r.completedOn).toBe('2026-03-07'); // Thu, Fri, Sat
    const tooLate = ctx({ catSpent: (_id, d) => (d === '2026-03-07' ? 1_200 : 0) });
    expect(evaluateQuest(q, tooLate, '2026-03-04').state).toBe('complete'); // Mon–Wed already clean
  });

  it('Resupply run counts net contributions (withdrawals cancel deposits)', () => {
    const q: Quest = { id: 'f', scope: 'weekly', type: 'fund-goal', title: '', brief: '', xp: 50, progressXp: true, start: '2026-03-02', end: '2026-03-08', amount: 5_000 };
    expect(evaluateQuest(q, ctx({ goalNet: () => 3_000 }), '2026-03-08').state).toBe('failed');
    expect(evaluateQuest(q, ctx({ goalNet: () => 5_000 }), '2026-03-03').state).toBe('complete');
  });

  it('Lean week needs at least 4 reported days to count', () => {
    const q: Quest = { id: 'l', scope: 'weekly', type: 'lean-week', title: '', brief: '', xp: 75, progressXp: false, start: '2026-03-02', end: '2026-03-08', amount: 10_000 };
    const fewReports = ctx({ reported: (d) => d < '2026-03-05' });
    expect(evaluateQuest(q, fewReports, '2026-03-08').detail).toMatch(/Only 3 of 7/);
  });
});
