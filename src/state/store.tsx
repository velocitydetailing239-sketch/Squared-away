import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import type { AppData, ISODate } from '../domain/types';
import { todayISO } from '../domain/dates';
import { storage } from '../storage/storage';
import { reducer, reconcile, type Action } from './reducer';
import { createSampleData } from './seed';

type Store = { data: AppData; dispatch: (a: Action) => void; today: ISODate; saveError: string | null };
const StoreCtx = createContext<Store | null>(null);

type Internal = { type: 'init'; data: AppData } | Action;

function rootReducer(state: AppData | null, action: Internal): AppData | null {
  if (action.type === 'init') return action.data;
  return state ? reducer(state, action) : state;
}

/** Re-renders when the calendar day changes (checks every 30s and when the app regains focus). */
function useToday(): ISODate {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const check = () => setToday((prev) => (prev === todayISO() ? prev : todayISO()));
    const id = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  return today;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatchRaw] = useReducer(rootReducer, null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const today = useToday();
  const loaded = useRef(false);
  const latest = useRef<AppData | null>(null);
  latest.current = data;

  // Load once. First launch seeds sample data so there's something to explore.
  useEffect(() => {
    const now = todayISO();
    storage
      .load()
      .then((d) => dispatchRaw({ type: 'init', data: reconcile(d ?? createSampleData(now), now, new Date().toISOString()) }))
      .catch(() => dispatchRaw({ type: 'init', data: createSampleData(now) }))
      .finally(() => {
        loaded.current = true;
      });
    // Ask the browser not to evict our data under storage pressure.
    navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  // Day changed while open: post due bills, close finished months.
  useEffect(() => {
    if (loaded.current) dispatchRaw({ type: 'reconcile', today, now: new Date().toISOString() });
  }, [today]);

  // Debounced save, plus a flush when the app is hidden.
  const flush = useCallback(() => {
    if (!latest.current) return;
    storage
      .save(latest.current)
      .then(() => setSaveError(null))
      .catch((e: unknown) => setSaveError(e instanceof Error ? e.message : 'Could not save'));
  }, []);
  useEffect(() => {
    if (!data) return;
    const id = window.setTimeout(flush, 250);
    return () => window.clearTimeout(id);
  }, [data, flush]);
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [flush]);

  const dispatch = useCallback((a: Action) => dispatchRaw(a), []);

  if (!data) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg font-mono text-xs uppercase tracking-[0.3em] text-muted">
        Loading…
      </div>
    );
  }
  return <StoreCtx.Provider value={{ data, dispatch, today, saveError }}>{children}</StoreCtx.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreCtx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
