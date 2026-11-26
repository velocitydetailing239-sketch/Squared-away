import { useState } from 'react';
import type { Category, Debt, Goal, Recurring, Schedule, TxKind } from '../domain/types';
import { dayOfMonth, fmtShort } from '../domain/dates';
import { money } from '../domain/money';
import { planSummary } from '../domain/budget';
import { scheduleLabel, nextOccurrence } from '../domain/recurring';
import { uid } from '../domain/ids';
import { useApp } from './context';
import { Button, Confirm, EmojiPicker, Field, Label, MoneyInput, NumberInput, Segmented, Select, Sheet, TextInput, Toggle, cx, inputCls } from './kit';

/* ---------- Budget plan ---------- */

export function BudgetEditor({ onClose }: { onClose: () => void }) {
  const { data, dispatch, open, close } = useApp();
  const plan = planSummary(data);
  const cats = [...data.categories].filter((c) => !c.archived).sort((a, b) => a.order - b.order);
  return (
    <Sheet title="Monthly plan" onClose={onClose} tall>
      <Field label="Monthly take-home pay">
        <MoneyInput value={data.settings.monthlyIncome} onChange={(c) => dispatch({ type: 'settings', patch: { monthlyIncome: c } })} />
      </Field>
      <div className="mt-3 rounded-xl bg-surface-2 p-3 font-mono text-[13px] tabular">
        <div className="flex justify-between"><span>Income</span><span>{money(plan.income)}</span></div>
        <div className="flex justify-between text-muted"><span>Category limits</span><span>−{money(plan.categories)}</span></div>
        <div className="flex justify-between text-muted"><span>Planned savings (recurring)</span><span>−{money(plan.savingsPlanned)}</span></div>
        <div className="flex justify-between text-muted"><span>Debt minimums</span><span>−{money(plan.debtMinimums)}</span></div>
        <div className={cx('mt-1 flex justify-between border-t border-line pt-1 font-bold', plan.unassigned < 0 ? 'text-danger' : 'text-ok')}>
          <span>{plan.unassigned < 0 ? 'Over-planned' : 'Left to assign'}</span>
          <span>{money(Math.abs(plan.unassigned))}</span>
        </div>
      </div>
      <Label className="mb-1 mt-5">Categories · monthly limits</Label>
      <div className="divide-y divide-line">
        {cats.map((c, i) => (
          <div key={c.id} className="flex items-center gap-2 py-2">
            <div className="flex flex-col">
              <button type="button" aria-label="Move up" disabled={i === 0} className="px-1 text-xs text-muted disabled:opacity-20" onClick={() => dispatch({ type: 'cat/move', id: c.id, dir: -1 })}>▲</button>
              <button type="button" aria-label="Move down" disabled={i === cats.length - 1} className="px-1 text-xs text-muted disabled:opacity-20" onClick={() => dispatch({ type: 'cat/move', id: c.id, dir: 1 })}>▼</button>
            </div>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(<CategoryEditor cat={c} onClose={close} />)}>
              <div className="truncate text-[15px]">{c.icon} {c.name}</div>
              <div className="text-[11px] text-muted">{c.fixed ? 'Fixed bill' : 'Day-to-day'} · {c.essential ? 'need' : 'want'} · edit ›</div>
            </button>
            <div className="w-28">
              <MoneyInput value={c.limit} onChange={(limit) => dispatch({ type: 'cat/upsert', cat: { ...c, limit } })} />
            </div>
          </div>
        ))}
      </div>
      <Button variant="ghost" className="mt-3 w-full" onClick={() => open(<CategoryEditor onClose={close} />)}>
        + Add category
      </Button>
      <p className="mt-3 text-xs text-muted">Limit changes apply to the current month. Finished months keep the limits they closed with.</p>
    </Sheet>
  );
}

export function CategoryEditor({ cat, onClose }: { cat?: Category; onClose: () => void }) {
  const { data, dispatch, open, close } = useApp();
  const [c, setC] = useState<Category>(
    cat ?? { id: uid('c_'), name: '', icon: '🧾', limit: 0, fixed: false, essential: true, order: data.categories.length },
  );
  const used = cat && data.transactions.some((t) => t.categoryId === cat.id);
  const save = () => {
    if (!c.name.trim()) return;
    dispatch({ type: 'cat/upsert', cat: { ...c, name: c.name.trim() } });
    onClose();
  };
  return (
    <Sheet title={cat ? 'Edit category' : 'New category'} onClose={onClose} footer={<Button className="w-full" onClick={save} disabled={!c.name.trim()}>Save</Button>}>
      <div className="space-y-4">
        <Field label="Name"><TextInput value={c.name} onChange={(name) => setC({ ...c, name })} placeholder="e.g. Coffee" autoFocus={!cat} /></Field>
        <Field label="Monthly limit"><MoneyInput value={c.limit} onChange={(limit) => setC({ ...c, limit })} /></Field>
        <Field label="Type">
          <Segmented options={[{ value: 'flex', label: 'Day-to-day' }, { value: 'fixed', label: 'Fixed bill' }]} value={c.fixed ? 'fixed' : 'flex'} onChange={(v) => setC({ ...c, fixed: v === 'fixed' })} />
        </Field>
        <div className="-mt-2 text-xs text-muted">Fixed bills (rent, phone) are left out of safe-to-spend and weekly pace.</div>
        <Toggle checked={!c.essential} onChange={(v) => setC({ ...c, essential: !v })} label="This is a “want”" hint="Wants (dining out, fun) are what daily missions ask you to skip." />
        <Field label="Icon"><EmojiPicker value={c.icon} onChange={(icon) => setC({ ...c, icon })} /></Field>
        {cat && (
          <Button
            variant="danger"
            className="w-full"
            onClick={() =>
              open(
                <Confirm
                  title={used ? 'Archive category?' : 'Delete category?'}
                  body={used ? 'It has history, so it will be archived: past entries stay, and it disappears from the plan. Recurring items using it are paused.' : 'This category has no entries and will be removed.'}
                  confirmLabel={used ? 'Archive' : 'Delete'}
                  danger
                  onClose={close}
                  onConfirm={() => {
                    dispatch({ type: 'cat/remove', id: cat.id });
                    onClose();
                  }}
                />,
              )
            }
          >
            {used ? 'Archive category' : 'Delete category'}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- Recurring ---------- */

type Freq = Schedule['freq'];

export function RecurringEditor({ rec, onClose }: { rec?: Recurring; onClose: () => void }) {
  const { data, dispatch, today, open, close } = useApp();
  const firstCat = data.categories.find((c) => !c.archived)?.id;
  const [r, setR] = useState<Recurring>(
    rec ?? {
      id: uid('r_'), name: '', kind: 'expense', amount: 0, categoryId: firstCat,
      schedule: { freq: 'monthly', day: dayOfMonth(today) }, startDate: today, autoPost: true, skipped: [], active: true,
    },
  );
  const setFreq = (f: Freq) => {
    const day = dayOfMonth(today);
    const s: Schedule =
      f === 'monthly' ? { freq: 'monthly', day } : f === 'semimonthly' ? { freq: 'semimonthly', days: [1, 15] } : { freq: f, anchor: today };
    setR({ ...r, schedule: s });
  };
  const targetOk =
    r.kind === 'income' || (r.kind === 'expense' && r.categoryId) || (r.kind === 'goal' && r.goalId) || (r.kind === 'debt' && r.debtId);
  const valid = r.name.trim() && r.amount > 0 && targetOk;
  const save = () => {
    if (!valid) return;
    dispatch({ type: 'rec/upsert', rec: { ...r, name: r.name.trim() } });
    onClose();
  };
  const next = valid ? nextOccurrence(r, today) : undefined;
  const dayOpts = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  return (
    <Sheet title={rec ? 'Edit recurring' : 'New recurring'} onClose={onClose} tall footer={<Button className="w-full" onClick={save} disabled={!valid}>Save</Button>}>
      <div className="space-y-4">
        <Field label="Type">
          <Segmented<TxKind>
            options={[{ value: 'expense', label: 'Bill' }, { value: 'income', label: 'Income' }, { value: 'goal', label: 'Save' }, { value: 'debt', label: 'Debt' }]}
            value={r.kind}
            onChange={(kind) => setR({ ...r, kind, categoryId: kind === 'expense' ? r.categoryId ?? firstCat : undefined, goalId: kind === 'goal' ? data.goals[0]?.id : undefined, debtId: kind === 'debt' ? data.debts[0]?.id : undefined })}
          />
        </Field>
        <Field label="Name"><TextInput value={r.name} onChange={(name) => setR({ ...r, name })} placeholder="e.g. Rent, Paycheck" /></Field>
        <Field label="Amount" hint={!r.autoPost ? 'For bills that vary, this is the estimate; you confirm the real amount when it’s due.' : undefined}>
          <MoneyInput value={r.amount} onChange={(amount) => setR({ ...r, amount })} />
        </Field>
        {r.kind === 'expense' && (
          <Field label="Category">
            <Select value={r.categoryId ?? ''} onChange={(categoryId) => setR({ ...r, categoryId })} options={data.categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: `${c.icon} ${c.name}` }))} />
          </Field>
        )}
        {r.kind === 'goal' && (
          data.goals.length ? (
            <Field label="Savings goal"><Select value={r.goalId ?? ''} onChange={(goalId) => setR({ ...r, goalId })} options={data.goals.map((g) => ({ value: g.id, label: `${g.icon} ${g.name}` }))} /></Field>
          ) : <div className="text-sm text-warn">Add a savings goal first.</div>
        )}
        {r.kind === 'debt' && (
          data.debts.length ? (
            <Field label="Debt"><Select value={r.debtId ?? ''} onChange={(debtId) => setR({ ...r, debtId })} options={data.debts.map((d) => ({ value: d.id, label: `${d.icon} ${d.name}` }))} /></Field>
          ) : <div className="text-sm text-warn">Add a debt first.</div>
        )}
        <Field label="Repeats">
          <Select<Freq>
            value={r.schedule.freq}
            onChange={setFreq}
            options={[{ value: 'monthly', label: 'Monthly' }, { value: 'semimonthly', label: 'Twice a month' }, { value: 'biweekly', label: 'Every 2 weeks' }, { value: 'weekly', label: 'Weekly' }]}
          />
        </Field>
        {r.schedule.freq === 'monthly' && (
          <Field label="Day of month" hint="31 means the last day in shorter months.">
            <Select value={String(r.schedule.day)} onChange={(v) => setR({ ...r, schedule: { freq: 'monthly', day: Number(v) } })} options={dayOpts} />
          </Field>
        )}
        {r.schedule.freq === 'semimonthly' && (
          <div className="grid grid-cols-2 gap-2">
            {[0, 1].map((i) => (
              <Field key={i} label={i === 0 ? 'First day' : 'Second day'}>
                <Select
                  value={String((r.schedule as { days: [number, number] }).days[i])}
                  onChange={(v) => {
                    const days = [...(r.schedule as { days: [number, number] }).days] as [number, number];
                    days[i] = Number(v);
                    setR({ ...r, schedule: { freq: 'semimonthly', days } });
                  }}
                  options={dayOpts}
                />
              </Field>
            ))}
          </div>
        )}
        {(r.schedule.freq === 'weekly' || r.schedule.freq === 'biweekly') && (
          <Field label="Next date (sets the weekday)">
            <input type="date" className={inputCls} value={r.schedule.anchor} onChange={(e) => e.target.value && setR({ ...r, schedule: { freq: r.schedule.freq as 'weekly', anchor: e.target.value } })} />
          </Field>
        )}
        <Field label="Starts">
          <input type="date" className={inputCls} value={r.startDate} onChange={(e) => e.target.value && setR({ ...r, startDate: e.target.value, postedThrough: undefined })} />
        </Field>
        <Toggle checked={r.autoPost} onChange={(autoPost) => setR({ ...r, autoPost })} label="Post automatically" hint="Off = it shows up as “due” and you confirm the amount." />
        {rec && <Toggle checked={r.active} onChange={(active) => setR({ ...r, active })} label="Active" />}
        <div className="text-xs text-muted">
          {scheduleLabel(r.schedule)}
          {next ? ` · next ${fmtShort(next)}` : ''}
        </div>
        {rec && (
          <Button variant="danger" className="w-full" onClick={() => open(<Confirm title="Delete recurring item?" body="Entries it already posted stay in your history." confirmLabel="Delete" danger onClose={close} onConfirm={() => { dispatch({ type: 'rec/delete', id: rec.id }); onClose(); }} />)}>
            Delete
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- Goals ---------- */

export function GoalEditor({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const { dispatch, today, open, close, gameOn } = useApp();
  const [g, setG] = useState<Goal>(goal ?? { id: uid('g_'), name: '', icon: '🧰', target: 0, startingAmount: 0, createdOn: today });
  const valid = g.name.trim() && g.target > 0;
  return (
    <Sheet
      title={goal ? 'Edit goal' : gameOn ? 'New supply crate' : 'New savings goal'}
      onClose={onClose}
      footer={<Button className="w-full" disabled={!valid} onClick={() => { dispatch({ type: 'goal/upsert', goal: { ...g, name: g.name.trim() } }); onClose(); }}>Save</Button>}
    >
      <div className="space-y-4">
        <Field label="Name"><TextInput value={g.name} onChange={(name) => setG({ ...g, name })} placeholder="e.g. Emergency fund" autoFocus={!goal} /></Field>
        <Field label="Target amount"><MoneyInput value={g.target} onChange={(target) => setG({ ...g, target })} /></Field>
        <Field label="Already saved" hint="Counts toward the goal. Only new contributions earn XP.">
          <MoneyInput value={g.startingAmount} onChange={(startingAmount) => setG({ ...g, startingAmount })} />
        </Field>
        <Field label="Target date (optional)">
          <input type="date" className={inputCls} value={g.targetDate ?? ''} min={today} onChange={(e) => setG({ ...g, targetDate: e.target.value || undefined })} />
        </Field>
        <Field label="Icon"><EmojiPicker value={g.icon} onChange={(icon) => setG({ ...g, icon })} /></Field>
        {goal && (
          <Button variant="danger" className="w-full" onClick={() => open(<Confirm title="Delete this goal?" body="Its contributions and recurring transfers are deleted too. To keep the history, leave it in place." confirmLabel="Delete" danger onClose={close} onConfirm={() => { dispatch({ type: 'goal/delete', id: goal.id }); onClose(); }} />)}>
            Delete goal
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- Debts ---------- */

export function DebtEditor({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const { dispatch, today, open, close, gameOn } = useApp();
  const [d, setD] = useState<Debt>(debt ?? { id: uid('d_'), name: '', icon: '💳', originalBalance: 0, balance: 0, balanceAsOf: today, apr: 0, minPayment: 0 });
  const valid = d.name.trim() && d.balance >= 0 && (d.balance > 0 || !!debt);
  const save = () => {
    dispatch({ type: 'debt/upsert', debt: { ...d, name: d.name.trim(), originalBalance: Math.max(d.originalBalance, d.balance) } });
    onClose();
  };
  return (
    <Sheet title={debt ? 'Edit debt' : gameOn ? 'New target' : 'New debt'} onClose={onClose} tall footer={<Button className="w-full" disabled={!valid} onClick={save}>Save</Button>}>
      <div className="space-y-4">
        <Field label="Name"><TextInput value={d.name} onChange={(name) => setD({ ...d, name })} placeholder="e.g. Credit card" autoFocus={!debt} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Balance"><MoneyInput value={d.balance} onChange={(balance) => setD({ ...d, balance })} /></Field>
          <Field label="As of">
            <input type="date" className={inputCls} value={d.balanceAsOf} max={today} onChange={(e) => e.target.value && setD({ ...d, balanceAsOf: e.target.value })} />
          </Field>
        </div>
        <div className="-mt-2 text-xs text-muted">Payments dated on or after this day reduce the balance. To match a new statement, update both.</div>
        <Field label="Original balance (max HP)" hint="Optional. The highest it’s been, so the health bar shows how far you’ve come.">
          <MoneyInput value={d.originalBalance} onChange={(originalBalance) => setD({ ...d, originalBalance })} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="APR"><NumberInput value={d.apr} onChange={(apr) => setD({ ...d, apr })} min={0} max={100} suffix="%" /></Field>
          <Field label="Minimum / month"><MoneyInput value={d.minPayment} onChange={(minPayment) => setD({ ...d, minPayment })} /></Field>
        </div>
        <Field label="Icon"><EmojiPicker value={d.icon} onChange={(icon) => setD({ ...d, icon })} /></Field>
        {debt && (
          <Button variant="danger" className="w-full" onClick={() => open(<Confirm title="Delete this debt?" body="Its payments and recurring payments are deleted too." confirmLabel="Delete" danger onClose={close} onConfirm={() => { dispatch({ type: 'debt/delete', id: debt.id }); onClose(); }} />)}>
            Delete debt
          </Button>
        )}
      </div>
    </Sheet>
  );
}
