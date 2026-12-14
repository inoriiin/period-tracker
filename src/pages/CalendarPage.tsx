import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, eachDay, monthGrid, parseISO, toISO } from '@shared/dates.ts';
import { cycleDayFor, groupPeriods, pastOvulationWindows } from '@shared/prediction.ts';
import DayMedsSection from '../components/DayMedsSection';
import DaySheet from '../components/DaySheet';
import MonthGrid from '../components/MonthGrid';
import { usePeriodPicker } from '../components/PeriodPicker';
import YearView from '../components/YearView';
import { Button, Card, Modal } from '../components/ui';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { dayMarkers, type MarkContext } from '../lib/calendarMarks';
import { formatDay, formatRange } from '../lib/format';

const DESKTOP = () => window.matchMedia('(min-width: 1024px)').matches;

export default function CalendarPage() {
  const { data, run } = useData();
  const { today, prediction, cycles, periodDates } = usePrediction();
  const [params, setParams] = useSearchParams();
  const selected = params.get('date') ?? today;
  const [month, setMonth] = useState(() => (selected ?? today).slice(0, 7));
  const [view, setView] = useState<'week' | 'month' | 'year'>('month');
  const [desktop] = useState(DESKTOP);
  const [modal, setModal] = useState(false);
  const { picker, openLog, openEdit } = usePeriodPicker();

  const hideOvulation = data?.settings?.hide_ovulation ?? false;
  const showCycleDay = data?.settings?.show_cycle_day ?? true;

  const ctx = useMemo<MarkContext>(() => {
    const predictedPeriods = [
      {
        start: prediction.nextPeriodStart,
        end: addDays(prediction.nextPeriodStart, prediction.avgPeriodLen - 1),
      },
      ...cycles.map((c) => ({ start: c.periodStart, end: c.periodEnd })),
    ].filter((p) => p.start > today); // missed/rolled dates don't mark the past
    const fertileWindows = hideOvulation
      ? []
      : [
          ...pastOvulationWindows(periodDates, prediction.lutealLen).map((w) => ({
            start: w.fertileStart,
            end: w.fertileEnd,
          })),
          { start: prediction.fertileStart, end: prediction.fertileEnd },
          ...cycles.map((c) => ({ start: c.fertileStart, end: c.fertileEnd })),
        ];
    const ovulations = hideOvulation
      ? new Set<string>()
      : new Set([
          ...pastOvulationWindows(periodDates, prediction.lutealLen).map((w) => w.ovulation),
          prediction.ovulation,
          ...cycles.map((c) => c.ovulation),
        ]);
    const dataDates = new Set<string>([
      ...(data?.notes ?? []).filter((n) => n.note).map((n) => n.date),
      ...(data?.dayLogs ?? [])
        .filter((l) => l.weight_kg !== null || Object.values(l.tags).some((t) => t.length > 0))
        .map((l) => l.date),
    ]);
    const sexDates = new Set(
      (data?.dayLogs ?? [])
        .filter((l) => (l.tags['sex'] ?? []).some((t) => t !== 'none'))
        .map((l) => l.date),
    );
    return {
      periodDates: new Set(periodDates),
      predictedPeriods,
      fertileWindows,
      ovulations,
      dataDates,
      sexDates,
      hideActivityIcons: data?.settings?.hide_activity_icons ?? false,
      showCycleDay,
      cycleDayFor: (d) => cycleDayFor(d, periodDates, prediction),
    };
  }, [data, prediction, cycles, periodDates, today, hideOvulation, showCycleDay]);

  const [y, m] = month.split('-').map(Number);
  const monthDates = monthGrid(y, m, 0);
  const weekDates = useMemo(() => {
    const base = selected ?? today;
    const dow = parseISO(base).getUTCDay();
    const start = addDays(base, -dow);
    return eachDay(start, addDays(start, 6));
  }, [selected, today]);

  const select = (date: string) => {
    setParams((p) => {
      p.set('date', date);
      return p;
    });
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
    if (!desktop) setModal(true);
  };

  const shiftMonth = (n: number) => {
    const first = parseISO(`${month}-01`);
    first.setUTCMonth(first.getUTCMonth() + n);
    setMonth(toISO(first).slice(0, 7));
  };

  const shiftWeek = (n: number) => {
    select(addDays(selected ?? today, n * 7));
  };

  const monthLabel = new Date(`${month}-15T00:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const earliestYear = useMemo(() => {
    const first = groupPeriods(periodDates)[0];
    return first ? Number(first.start.slice(0, 4)) : Number(today.slice(0, 4));
  }, [periodDates, today]);
  const years = useMemo(() => {
    const to = Number(today.slice(0, 4)) + 1;
    return Array.from({ length: to - earliestYear + 1 }, (_, i) => earliestYear + i);
  }, [earliestYear, today]);

  const sheet = (
    <DaySheet
      date={selected}
      onDateChange={select}
      medsSection={<DayMedsSection date={selected} today={today} />}
    />
  );

  return (
    <div className="calendar-page">
      <div className="cal-main">
        <Card>
          <div className="cal-toolbar">
            <div className="view-toggle" role="group" aria-label="View">
              {(['week', 'month', 'year'] as const).map((v) => (
                <Button
                  key={v}
                  variant={view === v ? 'primary' : 'ghost'}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {v[0].toUpperCase() + v.slice(1)}
                </Button>
              ))}
            </div>
            {view === 'month' && (
              <>
                <Button variant="ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  ‹
                </Button>
                <h2 className="cal-title">{monthLabel}</h2>
                <Button variant="ghost" onClick={() => shiftMonth(1)} aria-label="Next month">
                  ›
                </Button>
              </>
            )}
            {view === 'week' && (
              <>
                <Button variant="ghost" onClick={() => shiftWeek(-1)} aria-label="Previous week">
                  ‹
                </Button>
                <h2 className="cal-title">{formatRange(weekDates[0], weekDates[6])}</h2>
                <Button variant="ghost" onClick={() => shiftWeek(1)} aria-label="Next week">
                  ›
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={() => select(today)}>
              Today
            </Button>
            {view !== 'year' && (
              <span className="period-btns">
                <Button variant="primary" onClick={openLog}>
                  Log period
                </Button>
                <Button variant="ghost" onClick={openEdit}>
                  Edit period dates
                </Button>
              </span>
            )}
            <label className="row-check">
              <input
                type="checkbox"
                checked={data?.settings?.hide_activity_icons ?? false}
                onChange={(e) =>
                  void run((r) =>
                    r.updateSettings({ hide_activity_icons: e.target.checked }),
                  )
                }
              />
              Hide hearts
            </label>
          </div>

          {prediction.isDefault && (
            <p className="hint">Default estimate ({prediction.avgCycleLen}/{prediction.avgPeriodLen})</p>
          )}
          {prediction.irregular && <p className="hint">Irregular cycles — estimate is rough.</p>}
          {prediction.late && (
            <p className="late-chip">Period is {prediction.daysLate} days late</p>
          )}

          {view === 'year' ? (
            <YearView
              years={years}
              marksFor={(d) => dayMarkers(d, ctx)}
              today={today}
              onPickMonth={(ym) => {
                setMonth(ym);
                setView('month');
              }}
            />
          ) : (
            <MonthGrid
              dates={view === 'month' ? monthDates : weekDates}
              month={month}
              marksFor={(d) => dayMarkers(d, ctx)}
              today={today}
              selected={selected}
              onSelect={select}
            />
          )}

          <ul className="legend">
            <li><span className="sw sw-period" /> Period (logged)</li>
            <li><span className="sw sw-pred" /> Predicted period</li>
            {!hideOvulation && (
              <>
                <li><span className="sw sw-fertile" /> Fertile window</li>
                <li><span className="sw sw-ov" /> Ovulation (est.)</li>
              </>
            )}
            <li><span className="sw"><span className="ic ic-data">●</span></span> Logged (tags/note/weight)</li>
            <li><span className="sw"><span className="ic ic-sex">♥</span></span> Sex</li>
            <li><span className="sw sw-today" /> Today</li>
          </ul>
        </Card>
      </div>

      {desktop ? (
        <aside className="cal-side">
          <Card>{sheet}</Card>
        </aside>
      ) : (
        modal && (
          <Modal
            title={selected ? formatDay(selected) : ''}
            titleHidden
            onClose={() => setModal(false)}
          >
            {sheet}
          </Modal>
        )
      )}

      {!desktop && view !== 'year' && (
        <div className="cal-fabs">
          <Button variant="primary" onClick={openLog}>
            Log period
          </Button>
          <Button variant="ghost" onClick={openEdit}>
            Edit period dates
          </Button>
        </div>
      )}
      {picker}
    </div>
  );
}
