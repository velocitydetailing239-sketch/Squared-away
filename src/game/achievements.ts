export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  /** Title cosmetic unlocked with this commendation. */
  title?: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-report', name: 'First Report', desc: 'Log your first entry.', icon: '📻' },
  { id: 'dark-day', name: 'Radio Silence', desc: 'Report a day with zero day-to-day spending.', icon: '🌑' },
  { id: 'week-under', name: 'Held the Line', desc: 'Finish a full week under budget.', icon: '🛡️' },
  { id: 'month-under', name: 'Squared Away', desc: 'Finish a month with every category under its limit.', icon: '🎖️', title: 'Squared Away' },
  { id: 'streak-7', name: 'Week on Post', desc: 'Report in 7 days in a row.', icon: '🔥' },
  { id: 'streak-30', name: 'Iron Discipline', desc: 'Report in 30 days in a row.', icon: '⚙️', title: 'Iron Disciplined' },
  { id: 'streak-100', name: 'Centurion', desc: 'Report in 100 days in a row.', icon: '🏛️', title: 'Centurion' },
  { id: 'weeks-4', name: 'Steady Hold', desc: 'Hold the line 4 weeks in a row.', icon: '🧱', title: 'Steady Hand' },
  { id: 'saved-1k', name: 'Quartermaster', desc: 'Save $1,000 during the campaign.', icon: '💰', title: 'Quartermaster' },
  { id: 'saved-5k', name: 'War Chest', desc: 'Save $5,000 during the campaign.', icon: '🏦', title: 'Keeper of the War Chest' },
  { id: 'goal-funded', name: 'Mission Funded', desc: 'Fully fund a savings crate.', icon: '📦' },
  { id: 'crate-opened', name: 'Resupplied', desc: 'Open your first supply crate.', icon: '🎁' },
  { id: 'extra-payment', name: 'Extra Rounds', desc: 'Pay above a debt’s monthly minimum.', icon: '🎯' },
  { id: 'boss-1', name: 'Target Neutralized', desc: 'Pay off your first debt.', icon: '💥', title: 'Target Hunter' },
  { id: 'boss-all', name: 'Debt Free', desc: 'Pay off every debt you’re tracking.', icon: '🕊️', title: 'Debt Free' },
  { id: 'level-5', name: 'Promoted', desc: 'Reach level 5.', icon: '⭐' },
  { id: 'level-10', name: 'NCO', desc: 'Reach level 10 (Sergeant).', icon: '🌟', title: 'Squad Leader' },
  { id: 'comeback', name: 'Back in the Fight', desc: 'Recover from below 30 HP to full readiness.', icon: '❤️‍🩹', title: 'Unbreakable' },
];

export const achievementById = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);
