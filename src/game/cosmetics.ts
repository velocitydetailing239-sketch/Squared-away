import type { ThemeId } from '../domain/types';
import { ACHIEVEMENTS } from './achievements';

export type Slot = 'headgear' | 'gear' | 'title' | 'theme';

export type Unlock =
  | { type: 'default' }
  | { type: 'level'; level: number }
  | { type: 'achievement'; id: string }
  | { type: 'crate'; index: number };

export interface Cosmetic {
  id: string;
  slot: Slot;
  name: string;
  unlock: Unlock;
}

/** Fixed, visible reward track for supply crates. No randomness — you always know what's inside. */
export const CRATE_TRACK = ['theme:desert', 'headgear:beret', 'gear:ghillie', 'theme:arctic', 'headgear:gold-helmet', 'theme:ember'] as const;

export const COSMETICS: Cosmetic[] = [
  // Headgear
  { id: 'headgear:cover', slot: 'headgear', name: 'Patrol Cover', unlock: { type: 'default' } },
  { id: 'headgear:none', slot: 'headgear', name: 'High & Tight', unlock: { type: 'default' } },
  { id: 'headgear:boonie', slot: 'headgear', name: 'Boonie Hat', unlock: { type: 'level', level: 3 } },
  { id: 'headgear:helmet', slot: 'headgear', name: 'Combat Helmet', unlock: { type: 'level', level: 5 } },
  { id: 'headgear:headset', slot: 'headgear', name: 'Comms Headset', unlock: { type: 'achievement', id: 'weeks-4' } },
  { id: 'headgear:nvg', slot: 'headgear', name: 'Helmet + NVGs', unlock: { type: 'level', level: 10 } },
  { id: 'headgear:campaign', slot: 'headgear', name: 'Campaign Cover', unlock: { type: 'level', level: 13 } },
  { id: 'headgear:beret', slot: 'headgear', name: 'Beret', unlock: { type: 'crate', index: 1 } },
  { id: 'headgear:gold-helmet', slot: 'headgear', name: 'Gilded Helmet', unlock: { type: 'crate', index: 4 } },
  // Gear
  { id: 'gear:utilities', slot: 'gear', name: 'Utilities', unlock: { type: 'default' } },
  { id: 'gear:pt', slot: 'gear', name: 'PT Gear', unlock: { type: 'level', level: 2 } },
  { id: 'gear:plate', slot: 'gear', name: 'Plate Carrier', unlock: { type: 'level', level: 4 } },
  { id: 'gear:pack', slot: 'gear', name: 'Ruck & Plate', unlock: { type: 'level', level: 7 } },
  { id: 'gear:blues', slot: 'gear', name: 'Dress Uniform', unlock: { type: 'achievement', id: 'month-under' } },
  { id: 'gear:ghillie', slot: 'gear', name: 'Ghillie Suit', unlock: { type: 'crate', index: 2 } },
  { id: 'gear:medals', slot: 'gear', name: 'Dress + Medals', unlock: { type: 'achievement', id: 'boss-1' } },
  // Themes
  { id: 'theme:night', slot: 'theme', name: 'Night Ops', unlock: { type: 'default' } },
  { id: 'theme:woodland', slot: 'theme', name: 'Woodland', unlock: { type: 'level', level: 3 } },
  { id: 'theme:dress-blues', slot: 'theme', name: 'Dress Blues', unlock: { type: 'achievement', id: 'month-under' } },
  { id: 'theme:desert', slot: 'theme', name: 'Desert', unlock: { type: 'crate', index: 0 } },
  { id: 'theme:arctic', slot: 'theme', name: 'Arctic', unlock: { type: 'crate', index: 3 } },
  { id: 'theme:ember', slot: 'theme', name: 'Ember', unlock: { type: 'crate', index: 5 } },
  // Titles: your rank by default, plus one per titled commendation.
  { id: 'title:rank', slot: 'title', name: 'Your rank', unlock: { type: 'default' } },
  ...ACHIEVEMENTS.filter((a) => a.title).map(
    (a): Cosmetic => ({ id: `title:${a.id}`, slot: 'title', name: a.title!, unlock: { type: 'achievement', id: a.id } }),
  ),
];

export const cosmeticById = (id: string) => COSMETICS.find((c) => c.id === id);

/** Short id ('cover') ↔ full id ('headgear:cover'). Equipped state stores the short form. */
export const fullId = (slot: Slot, short: string) => `${slot}:${short}`;
export const shortId = (id: string) => id.slice(id.indexOf(':') + 1);

export function unlockLabel(u: Unlock): string {
  switch (u.type) {
    case 'default': return 'Standard issue';
    case 'level': return `Reach level ${u.level}`;
    case 'achievement': return `Earn “${ACHIEVEMENTS.find((a) => a.id === u.id)?.name ?? u.id}”`;
    case 'crate': return `Supply crate #${u.index + 1}`;
  }
}

export function isUnlocked(c: Cosmetic, level: number, achievements: ReadonlySet<string>, cratesOpened: number): boolean {
  switch (c.unlock.type) {
    case 'default': return true;
    case 'level': return level >= c.unlock.level;
    case 'achievement': return achievements.has(c.unlock.id);
    case 'crate': return cratesOpened > c.unlock.index;
  }
}

export const isThemeId = (s: string): s is ThemeId =>
  ['night', 'woodland', 'desert', 'dress-blues', 'arctic', 'ember'].includes(s);
