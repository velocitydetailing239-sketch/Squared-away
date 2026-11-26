import { categoryStatuses, monthTotals } from '../../domain/budget';
import { eachDay, firstOfMonth, fmtMonth, lastOfMonth, addDays, minDate } from '../../domain/dates';
import { money } from '../../domain/money';
import { L } from '../../game/lexicon';
import { useApp } from '../context';
import { Bar, Button, Card, Label, Sheet, Stat, budgetTone, cx } from '../kit';

/** Month summary. Pops up automatically at rollover; also reachable from History. */
export function MonthReport({ month, onClose, rollover }: { month: string; onClose: () => void; rollover?: boolean }) {
  const { data, game, gameOn, today } = useApp();
  const t = monthTotals(data, month);
  const sts = categoryStatuses(data, month).filter((s) => s.limit > 0 || s.spent > 0);
  const over = sts.filter((s) => s.over);
  const under = sts.filter((s) => !s.over && s.limit > 0);
  const best = [...under].sort((a, b) => b.remaining - a.remaining)[0];
  const worst = [...over].sort((a, b) => a.remaining - b.remaining)[0];
  const end = minDate(lastOfMonth(month), today);
  const events = game.events.filter((e) => e.date.startsWith(month));
  const xp = game.xpByMonth[month] ?? 0;
  const hpStart = game.hpByDay[addDays(firstOfMonth(month), -1)] ?? 100;
  const hpEnd = game.hpByDay[end] ?? game.hp;
  const medals = events.filter((e) => e.type === 'achievement');
  const weeksHeld = events.filter((e) => e.id.startsWith('week:') && e.type === 'xp').length;
  const reported = eachDay(firstOfMonth(month), end).filter((d) => data.checkIns.includes(d) || data.transactions.some((x) => x.source === 'manual' && x.loggedOn === d)).length;
  const totalDays = eachDay(firstOfMonth(month), end).length;
  const verdict = over.length === 0 ? (gameOn ? 'Squared away. Every category held.' : 'Every category stayed under budget.') : `${over.length} of ${sts.length} categories went over.`;

  return (
    <Sheet
      title={`${gameOn ? L.monthReport : L.plain.monthReport}: ${fmtMonth(month)}`}
      onClose={onClose}
      tall
      footer={rollover ? <Button className="w-full" onClick={onClose}>{gameOn ? 'Begin new month' : 'Start the new month'}</Button> : undefined}
    >
      <Card className={cx('text-center', over.length === 0 ? 'border-ok/50' : 'border-warn/40')}>
        <div className="text-3xl">{over.length === 0 ? '🎖️' : '📋'}</div>
        <div className="mt-1 font-semibold">{verdict}</div>
        <div className="mt-1 text-xs text-muted">Reported in {reported} of {totalDays} days</div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Income" value={money(t.income, { whole: true })} tone="ok" />
        <Stat label="Spent" value={money(t.spent, { whole: true })} sub={`of ${money(t.budgeted, { whole: true })} budgeted`} />
        <Stat label="Saved" value={money(t.saved, { whole: true })} tone="gold" />
        <Stat label="Debt paid" value={money(t.debtPaid, { whole: true })} />
      </div>
      <div className={cx('mt-2 rounded-xl bg-surface-2 p-3 text-center font-mono text-sm tabular', t.net < 0 ? 'text-danger' : 'text-ok')}>
        Net after spending, saving & debt: {money(t.net, { signed: true })}
      </div>

      {(best || worst) && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          {best && (
            <Card className="py-3">
              <Label className="text-ok">Best hold</Label>
              <div className="mt-1">{best.category.icon} {best.category.name}</div>
              <div className="font-mono text-xs text-muted">{money(best.remaining)} under</div>
            </Card>
          )}
          {worst && (
            <Card className="py-3">
              <Label className="text-danger">Biggest breach</Label>
              <div className="mt-1">{worst.category.icon} {worst.category.name}</div>
              <div className="font-mono text-xs text-muted">{money(-worst.remaining)} over</div>
            </Card>
          )}
        </div>
      )}

      {gameOn && (
        <>
          <Label className="mb-2 mt-5">Campaign</Label>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="XP earned" value={`+${xp}`} tone="xp" />
            <Stat label="HP" value={`${hpStart}→${hpEnd}`} tone={hpEnd >= hpStart ? 'ok' : 'danger'} />
            <Stat label="Weeks held" value={weeksHeld} />
          </div>
          {medals.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {medals.map((m) => (
                <span key={m.id} className="rounded-full border border-gold/40 px-3 py-1 text-xs text-gold">🎖️ {m.title}</span>
              ))}
            </div>
          )}
        </>
      )}

      <Label className="mb-1 mt-5">Categories</Label>
      <div className="divide-y divide-line">
        {sts.map((s) => (
          <div key={s.category.id} className="py-2">
            <div className="flex justify-between text-sm">
              <span>{s.category.icon} {s.category.name}</span>
              <span className={cx('font-mono tabular', s.over ? 'text-danger' : 'text-muted')}>
                {money(s.spent, { whole: true })} / {money(s.limit, { whole: true })}
              </span>
            </div>
            <Bar value={s.limit ? s.spent / s.limit : 1} tone={budgetTone(s.pct)} className="mt-1 h-1.5" />
          </div>
        ))}
      </div>
    </Sheet>
  );
}
