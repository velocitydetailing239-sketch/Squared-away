import { useEffect, useRef, useState, type ReactNode } from 'react';
import { centsToInput, parseMoney } from '../domain/money';
import type { Cents } from '../domain/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const cls = cx('rounded-2xl border border-line bg-surface p-4', onClick && 'w-full text-left active:scale-[0.99] transition', className);
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {children}
    </button>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export type Tone = 'accent' | 'danger' | 'warn' | 'ok' | 'xp' | 'hp' | 'gold' | 'muted';
const toneBg: Record<Tone, string> = {
  accent: 'bg-accent', danger: 'bg-danger', warn: 'bg-warn', ok: 'bg-ok', xp: 'bg-xp', hp: 'bg-hp', gold: 'bg-gold', muted: 'bg-muted',
};
export const toneText: Record<Tone, string> = {
  accent: 'text-accent', danger: 'text-danger', warn: 'text-warn', ok: 'text-ok', xp: 'text-xp', hp: 'text-hp', gold: 'text-gold', muted: 'text-muted',
};

export function Bar({ value, tone = 'accent', className, segmented }: { value: number; tone?: Tone; className?: string; segmented?: boolean }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1)) * 100;
  return (
    <div className={cx('relative h-2 overflow-hidden rounded-full bg-surface-2', className)}>
      <div className={cx('bar-fill h-full rounded-full', toneBg[tone])} style={{ width: `${pct}%` }} />
      {segmented && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 9%, var(--color-bg) 9% 10%)' }}
        />
      )}
    </div>
  );
}

/** Budget bar tone: green-ish until 85%, amber to 100%, red when over. */
export const budgetTone = (pct: number): Tone => (pct > 1 ? 'danger' : pct >= 0.85 ? 'warn' : 'accent');

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-muted', className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-end justify-between px-1">
      <Label>{children}</Label>
      {action}
    </div>
  );
}

type BtnVariant = 'primary' | 'ghost' | 'danger' | 'subtle';
export function Button({
  children, onClick, variant = 'primary', className, disabled, type = 'button', small,
}: { children: ReactNode; onClick?: () => void; variant?: BtnVariant; className?: string; disabled?: boolean; type?: 'button' | 'submit'; small?: boolean }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-accent text-accent-ink font-semibold',
    ghost: 'border border-line text-ink',
    danger: 'border border-danger/40 text-danger',
    subtle: 'bg-surface-2 text-ink',
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cx('rounded-xl transition active:scale-[0.97] disabled:opacity-40', small ? 'px-3 py-1.5 text-sm' : 'px-4 py-3', v[variant], className)}
    >
      {children}
    </button>
  );
}

export function LinkButton({ children, onClick, className }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cx('text-sm font-medium text-accent active:opacity-60', className)}>
      {children}
    </button>
  );
}

export function Pill({ children, tone = 'muted', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider', toneText[tone], className)}>
      {children}
    </span>
  );
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('flex rounded-xl bg-surface-2 p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('flex-1 rounded-lg px-2 py-2 text-sm transition', o.value === value ? 'bg-surface text-ink shadow font-semibold' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center gap-3 py-2 text-left">
      <div className="flex-1">
        <div className="text-[15px]">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-surface-2 border border-line')}>
        <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-ink shadow transition-all', checked ? 'left-[22px] bg-accent-ink' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1 text-xs font-medium text-muted">{label}</div>
      {children}
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-ink placeholder:text-muted/60 outline-none focus:border-accent';

export function TextInput(props: { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; autoFocus?: boolean }) {
  return (
    <input
      className={inputCls}
      value={props.value}
      placeholder={props.placeholder}
      maxLength={props.maxLength ?? 60}
      autoFocus={props.autoFocus}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

/** Dollar input that stores cents. */
export function MoneyInput({ value, onChange, placeholder = '0.00', allowZero = true }: { value: Cents; onChange: (c: Cents) => void; placeholder?: string; allowZero?: boolean }) {
  const [text, setText] = useState(centsToInput(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setText(centsToInput(value));
      last.current = value;
    }
  }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
      <input
        className={cx(inputCls, 'pl-7 tabular')}
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9.]/g, '');
          if (!/^\d*\.?\d{0,2}$/.test(t)) return;
          setText(t);
          const c = parseMoney(t) ?? 0;
          if (c > 0 || allowZero) {
            last.current = c;
            onChange(c);
          }
        }}
      />
    </div>
  );
}

export function NumberInput({ value, onChange, step = 1, min, max, suffix }: { value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  const [text, setText] = useState(String(value));
  return (
    <div className="relative">
      <input
        className={cx(inputCls, 'tabular', suffix && 'pr-10')}
        inputMode="decimal"
        value={text}
        step={step}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (Number.isFinite(n) && (min === undefined || n >= min) && (max === undefined || n <= max)) onChange(n);
        }}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">{suffix}</span>}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <select className={cx(inputCls, 'appearance-none')} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-6 text-center">
      <div className="text-3xl">{icon}</div>
      <div className="mt-2 font-semibold">{title}</div>
      {body && <div className="mt-1 text-sm text-muted">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Row({ left, title, sub, right, onClick }: { left?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      {left && <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-lg">{left}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px]">{title}</div>
        {sub && <div className="truncate text-xs text-muted">{sub}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </>
  );
  const cls = 'flex w-full items-center gap-3 py-2.5 text-left';
  return onClick ? (
    <button type="button" className={cx(cls, 'active:opacity-70')} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Stat({ label, value, tone, sub }: { label: string; value: ReactNode; tone?: Tone; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <Label className="text-[10px]">{label}</Label>
      <div className={cx('mt-1 font-mono text-lg font-semibold tabular', tone && toneText[tone])}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

/** Bottom sheet. Closes on backdrop tap or Escape. */
export function Sheet({ title, onClose, children, footer, tall }: { title?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; tall?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true">
      <div className="anim-fade absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={cx('anim-sheet safe-bottom relative flex w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-surface', tall ? 'h-[94dvh]' : 'max-h-[94dvh]')}>
        <div className="flex items-center gap-3 px-4 pb-2 pt-3">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
          <div className="min-w-0 flex-1 truncate pt-2 text-lg font-semibold">{title}</div>
          <button type="button" onClick={onClose} aria-label="Close" className="mt-1 grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-muted active:scale-95">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ title, body, confirmLabel, danger, onConfirm, onClose }: { title: string; body: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="text-sm text-muted">{body}</div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}

export const EMOJI_PICKS = ['🏠', '💡', '📶', '🛡️', '📺', '🛒', '⛽', '🍔', '☕', '🎮', '🛍️', '💪', '🐶', '👶', '🚗', '🏥', '🎁', '✈️', '📚', '🍺', '💈', '🧾', '💳', '🧰', '📱', '🛻', '🏍️', '💍', '🎓', '🏖️'];

export function EmojiPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {EMOJI_PICKS.map((e) => (
        <button
          key={e}
          type="button"
          onClick={() => onChange(e)}
          className={cx('grid h-10 w-10 place-items-center rounded-xl text-xl', value === e ? 'bg-accent/25 ring-2 ring-accent' : 'bg-surface-2')}
        >
          {e}
        </button>
      ))}
    </div>
  );
}
