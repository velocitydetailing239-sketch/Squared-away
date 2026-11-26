import { useEffect, useRef, useState } from 'react';
import type { QuestStatus } from '../../game/quests';
import type { BossState, CrateState } from '../../game/derive';
import { L } from '../../game/lexicon';
import { cosmeticById, shortId } from '../../game/cosmetics';
import { goalPace } from '../../domain/goals';
import { payoffProjection } from '../../domain/debt';
import { addMonths, diffDays, fmtDay, fmtMonthShort, fmtShort, monthOf } from '../../domain/dates';
import { money } from '../../domain/money';
import { isThemeId } from '../../game/cosmetics';
import type { ThemeId } from '../../domain/types';
import { useApp } from '../context';
import { Bar, Button, Card, Empty, Label, LinkButton, Pill, SectionTitle, Sheet, Stat, cx } from '../kit';
import { CrateArt, TargetArt } from '../art';
import { DebtEditor, GoalEditor } from '../editors';

export function Missions() {
  const { gameOn } = useApp();
  return gameOn ? <GameMissions /> : <PlainGoals />;
}

/* ---------- Game view ---------- */

function GameMissions() {
  const { game, open, close } = useApp();
  const hoursLeft = 24 - new Date().getHours();
  return (
    <div className="px-4 pt-4">
      <StreakPanel />
      <SectionTitle action={<span className="font-mono text-[11px] text-muted">{hoursLeft}h left</span>}>{L.daily}</SectionTitle>
      <div className="space-y-2">
        {game.daily.map((q) => (
          <QuestCard key={q.quest.id} q={q} />
        ))}
      </div>
      <SectionTitle action={<span className="font-mono text-[11px] text-muted">ends {fmtDay(game.weekEnds)}</span>}>{L.weekly}</SectionTitle>
      <div className="space-y-2">
        {game.weekly.length ? game.weekly.map((q) => <QuestCard key={q.quest.id} q={q} />) : <Empty icon="🗺️" title="No ops this week" body="Add categories, goals or debts to unlock weekly ops." />}
      </div>

      <SectionTitle action={<LinkButton onClick={() => open(<DebtEditor onClose={close} />)}>+ Add</LinkButton>}>{L.bosses}</SectionTitle>
      <div className="space-y-2">
        {game.bosses.length ? (
          game.bosses.map((b) => <BossCard key={b.debt.id} b={b} />)
        ) : (
          <Empty icon="🎯" title="No targets" body="Add a debt and every payment becomes damage." />
        )}
      </div>

      <SectionTitle action={<LinkButton onClick={() => open(<GoalEditor onClose={close} />)}>+ Add</LinkButton>}>{L.chests}</SectionTitle>
      <div className="space-y-2">
        {game.crates.length ? (
          game.crates.map((c) => <CrateCard key={c.goal.id} c={c} />)
        ) : (
          <Empty icon="📦" title="No supply crates" body="Add a savings goal. Fill it up to crack it open." />
        )}
      </div>
      <p className="mt-6 px-1 text-center text-xs text-muted">Crate rewards are shown before you open them. No random drops, ever.</p>
    </div>
  );
}

function StreakPanel() {
  const { game } = useApp();
  const s = game.dayStreak;
  return (
    <div className="grid grid-cols-3 gap-2">
      <Stat label="Report-in streak" value={<span className="text-warn">🔥 {s.current}</span>} sub={s.todayReported ? 'Reported today ✓' : 'Report in today'} />
      <Stat label={L.shield} value={s.shieldReady ? '🛡️ Ready' : '🛡️ Used'} sub={s.shieldUsedOn ? `Absorbed ${fmtShort(s.shieldUsedOn)}` : '1 per month'} />
      <Stat label="Weeks held" value={`🧱 ${game.weekStreak.current}`} sub={`Best ${game.weekStreak.best}`} />
    </div>
  );
}

export function QuestCard({ q, compact }: { q: QuestStatus; compact?: boolean }) {
  const tone = q.state === 'complete' ? 'ok' : q.state === 'failed' ? 'danger' : q.meter === 'cap' ? (q.progress >= 0.85 ? 'warn' : 'accent') : 'xp';
  return (
    <Card className={cx('py-3', q.state === 'failed' && 'opacity-60', q.state === 'complete' && 'border-ok/40')}>
      <div className="flex items-start gap-3">
        <div className={cx('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm', q.state === 'complete' ? 'bg-ok/20 text-ok' : q.state === 'failed' ? 'bg-danger/15 text-danger' : 'bg-surface-2')}>
          {q.state === 'complete' ? '✓' : q.state === 'failed' ? '✕' : q.quest.scope === 'daily' ? '◎' : '◆'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <div className="truncate font-semibold">{q.quest.title}</div>
            <div className={cx('shrink-0 font-mono text-xs font-bold', q.state === 'failed' ? 'text-muted line-through' : 'text-xp')}>+{q.quest.xp} XP</div>
          </div>
          {!compact && <div className="mt-0.5 text-sm text-muted">{q.quest.brief}</div>}
          <div className="mt-2 flex items-center gap-2">
            <Bar value={q.state === 'complete' && q.meter === 'goal' ? 1 : q.progress} tone={tone} className="h-1.5 flex-1" />
            <span className={cx('shrink-0 font-mono text-[11px] tabular', q.state === 'failed' ? 'text-danger' : 'text-muted')}>{q.detail}</span>
          </div>
          {q.state === 'active' && q.quest.scope === 'daily' && q.quest.type !== 'hold-line' && !compact && (
            <div className="mt-1 text-[11px] text-muted">Completes at midnight if you’ve reported in.</div>
          )}
        </div>
      </div>
    </Card>
  );
}

function BossCard({ b }: { b: BossState }) {
  const { open, close } = useApp();
  return (
    <Card onClick={() => open(<BossDetail id={b.debt.id} onClose={close} />)} className={cx(b.defeated && 'opacity-70')}>
      <div className="flex items-center gap-3">
        <TargetArt icon={b.debt.icon} defeated={b.defeated} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold">{b.debt.name}</span>
            {b.defeated ? <Pill tone="danger">Neutralized</Pill> : <span className="font-mono text-xs text-muted">{b.debt.apr}% APR</span>}
          </div>
          <Bar value={b.hp / b.maxHp} tone="danger" className="mt-2 h-2.5" segmented />
          <div className="mt-1 flex justify-between font-mono text-[11px] text-muted tabular">
            <span>{money(b.hp)} / {money(b.maxHp)}</span>
            <span>min {money(b.debt.minPayment, { whole: true })} · paid {money(b.paidThisMonth, { whole: true })} this mo</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function BossDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { game, openLog, open, close, showDefeat, today, gameOn } = useApp();
  const b = game.bosses.find((x) => x.debt.id === id);
  const prevHp = useRef(b?.hp);
  const [hit, setHit] = useState<{ n: number; amount: number } | null>(null);
  useEffect(() => {
    if (b && prevHp.current !== undefined && b.hp < prevHp.current) setHit({ n: Date.now(), amount: prevHp.current - b.hp });
    prevHp.current = b?.hp;
  }, [b?.hp, b]);
  if (!b) return null;
  const { debt } = b;
  const min = payoffProjection(b.hp, debt.apr, debt.minPayment);
  const extra = Math.max(5_000, Math.round(debt.minPayment * 0.5 / 1000) * 1000);
  const faster = payoffProjection(b.hp, debt.apr, debt.minPayment + extra);
  const curM = monthOf(today);
  const when = (m: number | null) => (m === null ? 'never at this rate' : `${fmtMonthShort(addMonths(curM, m))} (${m} mo)`);
  return (
    <Sheet title={gameOn ? `${L.boss}: ${debt.name}` : `${debt.icon} ${debt.name}`} onClose={onClose} tall>
      <div className="relative rounded-2xl border border-danger/30 bg-surface-2 p-4 text-center">
        {gameOn && (
          <div className="mx-auto w-fit">
            <TargetArt icon={debt.icon} defeated={b.defeated} size={72} />
          </div>
        )}
        <div key={hit?.n} className={cx('mt-3', hit && 'anim-shake')}>
          <Bar value={b.hp / b.maxHp} tone="danger" className="h-4" segmented />
        </div>
        {hit && (
          <div key={`f${hit.n}`} className="anim-float pointer-events-none absolute left-1/2 top-16 font-mono text-3xl font-black text-danger drop-shadow">
            −{money(hit.amount)}
          </div>
        )}
        <div className="mt-2 font-mono text-2xl font-bold tabular">{money(b.hp)}</div>
        <div className="text-xs text-muted">
          {gameOn ? `remaining of ${money(b.maxHp)} max HP · ${Math.round((1 - b.hp / b.maxHp) * 100)}% destroyed` : `remaining of ${money(b.maxHp)} · ${Math.round((1 - b.hp / b.maxHp) * 100)}% paid off`}
        </div>
      </div>

      {b.defeated ? (
        gameOn ? <Button className="mt-4 w-full" variant="ghost" onClick={() => showDefeat(debt.id)}>View defeat report</Button> : <div className="mt-4 text-center text-sm text-ok">Paid off ✓</div>
      ) : (
        <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
          <Button onClick={() => { onClose(); openLog({ kind: 'debt', debtId: debt.id }); }}>{gameOn ? `💥 ${L.attack}: log payment` : 'Log a payment'}</Button>
          <Button variant="ghost" onClick={() => open(<DebtEditor debt={debt} onClose={close} />)}>Edit</Button>
        </div>
      )}

      {!b.defeated && (
        <>
          <SectionTitle>{gameOn ? 'Intel' : 'Details'}</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="APR" value={`${debt.apr}%`} sub={`≈ ${money(Math.round((b.hp * debt.apr) / 1200))}/mo interest`} />
            <Stat label="This month" value={money(b.paidThisMonth)} sub={b.paidThisMonth >= debt.minPayment ? 'Minimum covered ✓' : `${money(debt.minPayment - b.paidThisMonth)} to minimum`} tone={b.paidThisMonth >= debt.minPayment ? 'ok' : 'warn'} />
          </div>
          <Card className="mt-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">At minimum ({money(debt.minPayment)}/mo)</span><span className="text-right">{when(min.months)}</span></div>
            {min.months !== null && <div className="flex justify-between"><span className="text-muted">Interest paid</span><span>{money(min.totalInterest)}</span></div>}
            <div className="mt-2 flex justify-between border-t border-line pt-2"><span className="text-muted">With +{money(extra, { whole: true })}/mo</span><span className="text-right text-ok">{when(faster.months)}</span></div>
            {faster.months !== null && min.months !== null && (
              <div className="flex justify-between"><span className="text-muted">You’d save</span><span className="text-ok">{money(min.totalInterest - faster.totalInterest)} · {min.months - faster.months} mo sooner</span></div>
            )}
            <div className="mt-2 text-[11px] text-muted">Estimates use balance × APR ÷ 12, charged on the 1st. Payments above the minimum earn XP.</div>
          </Card>
        </>
      )}

      <SectionTitle>{gameOn ? 'Battle log' : 'Payments & interest'}</SectionTitle>
      <div className="divide-y divide-line">
        {[...b.timeline].reverse().slice(0, 30).map((e, i) => (
          <div key={i} className="flex items-center justify-between py-2 text-sm">
            <span>
              {e.type === 'payment' ? (gameOn ? '💥 Hit' : 'Payment') : gameOn ? '🩹 Interest' : 'Interest'} <span className="text-muted">· {fmtShort(e.date)}</span>
            </span>
            <span className={cx('font-mono tabular', e.type === 'payment' ? 'text-ok' : 'text-danger')}>
              {e.type === 'payment' ? '−' : '+'}
              {money(e.amount)}
            </span>
          </div>
        ))}
        {b.timeline.length === 0 && <div className="py-3 text-sm text-muted">No payments logged since {fmtShort(debt.balanceAsOf)}.</div>}
      </div>
    </Sheet>
  );
}

function CrateCard({ c }: { c: CrateState }) {
  const { open, close, today } = useApp();
  const pace = goalPace(c.goal, c.saved, today);
  const reward = c.rewardId ? cosmeticById(c.rewardId) : null;
  return (
    <Card onClick={() => open(<CrateDetail id={c.goal.id} onClose={close} />)} className={cx(c.ready && !c.opened && 'anim-glow border-gold/60')}>
      <div className="flex items-center gap-3">
        <CrateArt pct={c.pct} ready={c.ready} opened={c.opened} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold">{c.goal.icon} {c.goal.name}</span>
            {c.opened ? <Pill>Opened</Pill> : c.ready ? <Pill tone="gold">Ready!</Pill> : <span className="font-mono text-xs text-muted">{Math.round(c.pct * 100)}%</span>}
          </div>
          <Bar value={c.pct} tone="gold" className="mt-2" />
          <div className="mt-1 flex justify-between font-mono text-[11px] text-muted tabular">
            <span>{money(c.saved)} / {money(c.goal.target)}</span>
            <span>
              {c.ready
                ? reward && !c.opened ? `Contains: ${reward.name}` : ''
                : pace.monthlyNeeded ? `${money(pace.monthlyNeeded, { whole: true })}/mo to hit ${fmtShort(c.goal.targetDate!)}` : ''}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function CrateDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { game, data, dispatch, today, openLog, open, close, gameOn } = useApp();
  const c = game.crates.find((x) => x.goal.id === id);
  const [phase, setPhase] = useState<'idle' | 'rattle' | 'open' | 'revealed'>('idle');
  if (!c) return null;
  const pace = goalPace(c.goal, c.saved, today);
  const reward = c.rewardId ? cosmeticById(c.rewardId) : null;
  const contributions = data.transactions.filter((t) => t.kind === 'goal' && t.goalId === id).sort((a, b) => b.date.localeCompare(a.date));

  const crack = () => {
    setPhase('rattle');
    window.setTimeout(() => setPhase('open'), 650);
    window.setTimeout(() => {
      dispatch({ type: 'goal/open', id, date: today, rewardId: c.rewardId });
      setPhase('revealed');
    }, 1100);
  };
  const equip = () => {
    if (!reward) return;
    if (reward.slot === 'theme' && isThemeId(shortId(reward.id))) dispatch({ type: 'settings', patch: { theme: shortId(reward.id) as ThemeId } });
    else if (reward.slot !== 'theme') dispatch({ type: 'equip', slot: reward.slot, value: shortId(reward.id) });
    onClose();
  };

  return (
    <Sheet title={c.goal.name} onClose={onClose} tall>
      <div className="grid place-items-center rounded-2xl bg-surface-2 p-5">
        {gameOn ? (
          <CrateArt pct={c.pct} ready={c.ready} opened={c.opened || phase === 'revealed'} size={128} animate={phase === 'rattle' ? 'rattle' : phase === 'open' ? 'open' : undefined} />
        ) : (
          <div className="text-5xl">{c.goal.icon}</div>
        )}
        <div className="mt-2 font-mono text-2xl font-bold tabular">{money(c.saved)}</div>
        <div className="text-xs text-muted">of {money(c.goal.target)} · {Math.round(c.pct * 100)}%</div>
        <Bar value={c.pct} tone="gold" className="mt-3 w-full" />
      </div>

      {gameOn && phase === 'revealed' && reward && (
        <Card className="anim-pop mt-3 border-gold/60 text-center">
          <Label className="text-gold">Unlocked</Label>
          <div className="mt-1 text-xl font-bold">{reward.name}</div>
          <div className="text-xs text-muted">{reward.slot === 'theme' ? 'Color theme' : reward.slot === 'headgear' ? 'Headgear' : reward.slot === 'gear' ? 'Gear' : 'Title'}</div>
          <Button className="mt-3 w-full" onClick={equip}>Equip now</Button>
        </Card>
      )}
      {gameOn && c.ready && !c.opened && phase === 'idle' && (
        <Card className="mt-3 border-gold/60 text-center">
          <div className="text-sm text-muted">Fully funded. This crate contains:</div>
          <div className="mt-1 text-lg font-bold text-gold">{reward ? reward.name : 'Bragging rights (every reward collected)'}</div>
          <Button className="anim-glow mt-3 w-full" onClick={crack}>📦 {L.openChest}</Button>
        </Card>
      )}
      {gameOn && c.opened && phase === 'idle' && reward && <div className="mt-3 text-center text-sm text-muted">Opened {fmtShort(c.goal.openedOn!)} · gave {reward.name}</div>}

      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <Button onClick={() => { onClose(); openLog({ kind: 'goal', goalId: id }); }}>+ Add funds</Button>
        <Button variant="ghost" onClick={() => open(<GoalEditor goal={c.goal} onClose={close} />)}>Edit</Button>
      </div>

      <SectionTitle>Plan</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Remaining" value={money(pace.remaining)} />
        <Stat
          label="Needed / month"
          value={pace.monthlyNeeded !== null ? money(pace.monthlyNeeded) : '—'}
          sub={c.goal.targetDate ? (pace.overdue ? 'Target date passed' : `by ${fmtShort(c.goal.targetDate)} (${diffDays(today, c.goal.targetDate)} days)`) : 'No target date'}
          tone={pace.overdue ? 'warn' : undefined}
        />
      </div>
      {c.goal.startingAmount > 0 && <div className="mt-2 text-xs text-muted">Includes {money(c.goal.startingAmount)} saved before tracking.</div>}

      <SectionTitle>Contributions</SectionTitle>
      <div className="divide-y divide-line">
        {contributions.slice(0, 40).map((t) => (
          <button key={t.id} type="button" onClick={() => openLog({ edit: t })} className="flex w-full justify-between py-2 text-left text-sm">
            <span>{t.note || (t.amount < 0 ? 'Withdrawal' : 'Deposit')} <span className="text-muted">· {fmtShort(t.date)}</span></span>
            <span className={cx('font-mono tabular', t.amount < 0 ? 'text-danger' : 'text-gold')}>{money(t.amount, { signed: true })}</span>
          </button>
        ))}
        {!contributions.length && <div className="py-3 text-sm text-muted">No contributions yet.</div>}
      </div>
    </Sheet>
  );
}

/* ---------- Plain view (game off) ---------- */

function PlainGoals() {
  const { game, open, close, today } = useApp();
  return (
    <div className="px-4 pt-4">
      <SectionTitle action={<LinkButton onClick={() => open(<GoalEditor onClose={close} />)}>+ Add</LinkButton>}>Savings goals</SectionTitle>
      <div className="space-y-2">
        {game.crates.length ? game.crates.map((c) => {
          const pace = goalPace(c.goal, c.saved, today);
          return (
            <Card key={c.goal.id} onClick={() => open(<CrateDetail id={c.goal.id} onClose={close} />)}>
              <div className="flex justify-between"><span className="font-semibold">{c.goal.icon} {c.goal.name}</span><span className="font-mono text-sm tabular">{Math.round(c.pct * 100)}%</span></div>
              <Bar value={c.pct} tone="gold" className="mt-2" />
              <div className="mt-1 flex justify-between text-xs text-muted"><span className="tabular">{money(c.saved)} of {money(c.goal.target)}</span><span>{pace.monthlyNeeded ? `${money(pace.monthlyNeeded, { whole: true })}/mo needed` : c.ready ? 'Funded ✓' : ''}</span></div>
            </Card>
          );
        }) : <Empty icon="🏦" title="No savings goals" />}
      </div>
      <SectionTitle action={<LinkButton onClick={() => open(<DebtEditor onClose={close} />)}>+ Add</LinkButton>}>Debts</SectionTitle>
      <div className="space-y-2">
        {game.bosses.length ? game.bosses.map((b) => (
          <Card key={b.debt.id} onClick={() => open(<BossDetail id={b.debt.id} onClose={close} />)}>
            <div className="flex justify-between"><span className="font-semibold">{b.debt.icon} {b.debt.name}</span><span className="font-mono text-sm tabular">{money(b.hp)}</span></div>
            <Bar value={1 - b.hp / b.maxHp} tone="ok" className="mt-2" />
            <div className="mt-1 flex justify-between text-xs text-muted"><span>{b.defeated ? 'Paid off ✓' : `${Math.round((1 - b.hp / b.maxHp) * 100)}% paid off`}</span><span>{b.debt.apr}% APR · min {money(b.debt.minPayment, { whole: true })}</span></div>
          </Card>
        )) : <Empty icon="💳" title="No debts tracked" />}
      </div>
    </div>
  );
}
