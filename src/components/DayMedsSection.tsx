import { useState } from 'react';
import { dosesForDate, isOnDay } from '@shared/medSchedule.ts';
import DoseEditor from './DoseEditor';
import { useData } from '../data/DataProvider';
import type { Medication } from '../data/types';

/** Meds section inside the day sheet: every active med's slots for the date
 * with status buttons; break days are labelled. */
export default function DayMedsSection({ date, today }: { date: string; today: string }) {
  const { data } = useData();
  const [edit, setEdit] = useState<{ med: Medication; slot: string } | null>(null);
  const meds = (data?.meds ?? []).filter((m) => !m.archived);
  if (meds.length === 0) return <p className="hint">No medications.</p>;

  return (
    <div className="day-meds">
      <h3>Meds</h3>
      {meds.map((m) => {
        const on = isOnDay(m, date);
        const doses = dosesForDate(m, date);
        return (
          <div key={m.id} className="day-med">
            <b>
              <span className={`sw med-color sw-${m.color ?? 'sage'}`} aria-hidden /> {m.name}
            </b>{' '}
            <small>{m.dose}</small>
            {!on ? (
              <div className="hint">Break day</div>
            ) : (
              <div className="row">
                {doses.map((d) => {
                  const log = (data?.medLogs ?? []).find(
                    (l) =>
                      l.med_id === m.id &&
                      l.date === date &&
                      l.scheduled_time === d.scheduled_time,
                  );
                  return (
                    <button
                      key={d.scheduled_time}
                      type="button"
                      className={`chip dose-chip st-${log?.status ?? 'pending'}`}
                      onClick={() => setEdit({ med: m, slot: d.scheduled_time })}
                    >
                      {d.scheduled_time}{' '}
                      {log?.status === 'taken'
                        ? '✓'
                        : log?.status === 'skipped'
                          ? '–'
                          : log?.status === 'missed'
                            ? '✗'
                            : '?'}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {edit && (
        <DoseEditor
          med={edit.med}
          date={date}
          slot={edit.slot}
          today={today}
          log={(data?.medLogs ?? []).find(
            (l) =>
              l.med_id === edit.med.id &&
              l.date === date &&
              l.scheduled_time === edit.slot,
          )}
          onClose={() => setEdit(null)}
        />
      )}
    </div>
  );
}
