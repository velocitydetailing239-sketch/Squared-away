import { daysLeftInMonth, fmtMonth, monthOf } from '../domain/dates';
import { L } from '../game/lexicon';
import { HP } from '../game/rules';
import { cosmeticById } from '../game/cosmetics';
import { useApp } from './context';
import { Avatar, RankInsignia } from './art';
import { Bar, cx } from './kit';

/** Game status bar: rank, level, XP, HP, streak. Tapping opens the Operator screen. */
export function Hud() {
  const { game, data, setTab } = useApp();
  const eq = data.game.equipped;
  const titleId = eq.title === 'rank' ? null : cosmeticById(`title:${eq.title}`)?.name;
  const hpTone = game.hp < HP.woundedBelow ? 'danger' : game.hp < 60 ? 'warn' : 'hp';
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
      <button type="button" onClick={() => setTab('character')} className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
        <Avatar headgear={eq.headgear} gear={eq.gear} hp={game.hp} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <RankInsignia rank={game.rank} size={16} />
            <span className="truncate font-mono text-xs font-bold uppercase tracking-wider">
              {game.rank.abbr} · {L.level} {game.level}
            </span>
            {titleId && <span className="truncate text-[11px] text-gold">“{titleId}”</span>}
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <div>
              <Bar value={game.levelInfo.progress} tone="xp" className="h-1.5" />
              <div className="mt-0.5 font-mono text-[10px] text-muted tabular">
                {game.levelInfo.into}/{game.levelInfo.needed} {L.xp}
              </div>
            </div>
            <div>
              <Bar value={game.hp / HP.max} tone={hpTone} className="h-1.5" segmented />
              <div className={cx('mt-0.5 font-mono text-[10px] tabular', game.wounded ? 'text-danger' : 'text-muted')}>
                {game.hp}/{HP.max} {L.hp}
                {game.wounded && ` · ${L.wounded.toUpperCase()}`}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 font-mono text-xs">
          <span className={cx('tabular', game.dayStreak.todayReported ? 'text-warn' : 'text-muted')} title={L.dayStreak}>
            🔥 {game.dayStreak.current}
            {!game.dayStreak.todayReported && game.dayStreak.current > 0 && <span className="anim-blink ml-0.5 text-warn">!</span>}
          </span>
          <span className={cx(game.dayStreak.shieldReady ? 'text-ink' : 'text-muted/50')} title={L.shield}>
            🛡️ {game.dayStreak.shieldReady ? 1 : 0}
          </span>
        </div>
      </button>
    </header>
  );
}

export function PlainHeader() {
  const { today } = useApp();
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
      <div className="flex items-baseline justify-between px-4 py-3">
        <div className="text-lg font-semibold">{fmtMonth(monthOf(today))}</div>
        <div className="text-sm text-muted">{daysLeftInMonth(today)} days left</div>
      </div>
    </header>
  );
}
