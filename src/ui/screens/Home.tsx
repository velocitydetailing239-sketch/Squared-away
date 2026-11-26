import { categoryStatuses, monthTotals, safeToSpend, planSummary, type CategoryStatus } from '../../domain/budget';
import { dayOfMonth, daysInMonth, fmtDay, fmtShort, monthOf, relativeDay } from '../../domain/dates';
import { money } from '../../domain/money';
import { dueItems, upcomingItems } from '../../domain/recurring';
import { L } from '../../game/lexicon';
import { HP, regenAmount } from '../../game/rules';
import { useApp } from '../context';
import { Bar, Button, Card, Label, LinkButton, Pill, Row, SectionTitle, Sheet, budgetTone, cx } from '../kit';
import { BudgetEditor, CategoryEditor } from '../editors';
import { QuestCard } from './Missions';
import { CrateArt, TargetArt } from '../art';

export function Home() {
  const { data, today, game, gameOn } = useApp();
  const month = monthOf(today);
  const statuses = categoryStatuses(data, month);
  const needsSetup = data.settings.monthlyIncome === 0 || statuses.every((s) => s.limit === 0);
  return (
    <div className="space-y-3 px-4 pt-4">
      {needsSetup && <SetupCard />}
      <SafeCard />
      {!game.dayStreak.todayReported && <ReportInCard />}
      {gameOn && game.hp < HP.max && <RecoveryCard statuses={statuses} />}
      <DueCard />
      {gameOn && <TodayOrders />}
      <BudgetCard statuses={statuses} />
      <Upcoming />
      <CampaignStrip />
    </div>
  );
}

function SetupCard() {
  const { open, close } = useApp();
  return (
    <Card className="border-accent/50">
      <div className="font-semibold">Set up your budget</div>
      <div className="mt-1 text-sm text-muted">Enter your monthly take-home pay and a limit for each category. Takes two minutes.</div>
      <Button className="mt-3 w-full" onClick={() => open(<BudgetEditor onClose={close} />)}>
        Set limits
      </Button>
    </Card>
  );
}

function SafeCard() {
  const { data, today, open, close, gameOn } = useApp();
  const s = safeToSpend(data, today);
  const over = s.amount < 0;
  const dim = daysInMonth(monthOf(today));
  return (
    <Card onClick={() => open(<SafeExplain onClose={close} />)} className={cx('relative overflow-hidden', gameOn && 'camo')}>
      <Label>{L.safeToSpend}</Label>
      <div className={cx('mt-1 font-mono text-[44px] font-bold leading-none tabular tracking-tight', over ? 'text-danger' : 'text-ink')}>
        {over ? '−' : ''}
        {money(Math.abs(s.amount))}
      </div>
      <div className="mt-2 text-sm text-muted">
        {over ? (
          <span className="text-danger">Over today’s allowance by {money(-s.amount)}</span>
        ) : (
          <>
            Daily allowance {money(s.allowance)} · spent today {money(s.spentToday)}
          </>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Bar value={dayOfMonth(today) / dim} tone="muted" className="h-1 flex-1" />
        <span className="font-mono text-[11px] text-muted tabular">
          Day {dayOfMonth(today)}/{dim} · {s.daysLeft} left
        </span>
      </div>
      <div className="mt-1 text-xs text-muted">
        Day-to-day budget left: <span className={cx('tabular', s.pool < 0 ? 'text-danger' : 'text-ink')}>{money(s.pool - s.spentToday)}</span> of {money(s.flexLimit)}
      </div>
    </Card>
  );
}

function SafeExplain({ onClose }: { onClose: () => void }) {
  const { data, today } = useApp();
  const s = safeToSpend(data, today);
  return (
    <Sheet title="How safe-to-spend works" onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p className="text-muted">Only day-to-day categories count (bills marked “fixed” are left out). Whatever’s left gets split evenly across the days remaining, today included.</p>
        <div className="rounded-xl bg-surface-2 p-3 font-mono text-[13px] tabular">
          <div className="flex justify-between"><span>Day-to-day budget</span><span>{money(s.flexLimit)}</span></div>
          <div className="flex justify-between"><span>Spent before today</span><span>−{money(s.flexSpentBefore)}</span></div>
          <div className="mt-1 flex justify-between border-t border-line pt-1"><span>Left at start of today</span><span>{money(s.pool)}</span></div>
          <div className="flex justify-between"><span>÷ days left</span><span>{s.daysLeft}</span></div>
          <div className="mt-1 flex justify-between border-t border-line pt-1"><span>Daily allowance</span><span>{money(s.allowance)}</span></div>
          <div className="flex justify-between"><span>Spent today</span><span>−{money(s.spentToday)}</span></div>
          <div className="mt-1 flex justify-between border-t border-line pt-1 font-bold"><span>Safe to spend</span><span className={s.amount < 0 ? 'text-danger' : ''}>{money(s.amount)}</span></div>
        </div>
        <p className="text-muted">Spend less today and tomorrow’s allowance goes up. Spend more and it goes down. It never goes below $0.</p>
      </div>
    </Sheet>
  );
}

function ReportInCard() {
  const { dispatch, today, openLog, game, gameOn, toast } = useApp();
  const streak = game.dayStreak.current;
  return (
    <Card className="border-warn/40">
      <div className="flex items-start gap-3">
        <div className="text-2xl">📻</div>
        <div className="flex-1">
          <div className="font-semibold">{gameOn ? `${L.reportIn} for today` : 'Log today'}</div>
          <div className="text-sm text-muted">
            {gameOn
              ? streak > 0
                ? `Keep your ${streak}-day streak alive.${game.dayStreak.shieldReady ? '' : ' No armor plate left this month.'}`
                : 'Start a new streak today.'
              : 'Log a purchase, or mark today as a no-spend day.'}
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button small onClick={() => openLog()}>
          + Log purchase
        </Button>
        <Button
          small
          variant="ghost"
          onClick={() => {
            dispatch({ type: 'checkin', date: today });
            if (!gameOn) toast({ tone: 'ok', title: 'Marked as a no-spend day' });
          }}
        >
          {L.checkIn}
        </Button>
      </div>
    </Card>
  );
}

function RecoveryCard({ statuses }: { statuses: CategoryStatus[] }) {
  const { game, data, today } = useApp();
  const s = safeToSpend(data, today);
  const overCats = statuses.filter((c) => c.over).map((c) => c.category.name);
  const daily = regenAmount(game.hp, overCats.length > 0);
  return (
    <Card className={game.wounded ? 'border-danger/50' : 'border-line'}>
      <div className="flex items-center justify-between">
        <Label className={game.wounded ? 'text-danger' : ''}>
          {L.recovery} · {L.hp} {game.hp}/{HP.max}
        </Label>
        {game.wounded && <Pill tone="danger">{L.wounded}</Pill>}
      </div>
      <Bar value={game.hp / HP.max} tone={game.wounded ? 'danger' : 'hp'} className="mt-2" segmented />
      <ul className="mt-3 space-y-1.5 text-sm">
        <li>
          ✅ Report in and stay under <b className="tabular">{money(Math.max(0, s.amount))}</b> today: <span className="text-ok">+{daily} HP</span>
        </li>
        {overCats.length > 0 && !game.wounded && (
          <li className="text-muted">
            ⚠️ {overCats.join(', ')} {overCats.length > 1 ? 'are' : 'is'} over budget, so recovery is slower (+{HP.regenOpenWound}/day instead of +{HP.regen}) until next month.
          </li>
        )}
        <li>📅 Finish this week under pace: <span className="text-ok">+{HP.weekBonus} HP</span></li>
        <li>📦 New month resupply: <span className="text-ok">+{HP.monthStart} HP</span></li>
        {game.wounded && <li className="text-danger">Habit XP is halved until you’re back above {HP.woundedBelow} HP. Savings and debt XP stay full.</li>}
      </ul>
    </Card>
  );
}

function DueCard() {
  const { data, today, openLog, dispatch } = useApp();
  const due = dueItems(data, today);
  if (!due.length) return null;
  return (
    <Card className="border-warn/40">
      <Label className="text-warn">Bills due</Label>
      <div className="mt-1 divide-y divide-line">
        {due.map(({ recurring: r, date }) => (
          <div key={r.id + date} className="py-2">
            <div className="text-[15px]">{r.name}</div>
            <div className="text-xs text-muted">
              Due {relativeDay(date, today)} · about {money(r.amount)}
            </div>
            <div className="mt-2 flex gap-2">
              <Button
                small
                onClick={() =>
                  openLog({ kind: r.kind, amount: r.amount, categoryId: r.categoryId, goalId: r.goalId, debtId: r.debtId, note: r.name, date, recurringId: r.id, occurrence: date })
                }
              >
                Log actual amount
              </Button>
              <Button small variant="ghost" onClick={() => dispatch({ type: 'rec/skip', id: r.id, date })}>
                Skip
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function TodayOrders() {
  const { game, setTab } = useApp();
  if (!game.daily.length) return null;
  return (
    <div>
      <SectionTitle action={<LinkButton onClick={() => setTab('quests')}>All {L.quests.toLowerCase()} →</LinkButton>}>{L.daily}</SectionTitle>
      <div className="space-y-2">
        {game.daily.map((q) => (
          <QuestCard key={q.quest.id} q={q} compact />
        ))}
      </div>
    </div>
  );
}

function BudgetCard({ statuses }: { statuses: CategoryStatus[] }) {
  const { data, today, open, close } = useApp();
  const month = monthOf(today);
  const t = monthTotals(data, month);
  const plan = planSummary(data);
  const flex = statuses.filter((s) => !s.category.fixed);
  const fixed = statuses.filter((s) => s.category.fixed);
  const row = (s: CategoryStatus) => (
    <button key={s.category.id} type="button" onClick={() => open(<CategoryDetail id={s.category.id} onClose={close} />)} className="block w-full py-2 text-left active:opacity-70">
      <div className="flex items-baseline gap-2">
        <span className="text-base">{s.category.icon}</span>
        <span className="min-w-0 flex-1 truncate text-[15px]">{s.category.name}</span>
        <span className="font-mono text-xs text-muted tabular">
          {money(s.spent, { whole: true })} / {money(s.limit, { whole: true })}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <Bar value={s.limit ? s.spent / s.limit : s.spent ? 1 : 0} tone={s.category.fixed && !s.over ? 'muted' : budgetTone(s.pct)} className="flex-1" />
        <span className={cx('w-20 text-right font-mono text-[11px] tabular', s.over ? 'text-danger' : 'text-muted')}>
          {s.over ? `${money(-s.remaining, { whole: true })} over` : `${money(s.remaining, { whole: true })} left`}
        </span>
      </div>
    </button>
  );
  return (
    <div>
      <SectionTitle action={<LinkButton onClick={() => open(<BudgetEditor onClose={close} />)}>Edit plan</LinkButton>}>This month</SectionTitle>
      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[11px] text-muted">Income</div>
            <div className="font-mono text-sm font-semibold tabular text-ok">{money(t.income, { whole: true })}</div>
            <div className="text-[10px] text-muted">of {money(t.expectedIncome, { whole: true })}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Spent</div>
            <div className="font-mono text-sm font-semibold tabular">{money(t.spent, { whole: true })}</div>
            <div className="text-[10px] text-muted">of {money(t.budgeted, { whole: true })}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted">Saved + debt</div>
            <div className="font-mono text-sm font-semibold tabular text-gold">{money(t.saved + t.debtPaid, { whole: true })}</div>
            <div className="text-[10px] text-muted">of {money(plan.savingsPlanned + plan.debtMinimums, { whole: true })} planned</div>
          </div>
        </div>
        {flex.length > 0 && <Label className="mt-4">Day-to-day</Label>}
        <div className="divide-y divide-line/60">{flex.map(row)}</div>
        {fixed.length > 0 && <Label className="mt-4">Bills & fixed</Label>}
        <div className="divide-y divide-line/60">{fixed.map(row)}</div>
      </Card>
    </div>
  );
}

export function CategoryDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, today, openLog, open, close } = useApp();
  const month = monthOf(today);
  const s = categoryStatuses(data, month).find((x) => x.category.id === id);
  const cat = data.categories.find((c) => c.id === id);
  if (!cat || !s) return null;
  const txns = data.transactions.filter((t) => t.kind === 'expense' && t.categoryId === id && t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Sheet title={`${cat.icon} ${cat.name}`} onClose={onClose}>
      <div className="font-mono text-3xl font-bold tabular">{money(s.spent)}</div>
      <div className="text-sm text-muted">
        of {money(s.limit)} this month · {s.over ? <span className="text-danger">{money(-s.remaining)} over</span> : `${money(s.remaining)} left`}
      </div>
      <Bar value={s.limit ? s.spent / s.limit : 1} tone={budgetTone(s.pct)} className="mt-3" />
      <div className="mt-2 flex gap-2">
        <Pill>{cat.fixed ? 'Fixed bill' : 'Day-to-day'}</Pill>
        <Pill>{cat.essential ? 'Need' : 'Want'}</Pill>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => { onClose(); openLog({ kind: 'expense', categoryId: id }); }}>+ Log here</Button>
        <Button variant="ghost" onClick={() => open(<CategoryEditor cat={cat} onClose={close} />)}>Edit</Button>
      </div>
      <SectionTitle>{txns.length} entries this month</SectionTitle>
      <div className="divide-y divide-line">
        {txns.map((t) => (
          <Row key={t.id} title={t.note || cat.name} sub={`${fmtDay(t.date)}${t.source === 'recurring' ? ' · auto' : ''}`} right={<span className="font-mono tabular">{money(t.amount)}</span>} onClick={() => openLog({ edit: t })} />
        ))}
      </div>
    </Sheet>
  );
}

function Upcoming() {
  const { data, today } = useApp();
  const items = upcomingItems(data, today, 10);
  if (!items.length) return null;
  return (
    <div>
      <SectionTitle>Next 10 days</SectionTitle>
      <Card className="py-1">
        <div className="divide-y divide-line/60">
          {items.slice(0, 6).map(({ recurring: r, date }) => (
            <div key={r.id + date} className="flex items-center gap-3 py-2.5">
              <div className="w-14 font-mono text-xs text-muted">{fmtShort(date)}</div>
              <div className="min-w-0 flex-1 truncate text-sm">{r.name}</div>
              {!r.autoPost && <Pill tone="warn">manual</Pill>}
              <div className={cx('font-mono text-sm tabular', r.kind === 'income' ? 'text-ok' : '')}>
                {r.kind === 'income' ? '+' : ''}
                {money(r.amount, { whole: r.amount % 100 === 0 })}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function CampaignStrip() {
  const { game, gameOn, setTab } = useApp();
  const crates = game.crates.filter((c) => !c.opened).slice(0, 3);
  const bosses = game.bosses.filter((b) => !b.defeated).slice(0, 3);
  if (!crates.length && !bosses.length) return null;
  return (
    <div>
      <SectionTitle action={<LinkButton onClick={() => setTab('quests')}>Open →</LinkButton>}>{gameOn ? 'Campaign' : 'Goals & debts'}</SectionTitle>
      <Card onClick={() => setTab('quests')} className="space-y-3">
        {crates.map((c) => (
          <div key={c.goal.id} className="flex items-center gap-3">
            {gameOn ? <CrateArt pct={c.pct} ready={c.ready} opened={c.opened} size={36} /> : <span className="w-9 text-center text-xl">{c.goal.icon}</span>}
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-sm">
                <span className="truncate">{c.goal.name}</span>
                <span className="font-mono text-xs text-muted tabular">{money(c.saved, { whole: true })} / {money(c.goal.target, { whole: true })}</span>
              </div>
              <Bar value={c.pct} tone="gold" className="mt-1" />
            </div>
            {c.ready && gameOn && <Pill tone="gold">Ready</Pill>}
          </div>
        ))}
        {bosses.map((b) => (
          <div key={b.debt.id} className="flex items-center gap-3">
            {gameOn ? <TargetArt icon={b.debt.icon} defeated={false} size={36} /> : <span className="w-9 text-center text-xl">{b.debt.icon}</span>}
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-sm">
                <span className="truncate">{b.debt.name}</span>
                <span className="font-mono text-xs text-muted tabular">{money(b.hp, { whole: true })} left</span>
              </div>
              <Bar value={b.hp / b.maxHp} tone="danger" className="mt-1" segmented={gameOn} />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
