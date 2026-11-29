import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { addDays, diffDays } from '@shared/dates.ts';
import { dosesForDate } from '@shared/medSchedule.ts';
import { PHASE_INFO } from '../content/phases';
import DayMedsSection from '../components/DayMedsSection';
import DaySheet from '../components/DaySheet';
import { Button, Card, Modal } from '../components/ui';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';

function fertileStatus(
  today: string,
  fStart: string,
  fEnd: string,
): string {
  if (today >= fStart && today <= fEnd) return `Fertile window now (blue days) until ${fEnd}`;
  const d = diffDays(today, fStart);
  if (d > 0) return `Fertile window starts in ${d} day${d === 1 ? '' : 's'} (${fStart})`;
  return 'Fertile window has passed for this cycle';
}

export default function HomePage() {
  const { data, run } = useData();
  const { today, prediction } = usePrediction();
  const [sheet, setSheet] = useState<'note' | 'activity' | 'day' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const name = data?.settings?.display_name ?? 'Ylya';
  const isPeriodToday = data?.periodDays.some((p) => p.date === today) ?? false;
  const meds = (data?.meds ?? []).filter((m) => !m.archived);
  const todaysDoses = meds
    .flatMap((m) => dosesForDate(m, today).map((d) => ({ med: m, time: d.scheduled_time })))
    .sort((a, b) => a.time.localeCompare(b.time));
  const logFor = (medId: string, time: string) =>
    data?.medLogs.find(
      (l) => l.med_id === medId && l.date === today && l.scheduled_time === time,
    );
  const info = PHASE_INFO[prediction.phase];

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
        <Card title="Today">
          <p>
            Cycle day <b>{prediction.currentCycleDay}</b> ·{' '}
            <span className={`phase-tag phase-${prediction.phase}`}>{prediction.phase}</span>
          </p>
          <p>
            Next period <b>{prediction.nextPeriodStart}</b> —{' '}
            {prediction.late
              ? `${prediction.daysLate} days late`
              : prediction.daysUntilPeriod === 0
                ? 'expected today'
                : `in ${prediction.daysUntilPeriod} days`}
          </p>
          <p>{fertileStatus(today, prediction.fertileStart, prediction.fertileEnd)}</p>
          {prediction.isDefault && (
            <p className="hint">Default estimate ({prediction.avgCycleLen}/{prediction.avgPeriodLen}) — log periods to personalise.</p>
          )}
          {prediction.irregular && (
            <p className="hint">Irregular cycles — estimate is rough.</p>
          )}
        </Card>

        <Card title="Quick log">
          <div className="quick-actions">
            {isPeriodToday ? (
              <p>
                Period day logged ✓{' '}
                <Button variant="ghost" onClick={() => setSheet('day')}>
                  Edit / ended?
                </Button>
              </p>
            ) : (
              <Button
                onClick={() =>
                  void run((r) =>
                    r.upsertPeriodDay({
                      date: today,
                      flow_level: null,
                      symptoms: [],
                      mood: [],
                      note: null,
                    }),
                  ).catch((e) => setErr(e instanceof Error ? e.message : 'Failed'))
                }
              >
                💧 Period started today
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSheet('note')}>
              ✎ Add note
            </Button>
            <Button variant="ghost" onClick={() => setSheet('activity')}>
              ♥ Log activity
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
            <p className="hint">PMS may have started around {prediction.pmsStart}.</p>
          )}
          {!prediction.inPms && prediction.phase === 'luteal' && (
            <p className="hint">PMS may start around {prediction.pmsStart}.</p>
          )}
        </Card>
      </div>

      {sheet && (
        <Modal title={addDays(today, 0)} onClose={() => setSheet(null)}>
          <DaySheet date={today} medsSection={<DayMedsSection date={today} today={today} />} />
        </Modal>
      )}
    </div>
  );
}
