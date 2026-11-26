import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from './state/store';
import { deriveGame } from './game/derive';
import { addDays, monthOf } from './domain/dates';
import { categoryStatuses, safeToSpend } from './domain/budget';
import { money } from './domain/money';
import { L } from './game/lexicon';
import { regenAmount } from './game/rules';
import { UiCtx, type LogPrefill, type Tab, type ToastInput, type Ui } from './ui/context';
import { DefeatScreen, LevelUp, Toaster, eventToast, type ToastItem } from './ui/feedback';
import { LogSheet } from './ui/LogSheet';
import { Icon } from './ui/art';
import { cx } from './ui/kit';
import { Hud, PlainHeader } from './ui/Hud';
import { Home } from './ui/screens/Home';
import { LogScreen } from './ui/screens/LogScreen';
import { Missions } from './ui/screens/Missions';
import { Operator } from './ui/screens/Operator';
import { Settings } from './ui/screens/Settings';
import { MonthReport } from './ui/screens/MonthReport';

const THEME_COLORS: Record<string, string> = {
  night: '#0b0f0c', woodland: '#0e120c', desert: '#15110c', 'dress-blues': '#090d16', arctic: '#0b1114', ember: '#120b0a',
};

export default function App() {
  const { data, dispatch, today, saveError } = useStore();
  const gameOn = data.settings.gameEnabled;

  // The game is derived from the financial record. Recompute only when the record changes
  // (not when pop-ups are marked seen).
  const game = useMemo(
    () => deriveGame(data, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.transactions, data.categories, data.goals, data.debts, data.checkIns, data.closedMonths, data.settings.weekStartsOn, data.settings.monthlyIncome, data.campaignStart, today],
  );

  const [tab, setTabState] = useState<Tab>(() => {
    const h = window.location.hash.replace('#/', '') as Tab;
    return ['home', 'log', 'quests', 'character', 'settings'].includes(h) ? h : 'home';
  });
  const [logView, setLogView] = useState<'history' | 'recurring'>('history');
  const [sheets, setSheets] = useState<{ key: number; node: ReactNode }[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [defeat, setDefeat] = useState<string | null>(null);
  const keyRef = useRef(0);

  const setTab = useCallback((t: Tab, opts?: { logView?: 'history' | 'recurring' }) => {
    setTabState(t);
    if (opts?.logView) setLogView(opts.logView);
    window.history.replaceState(null, '', `#/${t}`);
    window.scrollTo({ top: 0 });
  }, []);
  const open = useCallback((node: ReactNode) => setSheets((s) => [...s, { key: ++keyRef.current, node }]), []);
  const close = useCallback(() => setSheets((s) => s.slice(0, -1)), []);
  const toast = useCallback((t: ToastInput) => setToasts((s) => [...s.slice(-5), { ...t, id: ++keyRef.current }]), []);
  const dismiss = useCallback((id: number) => setToasts((s) => s.filter((t) => t.id !== id)), []);
  const openLog = useCallback((prefill?: LogPrefill) => open(<LogSheet prefill={prefill} onClose={close} />), [open, close]);

  // Theme on <html> so the page background and status bar match.
  const theme = gameOn ? data.settings.theme : 'night';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme] ?? '#0b0f0c');
  }, [theme]);

  // Event feed: show new game events once (XP, HP, commendations, promotions, defeats).
  const recoveryHint = useMemo(() => {
    const s = safeToSpend(data, today);
    const anyOver = categoryStatuses(data, monthOf(today)).some((c) => c.over);
    return `Recover: report in & stay under ${money(Math.max(0, s.amount))} today (+${regenAmount(game.hp, anyOver)} HP/day)`;
  }, [data, today, game.hp]);
  useEffect(() => {
    const seen = new Set(data.game.seenEventIds);
    const fresh = game.events.filter((e) => !seen.has(e.id));
    if (!fresh.length) return;
    if (gameOn) {
      const cutoff = addDays(today, -7);
      const recent = fresh.filter((e) => e.date >= cutoff);
      const lvl = recent.filter((e) => e.type === 'level').pop();
      if (lvl?.level) setLevelUp(lvl.level);
      const def = recent.find((e) => e.type === 'boss-defeated');
      if (def?.ref) setDefeat(def.ref);
      const items = recent.map((e) => eventToast(e, recoveryHint)).filter((t): t is ToastInput => !!t);
      const shown = items.slice(-4);
      shown.forEach((t, i) => window.setTimeout(() => toast(t), i * 260));
      if (items.length > shown.length) {
        window.setTimeout(() => toast({ tone: 'muted', title: `+${items.length - shown.length} more in your ${L.xpLog}` }), shown.length * 260);
      }
    }
    dispatch({ type: 'game/seen', ids: fresh.map((e) => e.id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.events]);

  // Unseen month report (month rollover).
  const pendingReport = Object.values(data.closedMonths).find((m) => !m.seen);

  const ui: Ui = {
    game, gameOn, tab, setTab, logView, open, close, toast, openLog,
    showDefeat: (id) => setDefeat(id),
  };

  const labels = gameOn ? L.nav : L.plain.nav;
  const tabs: { id: Tab; icon: 'home' | 'log' | 'quests' | 'character' | 'settings' }[] = [
    { id: 'home', icon: 'home' }, { id: 'log', icon: 'log' }, { id: 'quests', icon: 'quests' }, { id: 'character', icon: 'character' }, { id: 'settings', icon: 'settings' },
  ];
  const defeatedBoss = defeat ? game.bosses.find((b) => b.debt.id === defeat) : undefined;

  return (
    <UiCtx.Provider value={ui}>
      <div className="mx-auto min-h-dvh max-w-md">
        {gameOn ? <Hud /> : <PlainHeader />}
        {saveError && (
          <div className="mx-4 mt-2 rounded-xl border border-danger/40 bg-danger/10 p-2 text-xs text-danger">
            Couldn’t save to this device: {saveError}. Export a backup from Settings.
          </div>
        )}
        <main className="scroll-pad">
          {tab === 'home' && <Home />}
          {tab === 'log' && <LogScreen view={logView} setView={setLogView} />}
          {tab === 'quests' && <Missions />}
          {tab === 'character' && <Operator />}
          {tab === 'settings' && <Settings />}
        </main>

        <button
          type="button"
          aria-label="Log a transaction"
          onClick={() => openLog()}
          className="fab-pos fab-right fixed z-30 grid h-16 w-16 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_24px_rgba(0,0,0,.45)] transition active:scale-90"
        >
          <Icon name="plus" className="h-8 w-8" />
        </button>

        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={cx('flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] transition', tab === t.id ? 'text-accent' : 'text-muted')}
              >
                <Icon name={t.icon} className="h-6 w-6" />
                <span className={cx(tab === t.id && 'font-semibold')}>{labels[t.id]}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      {sheets.map((s) => (
        <div key={s.key}>{s.node}</div>
      ))}
      {pendingReport && sheets.length === 0 && (
        <MonthReport month={pendingReport.month} onClose={() => dispatch({ type: 'month/seen', month: pendingReport.month })} rollover />
      )}
      <Toaster items={toasts} dismiss={dismiss} />
      {levelUp && gameOn && !defeatedBoss && <LevelUp level={levelUp} onDone={() => setLevelUp(null)} />}
      {defeatedBoss && gameOn && <DefeatScreen boss={defeatedBoss} onClose={() => setDefeat(null)} />}
    </UiCtx.Provider>
  );
}
