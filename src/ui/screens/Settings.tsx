import { useRef } from 'react';
import { exportJSON, parseImport } from '../../storage/storage';
import { createEmptyData, createSampleData } from '../../state/seed';
import { reconcile } from '../../state/reducer';
import { HP, WEEK_MIN_REPORT_DAYS, XP, debtExtraXp } from '../../game/rules';
import { L } from '../../game/lexicon';
import { useApp } from '../context';
import { Button, Card, Confirm, Field, Label, MoneyInput, Row, SectionTitle, Segmented, Sheet, Toggle } from '../kit';
import { BudgetEditor } from '../editors';

export function Settings() {
  const { data, dispatch, open, close, toast, setTab, today } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    const json = exportJSON(data);
    const name = `squared-away-${today}.json`;
    const file = new File([json], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] }) && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
      try {
        await navigator.share({ files: [file], title: 'Squared Away backup' });
        return;
      } catch {
        /* fall through to download */
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ tone: 'ok', title: 'Backup exported', detail: name });
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const imported = parseImport(await f.text());
      open(
        <Confirm
          title="Replace all data?"
          body={`This file has ${imported.transactions.length} transactions, ${imported.categories.length} categories, ${imported.goals.length} goals and ${imported.debts.length} debts. Everything currently on this device will be replaced.`}
          confirmLabel="Replace"
          danger
          onClose={close}
          onConfirm={() => {
            dispatch({ type: 'replace', data: reconcile(imported, today, new Date().toISOString()) });
            toast({ tone: 'ok', title: 'Import complete' });
          }}
        />,
      );
    } catch (e) {
      toast({ tone: 'danger', title: 'Import failed', detail: e instanceof Error ? e.message : 'Unreadable file' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="px-4 pt-4">
      {data.isSample && (
        <Card className="border-accent/50">
          <div className="font-semibold">You’re looking at sample data</div>
          <div className="mt-1 text-sm text-muted">Poke around, log things, break stuff. When you’re ready, start fresh with your real numbers.</div>
          <Button
            className="mt-3 w-full"
            onClick={() =>
              open(
                <Confirm
                  title="Start fresh?"
                  body="Clears the sample data and gives you blank categories to fill in. Export first if you want to keep anything."
                  confirmLabel="Start fresh"
                  danger
                  onClose={close}
                  onConfirm={() => {
                    dispatch({ type: 'replace', data: createEmptyData(today) });
                    setTab('home');
                  }}
                />,
              )
            }
          >
            Start fresh with my numbers
          </Button>
        </Card>
      )}

      <SectionTitle>Game</SectionTitle>
      <Card className="py-2">
        <Toggle
          checked={data.settings.gameEnabled}
          onChange={(gameEnabled) => dispatch({ type: 'settings', patch: { gameEnabled } })}
          label="Game layer"
          hint="Off = plain budget view. Progress keeps tracking in the background."
        />
        <Row title="How the game works" sub="Every XP and HP rule, with the numbers" right={<span className="text-muted">›</span>} onClick={() => open(<RulesSheet onClose={close} />)} />
      </Card>

      <SectionTitle>Budget</SectionTitle>
      <Card className="space-y-3">
        <Field label="Monthly take-home pay">
          <MoneyInput value={data.settings.monthlyIncome} onChange={(c) => dispatch({ type: 'settings', patch: { monthlyIncome: c } })} />
        </Field>
        <Row title="Categories & limits" right={<span className="text-muted">›</span>} onClick={() => open(<BudgetEditor onClose={close} />)} />
        <Row title="Recurring bills & income" right={<span className="text-muted">›</span>} onClick={() => setTab('log', { logView: 'recurring' })} />
        <Field label="Weeks start on">
          <Segmented<'1' | '0'>
            options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]}
            value={String(data.settings.weekStartsOn) as '1' | '0'}
            onChange={(v) => dispatch({ type: 'settings', patch: { weekStartsOn: v === '0' ? 0 : 1 } })}
          />
        </Field>
      </Card>

      <SectionTitle>Data</SectionTitle>
      <Card className="space-y-2">
        <div className="text-sm text-muted">Everything is stored on this device only. Export a backup now and then; clearing browser data erases it.</div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="subtle" onClick={doExport}>⬇ Export JSON</Button>
          <Button variant="subtle" onClick={() => fileRef.current?.click()}>⬆ Import JSON</Button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
        <div className="grid grid-cols-2 gap-2 pt-2">
          <Button
            variant="ghost"
            small
            onClick={() =>
              open(
                <Confirm title="Load sample data?" body="Replaces everything on this device with ~3 months of realistic sample data." confirmLabel="Load sample" danger onClose={close}
                  onConfirm={() => { dispatch({ type: 'replace', data: createSampleData(today) }); setTab('home'); }} />,
              )
            }
          >
            Load sample data
          </Button>
          <Button
            variant="danger"
            small
            onClick={() =>
              open(
                <Confirm title="Erase everything?" body="Deletes all transactions, goals, debts and progress on this device. This can’t be undone." confirmLabel="Erase" danger onClose={close}
                  onConfirm={() => { dispatch({ type: 'replace', data: createEmptyData(today) }); setTab('home'); }} />,
              )
            }
          >
            Erase all data
          </Button>
        </div>
      </Card>

      <div className="mt-8 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-muted">
        {L.appName} · v1.0 · {L.tagline}
      </div>
    </div>
  );
}

export function RulesSheet({ onClose }: { onClose: () => void }) {
  const r = (label: string, value: string) => (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="shrink-0 font-mono tabular">{value}</span>
    </div>
  );
  return (
    <Sheet title="Rules of engagement" onClose={onClose} tall>
      <p className="text-sm text-muted">
        The game is calculated from your real numbers, every time. Edit or delete an entry and your XP and HP recalculate. Logging more entries doesn’t earn more. Staying under budget, saving, and paying down debt do.
      </p>
      <Label className="mb-1 mt-5">XP: habits</Label>
      <div className="divide-y divide-line">
        {r('Report in (any entry or “no spending today”)', `+${XP.dailyReport}/day, max once`)}
        {r('Daily orders', '+5 to +12 each')}
        {r('Report-in streak: 7 / 30 / 100 days', `+${XP.dayStreak[7]} / +${XP.dayStreak[30]} / +${XP.dayStreak[100]}`)}
      </div>
      <Label className="mb-1 mt-5">XP: real progress</Label>
      <div className="divide-y divide-line">
        {r('Week under pace (needs 4+ days reported)', `+${XP.weekUnderBudget}`)}
        {r('Each category under at month end', `+${XP.monthCategoryUnder}`)}
        {r('Every category under at month end', `+${XP.monthAllUnder}`)}
        {r('Savings goal 25 / 50 / 75 / 100%', `+${XP.goalMilestone[25]} / +${XP.goalMilestone[50]} / +${XP.goalMilestone[75]} / +${XP.goalMilestone[100]}`)}
        {r('Campaign savings $500 → $10k milestones', '+50 to +500')}
        {r('Paying above a minimum: $25 / $100 / $1,000 extra', `+${debtExtraXp(2500)} / +${debtExtraXp(10000)} / +${debtExtraXp(100000)}`)}
        {r('Debt paid off', `+${XP.bossDefeated}`)}
        {r('Weekly ops', '+25 to +40 each')}
      </div>
      <Label className="mb-1 mt-5">HP (readiness)</Label>
      <div className="divide-y divide-line">
        {r('A category goes over its limit', `−${HP.breach}`)}
        {r('…and past 125% of it', `−${HP.severeBreach} more`)}
        {r('Missed a debt minimum for the month', `−${HP.missedMinimum}`)}
        {r('Held day (reported in, within allowance)', `+${HP.regen}`)}
        {r('Held day while a category is over budget', `+${HP.regenOpenWound}`)}
        {r(`Held day while wounded (under ${HP.woundedBelow} HP)`, `+${HP.regenWounded}`)}
        {r('Week under pace', `+${HP.weekBonus}`)}
        {r('New month', `+${HP.monthStart}`)}
      </div>
      <p className="mt-2 text-xs text-muted">Under {HP.woundedBelow} HP you’re wounded: habit XP is halved. Savings, debt and budget XP are never reduced.</p>
      <Label className="mb-1 mt-5">Streaks & armor</Label>
      <p className="text-sm text-muted">
        Report in every day to build your streak. Entries count on the day you log them, so you can’t backfill a streak. You get one {L.shield.toLowerCase()} per month; it automatically absorbs your first missed day. A week only counts as “held” if you reported in at least {WEEK_MIN_REPORT_DAYS} of 7 days. Otherwise there’s no way to tell discipline from silence.
      </p>
      <Label className="mb-1 mt-5">Rewards</Label>
      <p className="text-sm text-muted">
        Everything you unlock is cosmetic: gear, titles, themes. {L.chests} show exactly what’s inside before you open them. No randomness, nothing to buy, and nothing rewards spending. Paying off a debt is worth more than a 100-day streak.
      </p>
    </Sheet>
  );
}
