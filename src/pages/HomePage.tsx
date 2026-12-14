import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { diffDays } from '@shared/dates.ts';
import { groupPeriods, pregnancyChanceForTags } from '@shared/prediction.ts';
import { dosesForDate } from '@shared/medSchedule.ts';
import { PHASE_INFO } from '../content/phases';
import { displayPhase } from '../components/DaySheet';
import DayMedsSection from '../components/DayMedsSection';
import DaySheet from '../components/DaySheet';
import { usePeriodPicker } from '../components/PeriodPicker';
import { Button, Card, Modal } from '../components/ui';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { formatDate, formatDay, formatTime } from '../lib/format';

function fertileStatus(today: string, fStart: string, fEnd: string): string {
  if (today >= fStart && today <= fEnd)
    return `Fertile window now (blue days) until ${formatDate(fEnd)}`;
  const d = diffDays(today, fStart);
  if (d > 0)
    return `Fertile window starts in ${d} day${d === 1 ? '' : 's'} (${formatDate(fStart)})`;
  return 'Fertile window has passed for this cycle';
}

const CHANCE_LABEL = { low: 'Low', medium: 'Medium', high: 'High' } as const;

export default function HomePage() {
  const { data, run } = useData();
  const { today, prediction, periodDates } = usePrediction();
  const [dayOpen, setDayOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { picker, openLog } = usePeriodPicker();

  const name = data?.settings?.display_name ?? 'Ylya';
  const hideOvulation = data?.settings?.hide_ovulation ?? false;
  const meds = (data?.meds ?? []).filter((m) => !m.archived);
  const todaysDoses = meds
    .flatMap((m) => dosesForDate(m, today).map((d) => ({ med: m, time: d.scheduled_time })))
    .sort((a, b) => a.time.localeCompare(b.time));
  const logFor = (medId: string, time: string) =>
    data?.medLogs.find(
      (l) => l.med_id === medId && l.date === today && l.scheduled_time === time,
    );

  const isPeriodToday = data?.periodDays.some((p) => p.date === today) ?? false;
  const periodDayNum = isPeriodToday
    ? diffDays(groupPeriods(periodDates)[groupPeriods(periodDates).length - 1].start, today) + 1
    : null;
  const sexTags = data?.dayLogs.find((l) => l.date === today)?.tags['sex'] ?? [];
  const chance = hideOvulation
    ? null
    : pregnancyChanceForTags(sexTags, today, periodDates, prediction);

  const info = PHASE_INFO[displayPhase(prediction.phase, hideOvulation)];

  const markTaken = (medId: string, time: string) =>
    run((r) =>
      r.upsertMedLog({
        med_id: medId,
        date: today,
        scheduled_time: time,
        status: 'taken',
        taken_at: new Date().toISOString(),
      }),
    ).catch((e) => setErr(e instanceof Error ? e.message : 'Failed'));

  const undoTaken = (logId: string) =>
    run((r) => r.deleteMedLog(logId)).catch((e) =>
      setErr(e instanceof Error ? e.message : 'Failed'),
    );

  const markSkipped = (medId: string, time: string) =>
    run((r) =>
      r.upsertMedLog({
        med_id: medId,
        date: today,
        scheduled_time: time,
        status: 'skipped',
      }),
    ).catch((e) => setErr(e instanceof Error ? e.message : 'Failed'));

  return (
    <div className="home">
      <h1 className="retro welcome">Welcome, {name}</h1>
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}
      <div className="home-grid">
        <Card>
          <p className="big-status">
            {isPeriodToday
              ? `Period: day ${periodDayNum}`
              : prediction.late
                ? `Period: ${prediction.daysLate} days late`
                : `Period in ${prediction.daysUntilPeriod} day${prediction.daysUntilPeriod === 1 ? '' : 's'}`}
          </p>
          <p>
            Cycle day <b>{prediction.currentCycleDay}</b> ·{' '}
            <span className={`phase-tag phase-${displayPhase(prediction.phase, hideOvulation)}`}>
              {displayPhase(prediction.phase, hideOvulation)}
            </span>
          </p>
          <p className="hint">
            Next period{' '}
            <b>{prediction.late ? 'expected' : formatDate(prediction.nextPeriodStart)}</b>
          </p>
          {chance && (
            <p className={`chance chance-${chance}`}>
              Chance of pregnancy today: <b>{CHANCE_LABEL[chance]}</b>
            </p>
          )}
          {!hideOvulation && (
            <p>{fertileStatus(today, prediction.fertileStart, prediction.fertileEnd)}</p>
          )}
          {prediction.isDefault && (
            <p className="hint">Default estimate ({prediction.avgCycleLen}/{prediction.avgPeriodLen}) — log periods to personalise.</p>
          )}
          {prediction.irregular && (
            <p className="hint">Irregular cycles — estimate is rough.</p>
          )}
        </Card>

        <Card title="Quick log">
          <div className="quick-actions">
            <Button onClick={openLog}>💧 Log period</Button>
            <Button variant="ghost" onClick={() => setDayOpen(true)}>
              😌 Symptoms & mood
            </Button>
            <Button variant="ghost" onClick={() => setDayOpen(true)}>
              ✎ Notes
            </Button>
            <Button variant="ghost" onClick={openLog}>
              Edit period dates
            </Button>
          </div>
        </Card>

        <Card title="Today's meds">
          {todaysDoses.length === 0 ? (
            <p>
              No meds scheduled today. <NavLink to="/meds">Manage meds</NavLink>
            </p>
          ) : (
            <ul className="dose-list">
              {todaysDoses.map(({ med, time }) => {
                const log = logFor(med.id, time);
                const taken = log?.status === 'taken';
                return (
                  <li key={`${med.id}-${time}`} className="dose-item">
                    <button
                      type="button"
                      className={`dose ${taken ? 'dose-taken' : ''} ${log?.status === 'skipped' ? 'dose-skipped' : ''}`}
                      aria-pressed={taken}
                      onClick={() =>
                        void (taken && log ? undoTaken(log.id) : markTaken(med.id, time))
                      }
                    >
                      <span className="dose-check" aria-hidden>
                        {taken ? '☑' : log?.status === 'skipped' ? '⊘' : '☐'}
                      </span>{' '}
                      {time} · {med.name} {med.dose}
                      {taken && log?.taken_at && (
                        <small className="taken-at"> · Taken {formatTime(log.taken_at)}</small>
                      )}
                      {log?.status === 'skipped' && <small className="taken-at"> · Skipped</small>}
                    </button>
                    {!taken && (
                      <Button
                        variant="ghost"
                        className="dose-skip"
                        onClick={() => void markSkipped(med.id, time)}
                      >
                        Skip
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title={info.title} className="phase-card">
          <p>{info.text}</p>
          <ul>
            {info.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p>
            Days until period:{' '}
            {prediction.late ? `${prediction.daysLate} days late` : prediction.daysUntilPeriod}
          </p>
          {prediction.inPms && (
            <p className="hint">PMS may have started around {formatDate(prediction.pmsStart)}.</p>
          )}
          {!prediction.inPms && prediction.phase === 'luteal' && (
            <p className="hint">PMS may start around {formatDate(prediction.pmsStart)}.</p>
          )}
        </Card>
      </div>

      {dayOpen && (
        <Modal title={formatDay(today)} titleHidden onClose={() => setDayOpen(false)}>
          <DaySheet date={today} medsSection={<DayMedsSection date={today} today={today} />} />
        </Modal>
      )}
      {picker}
    </div>
  );
}
