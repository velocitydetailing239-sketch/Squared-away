import { describe, expect, it } from 'vitest';
import { levelInfo, rankFor, xpForLevel, xpToNext, nextRank } from './levels';

describe('levels', () => {
  it('uses a gently rising curve', () => {
    expect(xpToNext(1)).toBe(150);
    expect(xpToNext(2)).toBe(250);
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(3)).toBe(400);
    expect(xpForLevel(10)).toBe(4_950);
  });

  it('computes level and progress at boundaries', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, needed: 150, progress: 0 });
    expect(levelInfo(149).level).toBe(1);
    expect(levelInfo(150).level).toBe(2);
    expect(levelInfo(150).into).toBe(0);
    expect(levelInfo(399).level).toBe(2);
    expect(levelInfo(400).level).toBe(3);
  });

  it('treats negative XP as zero', () => {
    expect(levelInfo(-50).level).toBe(1);
  });

  it('maps levels to ranks', () => {
    expect(rankFor(1).name).toBe('Recruit');
    expect(rankFor(4).abbr).toBe('PFC');
    expect(rankFor(10).name).toBe('Sergeant');
    expect(rankFor(99).name).toBe('Sergeant Major');
    expect(nextRank(10)?.name).toBe('Staff Sergeant');
  });
});
