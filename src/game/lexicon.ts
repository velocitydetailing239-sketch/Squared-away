/**
 * Theme wording (military campaign). Every game-facing word comes from here, so the
 * theme stays consistent — and swapping themes means editing this one file.
 * `plain` holds the wording used when the game layer is switched off.
 */
export const L = {
  appName: 'Squared Away',
  tagline: 'Budget like it’s a campaign.',
  nav: { home: 'HQ', log: 'Log', quests: 'Missions', character: 'Operator', settings: 'Settings' },

  xp: 'XP',
  level: 'Level',
  hp: 'HP',
  hpLong: 'Readiness',
  wounded: 'Wounded',
  ready: 'Combat ready',
  down: 'Combat ineffective',

  quests: 'Missions',
  daily: 'Daily Orders',
  weekly: 'Weekly Ops',
  questComplete: 'Mission complete',
  questFailed: 'Mission failed',

  boss: 'Target',
  bosses: 'High-Value Targets',
  attack: 'Engage',
  defeated: 'Target neutralized',
  bossHeal: 'Interest reinforcements',

  chest: 'Supply Crate',
  chests: 'Supply Crates',
  openChest: 'Crack it open',

  achievements: 'Commendations',
  cosmetics: 'Loadout',
  shield: 'Armor Plate',
  shieldDesc: 'One per month. Absorbs a missed report-in day so your streak survives.',
  dayStreak: 'Days reported in',
  weekStreak: 'Weeks holding the line',
  monthReport: 'After-Action Report',
  xpLog: 'Service Record',
  checkIn: 'No spending today',
  reportIn: 'Report in',
  recovery: 'Recovery plan',
  safeToSpend: 'Safe to spend today',

  plain: {
    nav: { home: 'Home', log: 'Log', quests: 'Goals', character: 'History', settings: 'Settings' },
    monthReport: 'Monthly summary',
    checkIn: 'No spending today',
  },
} as const;
