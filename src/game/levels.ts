/** XP needed to go from `level` to `level + 1`. */
export const xpToNext = (level: number): number => 150 + 100 * (level - 1);

/** Total XP required to reach `level`. */
export function xpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNext(l);
  return total;
}

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP the current level requires. */
  needed: number;
  progress: number;
}

export function levelInfo(totalXp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level++;
  }
  const needed = xpToNext(level);
  return { level, into: remaining, needed, progress: remaining / needed };
}

export const levelFromXp = (xp: number): number => levelInfo(xp).level;

export interface Rank {
  level: number;
  name: string;
  abbr: string;
  chevrons: number;
  rockers: number;
  device: 'none' | 'rifles' | 'star';
}

export const RANKS: Rank[] = [
  { level: 1, name: 'Recruit', abbr: 'RCT', chevrons: 0, rockers: 0, device: 'none' },
  { level: 2, name: 'Private', abbr: 'PVT', chevrons: 0, rockers: 0, device: 'none' },
  { level: 3, name: 'Private First Class', abbr: 'PFC', chevrons: 1, rockers: 0, device: 'none' },
  { level: 5, name: 'Lance Corporal', abbr: 'LCPL', chevrons: 1, rockers: 0, device: 'rifles' },
  { level: 7, name: 'Corporal', abbr: 'CPL', chevrons: 2, rockers: 0, device: 'rifles' },
  { level: 10, name: 'Sergeant', abbr: 'SGT', chevrons: 3, rockers: 0, device: 'rifles' },
  { level: 13, name: 'Staff Sergeant', abbr: 'SSGT', chevrons: 3, rockers: 1, device: 'rifles' },
  { level: 16, name: 'Gunnery Sergeant', abbr: 'GYSGT', chevrons: 3, rockers: 2, device: 'rifles' },
  { level: 20, name: 'Master Sergeant', abbr: 'MSGT', chevrons: 3, rockers: 3, device: 'rifles' },
  { level: 25, name: 'Master Gunnery Sergeant', abbr: 'MGYSGT', chevrons: 3, rockers: 4, device: 'none' },
  { level: 30, name: 'Sergeant Major', abbr: 'SGTMAJ', chevrons: 3, rockers: 4, device: 'star' },
];

export function rankFor(level: number): Rank {
  let r = RANKS[0];
  for (const x of RANKS) if (level >= x.level) r = x;
  return r;
}

export function nextRank(level: number): Rank | undefined {
  return RANKS.find((r) => r.level > level);
}
