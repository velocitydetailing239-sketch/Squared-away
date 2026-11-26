import { useState } from 'react';
import { L } from '../../game/lexicon';
import { HP } from '../../game/rules';
import { nextRank, xpForLevel } from '../../game/levels';
import { COSMETICS, isUnlocked, shortId, unlockLabel, isThemeId, type Slot } from '../../game/cosmetics';
import { fmtMonth, fmtShort, monthOf } from '../../domain/dates';
import { money } from '../../domain/money';
import { monthTotals, categoryStatuses } from '../../domain/budget';
import type { ThemeId } from '../../domain/types';
import { useApp } from '../context';
import { Avatar, RankInsignia } from '../art';
import { Bar, Card, Label, LinkButton, Pill, SectionTitle, Segmented, Stat, cx } from '../kit';
import { MonthReport } from './MonthReport';
import { RulesSheet } from './Settings';

export function Operator() {
  const { gameOn } = useApp();
  return gameOn ? <GameOperator /> : <PlainHistory />;
}

function GameOperator() {
  const { game, data, open, close } = useApp();
  const eq = data.game.equipped;
  const title = eq.title === 'rank' ? game.rank.name : COSMETICS.find((c) => c.id === `title:${eq.title}`)?.name ?? game.rank.name;
  const nr = nextRank(game.level);
  const unlockedAch = game.achievements.filter((a) => a.unlockedOn).length;
  return (
    <div className="px-4 pt-4">
      <Card className="hud-grid relative overflow-hidden text-center">
        <div className="relative">
          <div className="mx-auto w-fit">
            <Avatar headgear={eq.headgear} gear={eq.gear} hp={game.hp} size={132} />
          </div>
          <div className="mt-2 flex items-center justify-center gap-2">
            <RankInsignia rank={game.rank} size={22} />
            <span className="font-mono text-sm font-bold uppercase tracking-widest">{game.rank.name}</span>
          </div>
          <div className="text-sm text-gold">“{title}”</div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-left">
            <div>
              <div className="flex justify-between font-mono text-[11px] text-muted">
                <span>{L.level} {game.level}</span>
                <span className="tabular">{game.levelInfo.into}/{game.levelInfo.needed}</span>
              </div>
              <Bar value={game.levelInfo.progress} tone="xp" className="mt-1" />
            </div>
            <div>
              <div className="flex justify-between font-mono text-[11px] text-muted">
                <span>{L.hp} · {game.hp <= 0 ? L.down : game.wounded ? L.wounded : L.ready}</span>
                <span className="tabular">{game.hp}/{HP.max}</span>
              </div>
              <Bar value={game.hp / HP.max} tone={game.wounded ? 'danger' : 'hp'} className="mt-1" segmented />
            </div>
          </div>
          {nr && <div className="mt-2 text-xs text-muted">Next rank: {nr.name} at level {nr.level} ({(xpForLevel(nr.level) - game.xp).toLocaleString()} XP to go)</div>}
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Total XP" value={game.xp.toLocaleString()} tone="xp" />
        <Stat label="Best streak" value={`${game.dayStreak.best}d`} />
        <Stat label="Saved*" value={money(game.campaignSaved, { whole: true })} tone="gold" />
        <Stat label="Targets down" value={`${game.bosses.filter((b) => b.defeated).length}/${game.bosses.length}`} />
        <Stat label="Weeks held" value={`${game.weekStreak.best} best`} />
        <Stat label={L.achievements.slice(0, 7) + '.'} value={`${unlockedAch}/${game.achievements.length}`} />
      </div>
      <div className="mt-1 px-1 text-[11px] text-muted">*Net savings contributions since the campaign started.</div>

      <SectionTitle>{L.achievements}</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        {game.achievements.map(({ def, unlockedOn }) => (
          <div key={def.id} className={cx('rounded-xl border p-2.5 text-center', unlockedOn ? 'border-gold/40 bg-surface' : 'border-line bg-surface/40')}>
            <div className={cx('text-2xl', !unlockedOn && 'opacity-25 grayscale')}>{def.icon}</div>
            <div className={cx('mt-1 text-[11px] font-semibold leading-tight', !unlockedOn && 'text-muted')}>{def.name}</div>
            <div className="mt-0.5 text-[10px] leading-tight text-muted">{unlockedOn ? fmtShort(unlockedOn) : def.desc}</div>
          </div>
        ))}
      </div>

      <Loadout />

      <SectionTitle action={<LinkButton onClick={() => open(<RulesSheet onClose={close} />)}>How XP works</LinkButton>}>{L.xpLog}</SectionTitle>
      <Card className="py-1">
        <div className="divide-y divide-line/60">
          {game.events
            .filter((e) => e.type === 'xp' || e.type === 'hp' || e.type === 'achievement' || e.type === 'level' || e.type === 'streak')
            .slice(-40)
            .reverse()
            .map((e) => (
              <div key={e.id} className="flex items-center gap-3 py-2">
                <div className="w-12 shrink-0 font-mono text-[10px] text-muted">{fmtShort(e.date)}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{e.title}</div>
                  {e.detail && <div className="truncate text-[11px] text-muted">{e.detail}</div>}
                </div>
                <div className={cx('shrink-0 font-mono text-xs font-bold tabular', e.type === 'xp' ? 'text-xp' : e.type === 'hp' ? ((e.hp ?? 0) < 0 ? 'text-danger' : 'text-ok') : e.type === 'achievement' ? 'text-gold' : 'text-muted')}>
                  {e.type === 'xp' ? `+${e.xp}${e.halved ? '½' : ''}` : e.type === 'hp' ? `${(e.hp ?? 0) > 0 ? '+' : ''}${e.hp} HP` : e.type === 'achievement' ? '🎖️' : e.type === 'level' ? `LV ${e.level}` : '•'}
                </div>
              </div>
            ))}
        </div>
      </Card>

      <MonthList />
    </div>
  );
}

function Loadout() {
  const { game, data, dispatch } = useApp();
  const [slot, setSlot] = useState<Slot>('headgear');
  const items = COSMETICS.filter((c) => c.slot === slot);
  const equipped = slot === 'theme' ? `theme:${data.settings.theme}` : `${slot}:${data.game.equipped[slot]}`;
  return (
    <>
      <SectionTitle>{L.cosmetics}</SectionTitle>
      <Segmented<Slot>
        options={[{ value: 'headgear', label: 'Headgear' }, { value: 'gear', label: 'Gear' }, { value: 'title', label: 'Title' }, { value: 'theme', label: 'Theme' }]}
        value={slot}
        onChange={setSlot}
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        {items.map((c) => {
          const unlocked = isUnlocked(c, game.level, game.achievedIds, game.cratesOpened);
          const on = equipped === c.id;
          return (
            <button
              key={c.id}
              type="button"
              disabled={!unlocked}
              onClick={() => {
                if (c.slot === 'theme') {
                  const t = shortId(c.id);
                  if (isThemeId(t)) dispatch({ type: 'settings', patch: { theme: t as ThemeId } });
                } else dispatch({ type: 'equip', slot: c.slot, value: shortId(c.id) });
              }}
              className={cx('flex items-center gap-2 rounded-xl border p-2 text-left transition active:scale-95', on ? 'border-accent bg-accent/10' : 'border-line bg-surface', !unlocked && 'opacity-50')}
            >
              {c.slot === 'headgear' && <Avatar headgear={shortId(c.id)} gear={data.game.equipped.gear} hp={100} size={40} />}
              {c.slot === 'gear' && <Avatar headgear={data.game.equipped.headgear} gear={shortId(c.id)} hp={100} size={40} />}
              {c.slot === 'theme' && <ThemeSwatch id={shortId(c.id)} />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{c.slot === 'title' && c.id === 'title:rank' ? `Rank (${game.rank.name})` : c.name}</span>
                <span className="block truncate text-[10px] text-muted">{on ? 'Equipped' : unlocked ? 'Tap to equip' : `🔒 ${unlockLabel(c.unlock)}`}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

const SWATCH: Record<string, [string, string]> = {
  night: ['#131a15', '#a3d94b'], woodland: ['#171d13', '#cdb95c'], desert: ['#201a12', '#e8a95c'],
  'dress-blues': ['#111827', '#e5484d'], arctic: ['#131c21', '#7dd3fc'], ember: ['#1c1210', '#ff7a45'],
};
function ThemeSwatch({ id }: { id: string }) {
  const [bg, ac] = SWATCH[id] ?? SWATCH.night;
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line" style={{ background: bg }}>
      <span className="h-4 w-4 rounded-full" style={{ background: ac }} />
    </span>
  );
}

function MonthList() {
  const { data, open, close, today, gameOn } = useApp();
  const months = Object.keys(data.closedMonths).sort().reverse();
  const cur = monthOf(today);
  return (
    <>
      <SectionTitle>{gameOn ? L.monthReport + 's' : 'Monthly summaries'}</SectionTitle>
      <div className="space-y-2">
        {[cur, ...months].map((m) => {
          const t = monthTotals(data, m);
          const over = categoryStatuses(data, m).filter((s) => s.over).length;
          return (
            <Card key={m} onClick={() => open(<MonthReport month={m} onClose={close} />)} className="py-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">{fmtMonth(m)}</div>
                  <div className="font-mono text-[11px] text-muted tabular">
                    spent {money(t.spent, { whole: true })} · saved {money(t.saved, { whole: true })} · debt {money(t.debtPaid, { whole: true })}
                  </div>
                </div>
                {m === cur ? <Pill tone="accent">In progress</Pill> : over === 0 ? <Pill tone="ok">All under</Pill> : <Pill tone="danger">{over} over</Pill>}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function PlainHistory() {
  const { data, today } = useApp();
  const t = monthTotals(data, monthOf(today));
  return (
    <div className="px-4 pt-4">
      <Label>This month so far</Label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Stat label="Income" value={money(t.income, { whole: true })} tone="ok" />
        <Stat label="Spent" value={money(t.spent, { whole: true })} />
        <Stat label="Saved" value={money(t.saved, { whole: true })} tone="gold" />
        <Stat label="Debt paid" value={money(t.debtPaid, { whole: true })} />
      </div>
      <MonthList />
    </div>
  );
}
