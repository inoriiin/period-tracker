import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  nextRestart,
  packDay,
  runOutDate,
  supplyFrom,
  type Medication,
} from '@shared/medSchedule.ts';
import MedForm from '../components/MedForm';
import { Button, Card } from '../components/ui';
import { useData } from '../data/DataProvider';
import { useToday } from '../hooks/useToday';

export function scheduleSummary(med: Medication): string {
  const times = med.times_of_day.join(', ');
  if (med.days_off === 0) return `Daily · ${times}`;
  if (med.days_on === 1 && med.days_off === 1) return `Every other day · ${times}`;
  return `${med.days_on} on / ${med.days_off} off · ${times}`;
}

export function statusSummary(med: Medication, today: string): string {
  if (med.end_date && today > med.end_date) return 'Ended';
  const day = packDay(med, today);
  if (!day) return 'Not started yet';
  if (med.days_off === 0) return 'Daily dose';
  if (day.on) return `On day ${day.dayInCycle} of ${med.days_on + med.days_off}`;
  const breakDay = day.dayInCycle - med.days_on;
  const restart = nextRestart(med, today);
  return `Break day ${breakDay} of ${med.days_off}${restart ? ` — restarts ${restart}` : ''}`;
}

function MedRow({ med, today, onEdit }: { med: Medication; today: string; onEdit: () => void }) {
  const { data } = useData();
  const logs = data?.medLogs ?? [];
  const from = supplyFrom(med, logs, today);
  const runOut = runOutDate(med, from);
  return (
    <li className="med-row">
      <span className={`sw med-color sw-${med.color ?? 'sage'}`} aria-hidden />
      <div className="med-row-main">
        <NavLink to={`/meds/${med.id}`} className="med-name">
          {med.name} <small>{med.dose}</small>
        </NavLink>
        <div className="med-sub">{scheduleSummary(med)}</div>
        <div className="med-sub">{statusSummary(med, today)}</div>
        <div className="med-sub">
          {med.stock_qty} left{runOut ? ` · runs out ~${runOut}` : ''}
        </div>
      </div>
      <Button variant="ghost" onClick={onEdit}>
        Edit
      </Button>
    </li>
  );
}

export default function MedsPage() {
  const { data, run } = useData();
  const today = useToday();
  const [editing, setEditing] = useState<Medication | 'new' | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const meds = data?.meds ?? [];
  const active = meds.filter((m) => !m.archived);
  const archived = meds.filter((m) => m.archived);

  return (
    <div className="meds-page">
      <div className="row space-between">
        <h1 className="retro">Meds</h1>
        <Button onClick={() => setEditing('new')}>+ Add medication</Button>
      </div>
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}
      {active.length === 0 ? (
        <Card className="empty">
          <p>No medications yet. Add your first one!</p>
        </Card>
      ) : (
        <ul className="med-list">
          {active.map((m) => (
            <MedRow key={m.id} med={m} today={today} onEdit={() => setEditing(m)} />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <>
          <Button variant="ghost" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </Button>
          {showArchived && (
            <ul className="med-list archived">
              {archived.map((m) => (
                <li key={m.id} className="med-row">
                  <span className={`sw med-color sw-${m.color ?? 'sage'}`} aria-hidden />
                  <div className="med-row-main">
                    <span className="med-name">{m.name}</span>
                    <div className="med-sub">{scheduleSummary(m)}</div>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      void run((r) => r.setMedArchived(m.id, false)).catch((e) =>
                        setErr(e instanceof Error ? e.message : 'Failed'),
                      )
                    }
                  >
                    Unarchive
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <MedForm
          med={editing === 'new' ? null : editing}
          today={today}
          onSave={async (m) => {
            try {
              await run((r) => r.saveMedication(m));
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Failed');
              throw e;
            }
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
