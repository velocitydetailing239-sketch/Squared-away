# Squared Away: Budget Campaign

A mobile-first budgeting PWA with a military-campaign game layer. The budget is the real product. The game sits on top of it to get you to open the app every day and hold the line.

## Run it

Requires Node 18+.

```bash
npm install
npm run dev        # http://localhost:5173 (add --host to open it from your phone on the same Wi-Fi)
npm test           # unit tests (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build (service worker active)
```

**Install on your phone:** deploy `dist/` to any static host with HTTPS (Netlify, Vercel, Cloudflare Pages, GitHub Pages), open it on your phone, then:
- iPhone (Safari): Share → *Add to Home Screen*
- Android (Chrome): menu → *Install app*

The service worker only registers in production builds (`npm run build` / `npm run preview`), not in `npm run dev`.

First launch loads ~3 months of realistic sample data. When you're ready: Settings → *Start fresh with my numbers*.

## How it's put together

```
src/
  domain/      Pure budgeting logic: types, money (integer cents), dates, budget math,
               recurring schedules, debt interest/payoff, goals
  storage/     StorageAdapter interface + localStorage implementation, schema validation,
               migrations, JSON export/import
  state/       Reducer (all mutations), React store (load/save/day-change), sample data
  game/        Pure game engine: derive.ts replays your record into XP/HP/streaks/missions/
               bosses/crates/commendations. rules.ts holds every tunable number.
               lexicon.ts holds every themed word.
  ui/          Screens, sheets, kit components, SVG art (avatar, insignia, crates)
public/        manifest, service worker, icons
```

**Swapping in a real backend:** implement `StorageAdapter` (`load`, `save`, `clear`) in `src/storage/storage.ts` and export it as `storage`. Nothing else touches persistence.

**Changing the theme:** all game wording is in `src/game/lexicon.ts`. Colors are CSS variables in `src/index.css`.

## Game design (the short version)

- **The game is derived, never stored.** `deriveGame(data, today)` replays the campaign day by day from your actual transactions. Edit or delete an entry and XP, HP and streaks recalculate. Fake entries can be deleted, and so can whatever they earned.
- **Activity isn't progress.** Reporting in is worth 5 XP per day, no matter how many entries. A week under pace is worth 50, every category under at month end 200+, debt payments above the minimum up to hundreds, paying off a debt 500.
- **Silence isn't discipline.** A week only counts as "held" if you reported in at least 4 of 7 days. Month-end rewards need half the month reported. Daily missions need a report-in to complete.
- **Streaks can't be backfilled.** They count the day you *logged* an entry, not the date on it.
- **Honest penalties, clear recovery.** A category going over costs HP. While it stays over, recovery is slower. Below 30 HP you're wounded and habit XP is halved, but savings and debt XP never are. The Recovery Plan card on HQ always shows the exact way back.
- **No gambling.** Supply crates show exactly what's inside before you open them. All unlocks are cosmetic. Nothing rewards spending.

## Known limitations

- **Data lives on one device.** localStorage only: no sync, no account. Clearing site data erases it, and iOS can evict storage from sites you haven't added to the Home Screen. Export a JSON backup now and then (Settings → Data).
- **Debt interest is an estimate:** balance × APR ÷ 12, charged on the 1st. Real cards compound daily and bill on statement dates. Re-sync the balance from a statement when it drifts (edit the debt: new balance + "as of" date).
- **Single currency (USD), single user,** no bank import. Every entry is manual (recurring items post themselves).
- **Category limits are the same every month** until you change them. There's no per-month override and no rollover of unspent money between months. Closed months keep the limits they closed with.
- **Recurring bills post on the calendar date,** with no business-day shifting. "Manual" bills look back 45 days for unlogged due items.
- **The game is computed on the fly from campaign start.** That's instant for years of data, but it means changing a past entry can change past XP. That's intentional.
- **Mission XP lands when the day or week is over.** A daily mission completes at midnight (you'll see it next time you open the app), except savings/debt missions, which complete immediately.
- **No push notifications or reminders yet.** The PWA can't nudge you to report in.
- **Offline:** works after the first online load. Updates arrive on the next online launch (network-first for the page, cached hashed assets).
