import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, monthGrid, startOfMonth } from '@shared/dates.ts';
import { groupPeriods } from '@shared/prediction.ts';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { Button } from './ui';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Months between two 'YYYY-MM' strings (inclusive). */
function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ey, em] = to.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/**
 * Full-screen period day picker. `log` mode auto-suggests the rest of an
 * average-length period when a new start day is tapped (dotted suggestions);
 * `edit` mode is a plain toggle of any day up to today.
 */
export default function PeriodPicker({
  mode,
  onClose,
}: {
  mode: 'log' | 'edit';
  onClose: () => void;
}) {
  const { run } = useData();
  const { today, prediction, periodDates } = usePrediction();
  const ref = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const original = useMemo(() => new Set(periodDates), [periodDates]);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(periodDates));
  const [suggested, setSuggested] = useState<Set<string>>(new Set());

  useEffect(() => {
    ref.current?.focus();
    todayRef.current?.scrollIntoView({ block: 'center' });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const allDays = useMemo(() => new Set([...checked, ...suggested]), [checked, suggested]);

  const adjacentToPeriod = (date: string) =>
    allDays.has(addDays(date, -1)) || allDays.has(addDays(date, 1));

  const toggle = (date: string) => {
    if (date > today) return;
    const next = new Set(checked);
    const sug = new Set(suggested);
    if (mode === 'edit') {
      if (next.delete(date) === false) next.add(date);
      setChecked(next);
      return;
    }
    // log mode
    if (next.has(date)) {
      next.delete(date);
      // drop suggestions that immediately follow a now-removed run
      for (let d = addDays(date, 1); sug.has(d); d = addDays(d, 1)) sug.delete(d);
    } else if (sug.has(date)) {
      // tapping a suggestion confirms it and extends the suggestion tail
      next.add(date);
      sug.delete(date);
      const follow = addDays(date, 1);
      if (follow <= today && !next.has(follow)) sug.add(follow);
    } else {
      next.add(date);
      if (!adjacentToPeriod(date)) {
        // auto-suggest the rest of an average-length period
        for (let i = 1; i < prediction.avgPeriodLen; i++) {
          const d = addDays(date, i);
          if (d > today || next.has(d)) break;
          sug.add(d);
        }
      }
    }
    setChecked(next);
    setSuggested(sug);
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const want = allDays;
      await run(async (r) => {
        // additions: contiguous runs keep existing details (ignoreDuplicates)
        const adds = [...want].filter((d) => !original.has(d)).sort();
        for (const d of adds) {
          await r.upsertPeriodDay({ date: d, flow_level: null, symptoms: [], mood: [], note: null });
        }
        for (const d of original) {
          if (!want.has(d)) await r.deletePeriodDay(d);
        }
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  const months = useMemo(() => {
    const last = startOfMonth(addDays(startOfMonth(today), 40)); // next month
    const back =
      mode === 'log'
        ? startOfMonth(addDays(startOfMonth(today), -90))
        : groupPeriods(periodDates)[0]
          ? startOfMonth(groupPeriods(periodDates)[0].start)
          : startOfMonth(addDays(startOfMonth(today), -365));
    return monthsBetween(back.slice(0, 7), last.slice(0, 7));
  }, [mode, today, periodDates]);

  return (
    <div className="picker-backdrop">
      <div
        ref={ref}
        className="picker"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'log' ? 'Log period days' : 'Edit period dates'}
        tabIndex={-1}
      >
        <div className="picker-head">
          <h2>{mode === 'log' ? 'Log period' : 'Edit period dates'}</h2>
          <div className="row">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
        {err && (
          <p className="inline-error" role="alert">
            {err}
          </p>
        )}
        <div className="picker-scroll">
          {months.map((month) => {
            const [y, m] = month.split('-').map(Number);
            const label = new Date(`${month}-15T00:00:00`).toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            });
            return (
              <section key={month} className="picker-month">
                <h3 className="picker-month-title">{label}</h3>
                <div className="picker-grid">
                  {WEEKDAYS.map((d, i) => (
                    <div key={i} className="weekday" aria-hidden>
                      {d}
                    </div>
                  ))}
                  {monthGrid(y, m, 0).map((date) => {
                    const inMonth = date.slice(0, 7) === month;
                    if (!inMonth)
                      return <span key={date} className="pick-day pick-blank" aria-hidden />;
                    const future = date > today;
                    const isChecked = checked.has(date);
                    const isSug = suggested.has(date);
                    return (
                      <button
                        key={date}
                        ref={date === today ? todayRef : undefined}
                        type="button"
                        className={[
                          'pick-day',
                          isChecked ? 'pick-on' : '',
                          isSug ? 'pick-sug' : '',
                          date === today ? 'today' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        disabled={future}
                        aria-pressed={isChecked || isSug}
                        aria-label={date}
                        onClick={() => toggle(date)}
                      >
                        {Number(date.slice(8, 10))}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        {mode === 'log' && (
          <p className="hint">
            Tap a day to start a period — the next {prediction.avgPeriodLen - 1} days
            are suggested (dotted). Tap a dotted day to confirm it and extend.
          </p>
        )}
      </div>
    </div>
  );
}

/** Used by both calendar buttons and the home quick action. */
export function usePeriodPicker() {
  const [mode, setMode] = useState<'log' | 'edit' | null>(null);
  return {
    picker: mode ? <PeriodPicker mode={mode} onClose={() => setMode(null)} /> : null,
    openLog: () => setMode('log'),
    openEdit: () => setMode('edit'),
  };
}
