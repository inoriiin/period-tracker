import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, eachDay, monthGrid, parseISO, toISO } from '@shared/dates.ts';
import { medDayStatus } from '@shared/medSchedule.ts';
import DayMedsSection from '../components/DayMedsSection';
import DaySheet from '../components/DaySheet';
import MonthGrid from '../components/MonthGrid';
import { Button, Card, Modal } from '../components/ui';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { dayMarkers, type MarkContext } from '../lib/calendarMarks';

const DESKTOP = () => window.matchMedia('(min-width: 1024px)').matches;

export default function CalendarPage() {
  const { data, run } = useData();
  const { today, prediction, cycles, periodDates } = usePrediction();
  const [params, setParams] = useSearchParams();
  const selected = params.get('date') ?? today;
  const [month, setMonth] = useState(() =>
    (selected ?? today).slice(0, 7),
  );
  const [view, setView] = useState<'month' | 'week'>('month');
  const [desktop] = useState(DESKTOP);
  const [modal, setModal] = useState(false);

  const ctx = useMemo<MarkContext>(() => {
    const predictedPeriods = [
      {
        start: prediction.nextPeriodStart,
        end: addDays(prediction.nextPeriodStart, prediction.avgPeriodLen - 1),
      },
      ...cycles.slice(1).map((c) => ({ start: c.periodStart, end: c.periodEnd })),
    ];
    const fertileWindows = [
      { start: prediction.fertileStart, end: prediction.fertileEnd },
      ...cycles.slice(1).map((c) => ({ start: c.fertileStart, end: c.fertileEnd })),
    ];
    const ovulations = new Set([
      prediction.ovulation,
      ...cycles.slice(1).map((c) => c.ovulation),
    ]);
    const noteDates = new Set<string>([
      ...(data?.notes ?? []).filter((n) => n.note || n.mood.length).map((n) => n.date),
      ...(data?.periodDays ?? []).filter((p) => p.note).map((p) => p.date),
    ]);
    return {
      periodDates: new Set(periodDates),
      predictedPeriods,
      fertileWindows,
      ovulations,
      noteDates,
      activityDates: new Set((data?.activities ?? []).map((a) => a.date)),
      hideActivityIcons: data?.settings?.hide_activity_icons ?? false,
    };
  }, [data, prediction, cycles, periodDates]);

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

  const monthLabel = new Date(`${month}-15T00:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="calendar-page">
      <div className="cal-main">
        <Card>
          <div className="cal-toolbar">
            <Button variant="ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              ‹
            </Button>
            <h2 className="cal-title">{monthLabel}</h2>
            <Button variant="ghost" onClick={() => shiftMonth(1)} aria-label="Next month">
              ›
            </Button>
            <Button variant="ghost" onClick={() => setMonth(today.slice(0, 7))}>
              Today
            </Button>
            {desktop && (
              <div className="view-toggle" role="group" aria-label="View">
                <Button
                  variant={view === 'month' ? 'primary' : 'ghost'}
                  onClick={() => setView('month')}
                >
                  Month
                </Button>
                <Button
                  variant={view === 'week' ? 'primary' : 'ghost'}
                  onClick={() => setView('week')}
                >
                  Week
                </Button>
              </div>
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
              Hide activity icons
            </label>
          </div>

          {prediction.isDefault && (
            <p className="hint">Default estimate ({prediction.avgCycleLen}/{prediction.avgPeriodLen})</p>
          )}
          {prediction.irregular && <p className="hint">Irregular cycles — estimate is rough.</p>}
          {prediction.late && (
            <p className="late-chip">Period is {prediction.daysLate} days late</p>
          )}

          <MonthGrid
            dates={view === 'month' ? monthDates : weekDates}
            month={month}
            marksFor={(d) => dayMarkers(d, ctx)}
            today={today}
            selected={selected}
            onSelect={select}
            renderExtras={(d) => {
              const meds = (data?.meds ?? []).filter((m) => !m.archived);
              const shown = meds.slice(0, 3);
              const rest = meds.length - shown.length;
              return (
                <>
                  {shown.map((m) => {
                    const st = medDayStatus(m, data?.medLogs ?? [], d);
                    if (st === 'none') return null;
                    const char =
                      st === 'taken'
                        ? '●'
                        : st === 'partial'
                          ? '◐'
                          : st === 'missed'
                            ? '✗'
                            : st === 'break'
                              ? 'b'
                              : '○';
                    const cls =
                      st === 'pending'
                        ? d > today
                          ? 'med-dot md-future'
                          : 'med-dot md-pending'
                        : `med-dot md-${m.color ?? 'sage'}`;
                    return (
                      <span key={m.id} className={cls} title={m.name} aria-hidden>
                        {char}
                      </span>
                    );
                  })}
                  {rest > 0 && (
                    <span className="med-dot md-more" aria-hidden>
                      +{rest}
                    </span>
                  )}
                </>
              );
            }}
          />

          <ul className="legend">
            <li><span className="sw sw-period" /> Period (logged)</li>
            <li><span className="sw sw-pred" /> Predicted period</li>
            <li><span className="sw sw-fertile" /> Fertile window</li>
            <li><span className="sw">✦</span> Ovulation</li>
            <li><span className="sw">✎</span> Note</li>
            <li><span className="sw">♥</span> Activity</li>
            <li><span className="sw sw-today" /> Today</li>
          </ul>
        </Card>
      </div>

      {desktop ? (
        <aside className="cal-side">
          <Card>
            <DaySheet date={selected} medsSection={<DayMedsSection date={selected} today={today} />} />
          </Card>
        </aside>
      ) : (
        modal && (
          <Modal title={selected} onClose={() => setModal(false)}>
            <DaySheet date={selected} medsSection={<DayMedsSection date={selected} today={today} />} />
          </Modal>
        )
      )}
    </div>
  );
}
