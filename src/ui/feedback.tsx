import { useEffect, useState } from 'react';
import type { GameEvent } from '../game/derive';
import type { BossState } from '../game/derive';
import { rankFor } from '../game/levels';
import { XP } from '../game/rules';
import { money } from '../domain/money';
import { diffDays, fmtShort } from '../domain/dates';
import type { ToastInput } from './context';
import { RankInsignia, TargetArt } from './art';
import { Button, cx, toneText } from './kit';
import { L } from '../game/lexicon';

export interface ToastItem extends ToastInput {
  id: number;
}

/** Non-blocking pop-ups stacked at the top. Tap to dismiss. */
export function Toaster({ items, dismiss }: { items: ToastItem[]; dismiss: (id: number) => void }) {
  return (
    <div className="safe-top pointer-events-none fixed inset-x-0 top-0 z-[45] mx-auto flex max-w-md flex-col gap-2 px-3 pt-2">
      {items.slice(-4).map((t) => (
        <ToastView key={t.id} t={t} dismiss={dismiss} />
      ))}
    </div>
  );
}

function ToastView({ t, dismiss }: { t: ToastItem; dismiss: (id: number) => void }) {
  useEffect(() => {
    const id = window.setTimeout(() => dismiss(t.id), 3400);
    return () => window.clearTimeout(id);
  }, [t.id, dismiss]);
  return (
    <button
      type="button"
      onClick={() => dismiss(t.id)}
      className="anim-toast pointer-events-auto flex items-center gap-3 rounded-2xl border border-line bg-surface/95 px-3 py-2.5 text-left shadow-2xl backdrop-blur"
    >
      {t.badge && <span className={cx('shrink-0 rounded-lg bg-surface-2 px-2 py-1 font-mono text-sm font-bold tabular', toneText[t.tone])}>{t.badge}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{t.title}</span>
        {t.detail && <span className="block truncate text-xs text-muted">{t.detail}</span>}
      </span>
    </button>
  );
}

/** Game events → toasts. Returns null for events that don't deserve a pop-up. */
export function eventToast(e: GameEvent, recoveryHint?: string): ToastInput | null {
  switch (e.type) {
    case 'xp':
      return { tone: 'xp', badge: `+${e.xp} XP`, title: e.title, detail: e.halved ? 'Halved while wounded' : e.detail };
    case 'hp':
      return (e.hp ?? 0) < 0
        ? { tone: 'danger', badge: `${e.hp} HP`, title: e.title, detail: recoveryHint ?? e.detail }
        : { tone: 'ok', badge: `+${e.hp} HP`, title: e.title, detail: e.detail };
    case 'achievement':
      return { tone: 'gold', badge: '🎖️', title: `${L.achievements.slice(0, -1)}: ${e.title}`, detail: e.detail };
    case 'streak':
      return { tone: e.title.includes('absorbed') ? 'gold' : 'warn', badge: e.title.includes('absorbed') ? '🛡️' : '⚠️', title: e.title, detail: e.detail };
    case 'boss-hit':
      return { tone: 'danger', badge: `💥 ${money(e.amount ?? 0)}`, title: e.title.replace(/^\$[\d,.]+ damage to /, 'Hit on '), detail: e.detail };
    case 'crate-ready':
      return { tone: 'gold', badge: '📦', title: e.title, detail: e.detail };
    default:
      return null;
  }
}

/** Promotion banner. Overlay with pointer-events off, so it never blocks. */
export function LevelUp({ level, onDone }: { level: number; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 2700);
    return () => window.clearTimeout(id);
  }, [level, onDone]);
  const rank = rankFor(level);
  const promoted = rankFor(level - 1).name !== rank.name;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
      <div className="anim-levelup relative grid place-items-center">
        <div
          className="anim-rays absolute h-80 w-80 rounded-full opacity-40"
          style={{ background: 'repeating-conic-gradient(var(--color-gold) 0 6deg, transparent 6deg 18deg)', maskImage: 'radial-gradient(circle, black 30%, transparent 70%)', WebkitMaskImage: 'radial-gradient(circle, black 30%, transparent 70%)' }}
        />
        <div className="relative rounded-3xl border border-gold/50 bg-surface/95 px-8 py-6 text-center shadow-2xl">
          <div className="font-mono text-xs font-bold uppercase tracking-[0.4em] text-gold">{promoted ? 'Promoted' : 'Level up'}</div>
          <div className="my-3 flex justify-center">
            <RankInsignia rank={rank} size={56} />
          </div>
          <div className="font-mono text-4xl font-black">LV {level}</div>
          <div className="mt-1 text-sm text-muted">{rank.name}</div>
        </div>
      </div>
    </div>
  );
}

/** Shown when a debt hits $0. A real moment — dismiss to continue. */
export function DefeatScreen({ boss, onClose }: { boss: BossState; onClose: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), 250);
    return () => window.clearTimeout(id);
  }, []);
  const first = boss.timeline.find((e) => e.type === 'payment');
  const days = first && boss.defeatedOn ? diffDays(first.date, boss.defeatedOn) : null;
  return (
    <div className="anim-fade fixed inset-0 z-[60] grid place-items-center bg-black/90 p-6" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm text-center">
        <div className="anim-pop mx-auto mb-4 w-fit">
          <TargetArt icon={boss.debt.icon} defeated size={96} />
        </div>
        <div className="font-mono text-xs font-bold uppercase tracking-[0.4em] text-danger">{L.defeated}</div>
        <div className="mt-2 text-3xl font-black">{boss.debt.name}</div>
        <div className="mt-1 text-sm text-muted">Paid off {boss.defeatedOn ? fmtShort(boss.defeatedOn) : ''}</div>
        {show && (
          <div className="anim-fade mt-6 grid grid-cols-2 gap-2 text-left">
            <div className="rounded-xl bg-surface p-3">
              <div className="text-[11px] text-muted">Total paid (tracked)</div>
              <div className="font-mono font-semibold">{money(boss.totalPaid)}</div>
            </div>
            <div className="rounded-xl bg-surface p-3">
              <div className="text-[11px] text-muted">Interest (est.)</div>
              <div className="font-mono font-semibold">{money(boss.totalInterest)}</div>
            </div>
            <div className="rounded-xl bg-surface p-3">
              <div className="text-[11px] text-muted">Starting HP</div>
              <div className="font-mono font-semibold">{money(boss.maxHp)}</div>
            </div>
            <div className="rounded-xl bg-surface p-3">
              <div className="text-[11px] text-muted">Campaign length</div>
              <div className="font-mono font-semibold">{days !== null ? `${days} days` : '—'}</div>
            </div>
          </div>
        )}
        <div className="mt-5 font-mono text-xl font-bold text-xp">+{XP.bossDefeated} XP</div>
        <div className="mt-1 text-xs text-muted">That payment goes back in your pocket every month now.</div>
        <Button className="mt-6 w-full" onClick={onClose}>
          Back to HQ
        </Button>
      </div>
    </div>
  );
}
