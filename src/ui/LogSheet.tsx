import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Transaction, TxKind } from '../domain/types';
import { addDays, monthOf, relativeDay } from '../domain/dates';
import { centsToInput, money, parseMoney } from '../domain/money';
import { categoryStatuses } from '../domain/budget';
import { uid } from '../domain/ids';
import { useApp, type LogPrefill } from './context';
import { Button, Confirm, Segmented, Sheet, cx, inputCls } from './kit';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

function pressKey(prev: string, k: string): string {
  if (k === '⌫') return prev.slice(0, -1);
  if (k === '.') return prev.includes('.') ? prev : (prev || '0') + '.';
  const next = prev === '0' ? k : prev + k;
  const [i, f] = next.split('.');
  if ((f && f.length > 2) || i.length > 7) return prev;
  return next;
}

/**
 * Fast entry: type an amount, tap a category → saved. (+ button, amount, category = done.)
 * Repeats of frequent purchases are a single tap.
 */
export function LogSheet({ prefill = {}, onClose }: { prefill?: LogPrefill; onClose: () => void }) {
  const { data, dispatch, today, toast, game, gameOn, open, close } = useApp();
  const editing = prefill.edit;
  const [kind, setKind] = useState<TxKind>(editing?.kind ?? prefill.kind ?? 'expense');
  const [amt, setAmt] = useState(centsToInput(Math.abs(editing?.amount ?? prefill.amount ?? 0)));
  const [note, setNote] = useState(editing?.note ?? prefill.note ?? '');
  const [showNote, setShowNote] = useState(!!(editing?.note || prefill.note));
  const [date, setDate] = useState(editing?.date ?? prefill.date ?? today);
  const [withdraw, setWithdraw] = useState((editing?.amount ?? 0) < 0);
  const [selected, setSelected] = useState<string | undefined>(
    editing?.categoryId ?? editing?.goalId ?? editing?.debtId ?? prefill.categoryId ?? prefill.goalId ?? prefill.debtId,
  );
  const [shake, setShake] = useState(0);
  const cents = parseMoney(amt) ?? 0;

  const press = useCallback((k: string) => setAmt((p) => pressKey(p, k)), []);

  // Physical keyboard support (desktop / tablets).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (/^[0-9.]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const statuses = useMemo(() => categoryStatuses(data, monthOf(date)), [data, date]);
  // Day-to-day categories first: that's what gets logged by hand. Bills mostly post themselves.
  const categories = statuses.filter((s) => !s.category.archived).sort((a, b) => Number(a.category.fixed) - Number(b.category.fixed));
  const crates = game.crates;
  const bosses = game.bosses.filter((b) => !b.defeated || b.debt.id === selected);

  const repeats = useMemo(() => {
    if (editing || kind !== 'expense') return [];
    const since = addDays(today, -60);
    const counts = new Map<string, { n: number; categoryId: string; amount: number; note?: string }>();
    for (const t of data.transactions) {
      if (t.source !== 'manual' || t.kind !== 'expense' || t.date < since || !t.categoryId) continue;
      const cat = data.categories.find((c) => c.id === t.categoryId);
      if (!cat || cat.archived) continue;
      const key = `${t.categoryId}|${t.amount}|${t.note ?? ''}`;
      const cur = counts.get(key);
      counts.set(key, { n: (cur?.n ?? 0) + 1, categoryId: t.categoryId, amount: t.amount, note: t.note });
    }
    return [...counts.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3);
  }, [data, today, editing, kind]);

  const save = (targetId?: string, override?: { amount: number; note?: string; kind?: TxKind }) => {
    const k = override?.kind ?? kind;
    const amount = override?.amount ?? cents;
    if (amount <= 0) {
      setShake((x) => x + 1);
      return;
    }
    const tid = targetId ?? selected;
    if (k !== 'income' && !tid) {
      toast({ tone: 'warn', title: k === 'expense' ? 'Pick a category' : k === 'goal' ? 'Pick a savings goal' : 'Pick a debt' });
      return;
    }
    const n = (override ? override.note : note.trim()) || undefined;
    const base: Pick<Transaction, 'id' | 'loggedOn' | 'createdAt' | 'source' | 'recurringId' | 'occurrence'> = editing ?? {
      id: uid('t_'),
      loggedOn: today,
      createdAt: new Date().toISOString(),
      source: 'manual',
      recurringId: prefill.recurringId,
      occurrence: prefill.occurrence,
    };
    const tx: Transaction = {
      ...base,
      kind: k,
      amount: k === 'goal' && withdraw ? -amount : amount,
      date: override ? today : date,
      note: n,
      categoryId: k === 'expense' ? tid : undefined,
      goalId: k === 'goal' ? tid : undefined,
      debtId: k === 'debt' ? tid : undefined,
    };
    dispatch({ type: editing ? 'tx/update' : 'tx/add', tx });

    // Honest feedback: always show the real numbers.
    if (k === 'expense') {
      const st = statuses.find((s) => s.category.id === tid);
      if (st) {
        const left = st.remaining - amount + (editing && editing.categoryId === tid ? editing.amount : 0);
        toast({
          tone: left < 0 ? 'danger' : 'accent',
          badge: money(amount),
          title: `${editing ? 'Updated' : 'Logged'} · ${st.category.name}`,
          detail: left < 0 ? `${money(-left)} over this month` : `${money(left)} left this month`,
        });
      }
    } else if (k === 'income') {
      toast({ tone: 'ok', badge: money(amount), title: editing ? 'Income updated' : 'Income logged' });
    } else if (k === 'goal') {
      const c = crates.find((x) => x.goal.id === tid);
      toast({ tone: 'gold', badge: money(withdraw ? -amount : amount, { signed: true }), title: c ? `${c.goal.name}` : 'Savings', detail: c ? `${money(c.saved + (withdraw ? -amount : amount) - (editing?.amount ?? 0))} of ${money(c.goal.target)}` : undefined });
    } else if (k === 'debt' && !gameOn) {
      toast({ tone: 'accent', badge: money(amount), title: 'Payment logged' });
    }
    onClose();
  };

  const kindOptions = [
    { value: 'expense' as const, label: 'Spend' },
    { value: 'income' as const, label: 'Income' },
    { value: 'goal' as const, label: 'Save' },
    { value: 'debt' as const, label: 'Debt' },
  ];

  const chip = (id: string, icon: string, name: string, sub: string, subTone?: string) => (
    <button
      key={id}
      type="button"
      onClick={() => (editing ? setSelected(id) : save(id))}
      className={cx(
        'flex min-h-14 flex-col items-start justify-center rounded-xl border px-2.5 py-2 text-left transition active:scale-95',
        selected === id ? 'border-accent bg-accent/15' : 'border-line bg-surface-2',
      )}
    >
      <span className="flex w-full items-center gap-1.5 text-[13px] font-medium leading-tight">
        <span>{icon}</span>
        <span className="truncate">{name}</span>
      </span>
      <span className={cx('mt-0.5 font-mono text-[10px] tabular', subTone ?? 'text-muted')}>{sub}</span>
    </button>
  );

  return (
    <Sheet
      title={editing ? 'Edit entry' : 'Log it'}
      onClose={onClose}
      footer={
        editing ? (
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button
              variant="danger"
              onClick={() =>
                open(
                  <Confirm
                    title="Delete this entry?"
                    body="Anything it earned in the game is recalculated."
                    confirmLabel="Delete"
                    danger
                    onClose={close}
                    onConfirm={() => {
                      dispatch({ type: 'tx/delete', id: editing.id });
                      onClose();
                    }}
                  />,
                )
              }
            >
              Delete
            </Button>
            <Button onClick={() => save()}>Save changes</Button>
          </div>
        ) : kind === 'income' || selected ? (
          <Button className="w-full" onClick={() => save()}>
            {kind === 'income' ? 'Log income' : 'Log it'}
          </Button>
        ) : undefined
      }
    >
      <Segmented options={kindOptions} value={kind} onChange={(v) => { setKind(v); setSelected(undefined); }} />

      <div key={shake} className={cx('mt-4 text-center', shake > 0 && 'anim-shake')}>
        <div className={cx('font-mono text-5xl font-bold tabular tracking-tight', cents ? 'text-ink' : 'text-muted/50')}>
          {kind === 'goal' && withdraw ? '−' : ''}${amt || '0'}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <label className="relative">
          <span className="rounded-full bg-surface-2 px-3 py-1.5 text-xs text-ink">📅 {relativeDay(date, today)}</span>
          <input
            type="date"
            aria-label="Date"
            className="absolute inset-0 opacity-0"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
        {!showNote ? (
          <button type="button" className="rounded-full bg-surface-2 px-3 py-1.5 text-xs" onClick={() => setShowNote(true)}>
            ✏️ Add note
          </button>
        ) : null}
        {kind === 'goal' && (
          <button type="button" onClick={() => setWithdraw(!withdraw)} className={cx('rounded-full px-3 py-1.5 text-xs', withdraw ? 'bg-danger/20 text-danger' : 'bg-surface-2')}>
            {withdraw ? '↩ Withdrawal' : '↪ Deposit'}
          </button>
        )}
      </div>
      {showNote && (
        <input className={cx(inputCls, 'mt-2 text-sm')} placeholder="Note (optional)" value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} />
      )}

      {repeats.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-[11px] text-muted">One-tap repeat</div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {repeats.map((r) => {
              const c = data.categories.find((x) => x.id === r.categoryId)!;
              return (
                <button
                  key={`${r.categoryId}${r.amount}${r.note}`}
                  type="button"
                  onClick={() => save(r.categoryId, { amount: r.amount, note: r.note, kind: 'expense' })}
                  className="shrink-0 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs active:scale-95"
                >
                  {c.icon} {money(r.amount)} {r.note ?? c.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="h-12 rounded-xl bg-surface-2 font-mono text-xl font-semibold active:scale-95 active:bg-line"
            aria-label={k === '⌫' ? 'Backspace' : k}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="mt-3 text-[11px] text-muted">
        {editing ? 'Target' : kind === 'income' ? '' : 'Tap to log'}
      </div>
      {kind === 'expense' && (
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {categories.map((s) =>
            chip(s.category.id, s.category.icon, s.category.name, s.over ? `${money(-s.remaining, { whole: true })} over` : `${money(s.remaining, { whole: true })} left`, s.over ? 'text-danger' : undefined),
          )}
        </div>
      )}
      {kind === 'goal' && (
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          {crates.length ? crates.map((c) => chip(c.goal.id, c.goal.icon, c.goal.name, `${money(c.saved, { whole: true })} / ${money(c.goal.target, { whole: true })}`)) : <div className="col-span-2 text-sm text-muted">No savings goals yet. Add one from the {gameOn ? 'Missions' : 'Goals'} tab.</div>}
        </div>
      )}
      {kind === 'debt' && (
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          {bosses.length ? bosses.map((b) => chip(b.debt.id, b.debt.icon, b.debt.name, `${money(b.hp, { whole: true })} left`)) : <div className="col-span-2 text-sm text-muted">No open debts. Add one from the {gameOn ? 'Missions' : 'Goals'} tab.</div>}
        </div>
      )}
    </Sheet>
  );
}
