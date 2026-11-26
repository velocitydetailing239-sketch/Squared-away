import { createContext, useContext, type ReactNode } from 'react';
import type { Cents, ID, ISODate, Transaction, TxKind } from '../domain/types';
import type { GameState } from '../game/derive';
import { useStore } from '../state/store';
import type { Tone } from './kit';

export type Tab = 'home' | 'log' | 'quests' | 'character' | 'settings';

export interface LogPrefill {
  kind?: TxKind;
  amount?: Cents;
  categoryId?: ID;
  goalId?: ID;
  debtId?: ID;
  note?: string;
  date?: ISODate;
  recurringId?: ID;
  occurrence?: ISODate;
  edit?: Transaction;
}

export interface ToastInput {
  tone: Tone;
  badge?: string;
  title: string;
  detail?: string;
}

export interface Ui {
  game: GameState;
  gameOn: boolean;
  tab: Tab;
  setTab: (t: Tab, opts?: { logView?: 'history' | 'recurring' }) => void;
  logView: 'history' | 'recurring';
  /** Push a bottom sheet. The node receives no props; sheets call close() themselves. */
  open: (node: ReactNode) => void;
  close: () => void;
  toast: (t: ToastInput) => void;
  openLog: (prefill?: LogPrefill) => void;
  showDefeat: (debtId: ID) => void;
}

export const UiCtx = createContext<Ui | null>(null);

export function useApp() {
  const store = useStore();
  const ui = useContext(UiCtx);
  if (!ui) throw new Error('useApp outside UiCtx');
  return { ...store, ...ui };
}
