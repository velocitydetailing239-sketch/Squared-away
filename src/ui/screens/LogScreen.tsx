import { useState } from 'react';
import type { Transaction } from '../../domain/types';
import { addMonths, fmtMonth, fmtShort, monthOf, relativeDay } from '../../domain/dates';
import { money } from '../../domain/money';
import { monthTotals } from '../../domain/budget';
import { nextOccurrence, recurringTargetValid, scheduleLabel } from '../../domain/recurring';
import { useApp } from '../context';
import { Button, Card, Empty, Pill, Segmented, cx } from '../kit';
import { RecurringEditor } from '../editors';

export function LogScreen({ view, setView }: { view: 'history' | 'recurring'; setView: (v: 'history' | 'recurring') => void }) {
  return (
    <div className="px-4 pt-4">
      <Segmented
        options={[{ value: 'history', label: 'History' }, { value: 'recurring', label: 'Recurring' }]}
        value={view}
        onChange={setView}
      />
      {view === 'history' ? <History /> : <RecurringList />}
    </div>
  );
}

type Filter = 'all' | 'expense' | 'income' | 'goal' | 'debt' | `cat:${string}`;

function History() {
  const { data, today, openLog } = useApp();
  const [month, setMonth] = useState(monthOf(today));
  const [filter, setFilter] = useState<Filter>('all');
  const cats = new Map(data.categories.map((c) => [c.id, c]));
  const goals = new Map(data.goals.map((g) => [g.id, g]));
  const debts = new Map(data.debts.map((d) => [d.id, d]));
  const t = monthTotals(data, month);

  const list = data.transactions
    .filter((x) => x.date.startsWith(month))
    .filter((x) => filter === 'all' || x.kind === filter || (filter.startsWith('cat:') && x.categoryId === filter.slice(4)))
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
  const byDay = new Map<string, Transaction[]>();
  for (const x of list) byDay.set(x.date, [...(byDay.get(x.date) ?? []), x]);

  const describe = (x: Transaction) => {
    if (x.kind === 'expense') {
      const c = cats.get(x.categoryId ?? '');
      return { icon: c?.icon ?? '•', title: x.note || c?.name || 'Expense', sub: c?.name ?? '', sign: '−', tone: '' };
    }
    if (x.kind === 'income') return { icon: '💵', title: x.note || 'Income', sub: 'Income', sign: '+', tone: 'text-ok' };
    if (x.kind === 'goal') {
      const g = goals.get(x.goalId ?? '');
      return { icon: g?.icon ?? '📦', title: x.note || g?.name || 'Savings', sub: `Savings · ${g?.name ?? ''}`, sign: x.amount < 0 ? '−' : '→', tone: 'text-gold' };
    }
    const d = debts.get(x.debtId ?? '');
    return { icon: d?.icon ?? '💳', title: x.note || d?.name || 'Debt payment', sub: `Debt · ${d?.name ?? ''}`, sign: '→', tone: 'text-xp' };
  };

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'expense', label: 'Spending' },
    { value: 'income', label: 'Income' },
    { value: 'goal', label: 'Savings' },
    { value: 'debt', label: 'Debt' },
    ...data.categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order).map((c) => ({ value: `cat:${c.id}` as Filter, label: `${c.icon} ${c.name}` })),
  ];

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className="grid h-10 w-10 place-items-center rounded-full bg-surface-2" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <div className="text-center">
          <div className="font-semibold">{fmtMonth(month)}</div>
          <div className="font-mono text-[11px] text-muted tabular">
            in {money(t.income, { whole: true })} · out {money(t.spent, { whole: true })} · saved {money(t.saved, { whole: true })} · debt {money(t.debtPaid, { whole: true })}
          </div>
        </div>
        <button type="button" aria-label="Next month" disabled={month >= monthOf(today)} className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 disabled:opacity-30" onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={cx('shrink-0 rounded-full border px-3 py-1.5 text-xs', filter === f.value ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted')}
          >
            {f.label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="mt-6">
          <Empty icon="🗒️" title="Nothing logged here" body="Tap + to log your first entry." />
        </div>
      ) : (
        [...byDay.entries()].map(([day, items]) => (
          <div key={day} className="mt-4">
            <div className="mb-1 flex justify-between px-1 text-xs text-muted">
              <span>{relativeDay(day, today)}</span>
              <span className="font-mono tabular">
                {money(items.filter((x) => x.kind === 'expense').reduce((a, x) => a + x.amount, 0))}
              </span>
            </div>
            <Card className="py-0">
              <div className="divide-y divide-line/60">
                {items.map((x) => {
                  const d = describe(x);
                  return (
                    <button key={x.id} type="button" onClick={() => openLog({ edit: x })} className="flex w-full items-center gap-3 py-2.5 text-left active:opacity-70">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2">{d.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{d.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {d.sub}
                          {x.source === 'recurring' && ' · auto'}
                          {x.loggedOn !== x.date && x.source === 'manual' && ` · logged ${fmtShort(x.loggedOn)}`}
                        </span>
                      </span>
                      <span className={cx('font-mono text-[15px] tabular', d.tone)}>
                        {d.sign}
                        {money(Math.abs(x.amount))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        ))
      )}
    </div>
  );
}

function RecurringList() {
  const { data, today, open, close } = useApp();
  const groups: { kind: string; label: string }[] = [
    { kind: 'income', label: 'Income' },
    { kind: 'expense', label: 'Bills' },
    { kind: 'goal', label: 'Savings transfers' },
    { kind: 'debt', label: 'Debt payments' },
  ];
  return (
    <div className="mt-4 space-y-4">
      <Button className="w-full" onClick={() => open(<RecurringEditor onClose={close} />)}>
        + New recurring
      </Button>
      {data.recurring.length === 0 && <Empty icon="🔁" title="No recurring items" body="Add your paycheck and fixed bills so they post themselves." />}
      {groups.map((g) => {
        const items = data.recurring.filter((r) => r.kind === g.kind);
        if (!items.length) return null;
        return (
          <div key={g.kind}>
            <div className="mb-1 px-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted">{g.label}</div>
            <Card className="py-0">
              <div className="divide-y divide-line/60">
                {items.map((r) => {
                  const next = r.active ? nextOccurrence(r, today) : undefined;
                  const broken = !recurringTargetValid(data, r);
                  return (
                    <button key={r.id} type="button" onClick={() => open(<RecurringEditor rec={r} onClose={close} />)} className={cx('flex w-full items-center gap-3 py-3 text-left active:opacity-70', !r.active && 'opacity-50')}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{r.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {scheduleLabel(r.schedule)}
                          {next && ` · next ${fmtShort(next)}`}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className={cx('font-mono tabular', r.kind === 'income' && 'text-ok')}>{money(r.amount)}</span>
                        {broken ? <Pill tone="danger">fix target</Pill> : !r.active ? <Pill>paused</Pill> : r.autoPost ? <Pill tone="accent">auto</Pill> : <Pill tone="warn">manual</Pill>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        );
      })}
    </div>
  );
}
