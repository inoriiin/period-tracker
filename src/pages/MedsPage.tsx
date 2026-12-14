import { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  isPaused,
  nextRestart,
  packDay,
  runOutDate,
  supplyFrom,
  type Medication,
} from '@shared/medSchedule.ts';
import { addDays } from '@shared/dates.ts';
import ExportSheet from '../components/ExportSheet';
import MedForm from '../components/MedForm';
import MedWizard from '../components/MedWizard';
import { Button, Card, Modal } from '../components/ui';
import { useData } from '../data/DataProvider';
import type { MedSortMode } from '../data/types';
import { useToday } from '../hooks/useToday';
import { formatDate } from '../lib/format';
import { SORT_MODES, sortMeds } from '../lib/medSort';

export function scheduleSummary(med: Medication): string {
  const times = med.times_of_day.join(', ');
  if (med.days_off === 0) return `Daily · ${times}`;
  if (med.days_on === 1 && med.days_off === 1) return `Every other day · ${times}`;
  return `${med.days_on} day active, ${med.days_off} day break · ${times}`;
}

export function statusSummary(med: Medication, today: string): string {
  if (isPaused(med, today)) {
    return med.paused_until
      ? `Paused until ${formatDate(med.paused_until)}`
      : 'Paused until you resume';
  }
  if (med.end_date && today > med.end_date) return 'Ended';
  const day = packDay(med, today);
  if (!day) return 'Not started yet';
  if (med.days_off === 0) return 'Daily dose';
  if (day.on) return `On day ${day.dayInCycle} of ${med.days_on + med.days_off}`;
  const breakDay = day.dayInCycle - med.days_on;
  const restart = nextRestart(med, today);
  return `Break day ${breakDay} of ${med.days_off}${restart ? ` — restarts ${formatDate(restart)}` : ''}`;
}

function MedRow({
  med,
  today,
  onEdit,
  onResume,
}: {
  med: Medication;
  today: string;
  onEdit: () => void;
  onResume?: () => void;
}) {
  const { data } = useData();
  const logs = data?.medLogs ?? [];
  const from = supplyFrom(med, logs, today);
  const runOut = runOutDate(med, from);
  const paused = isPaused(med, today);
  return (
    <li className={`med-row ${paused ? 'med-paused' : ''}`}>
      <span className={`sw med-color sw-${med.color ?? 'sage'}`} aria-hidden />
      <div className="med-row-main">
        <NavLink to={`/meds/${med.id}`} className="med-name">
          {med.name} <small>{med.dose}</small>
        </NavLink>
        <div className="med-sub">{scheduleSummary(med)}</div>
        <div className="med-sub">{statusSummary(med, today)}</div>
        {!paused && (
          <div className="med-sub">
            {med.stock_qty} left{runOut ? ` · runs out ~${formatDate(runOut)}` : ''}
          </div>
        )}
      </div>
      {paused && onResume ? (
        <Button variant="ghost" onClick={onResume}>
          Resume
        </Button>
      ) : (
        <Button variant="ghost" onClick={onEdit}>
          Edit
        </Button>
      )}
    </li>
  );
}

function PauseFlow({
  meds,
  today,
  onPause,
  onClose,
}: {
  meds: Medication[];
  today: string;
  onPause: (ids: string[], until: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [days, setDays] = useState(7);
  const [openEnded, setOpenEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const done = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onPause(
        [...sel],
        openEnded ? null : addDays(today, days - 1),
      );
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
      setBusy(false);
    }
  };

  return (
    <Modal title="Pause medications" onClose={onClose}>
      {step === 0 ? (
        <>
          <p className="hint">Which meds should be paused?</p>
          <ul className="pause-list">
            {meds.map((m) => (
              <li key={m.id}>
                <label className="row-check">
                  <input
                    type="checkbox"
                    checked={sel.has(m.id)}
                    onChange={() => toggle(m.id)}
                  />
                  <span>
                    <b>{m.name}</b> <small>{m.dose}</small>
                    <br />
                    <span className="med-sub">{scheduleSummary(m)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <Button variant="primary" disabled={sel.size === 0} onClick={() => setStep(1)}>
            Next ›
          </Button>
        </>
      ) : (
        <>
          <p className="hint">How long should we pause?</p>
          <label className="row-check">
            <input
              type="checkbox"
              checked={openEnded}
              onChange={(e) => setOpenEnded(e.target.checked)}
            />
            Pause until I resume
          </label>
          {!openEnded && (
            <div className="row pause-days">
              <Button variant="ghost" onClick={() => setDays((d) => Math.max(1, d - 1))}>
                −
              </Button>
              <span>
                for <b>{days}</b> day{days === 1 ? '' : 's'}
              </span>
              <Button variant="ghost" onClick={() => setDays((d) => Math.min(90, d + 1))}>
                +
              </Button>
            </div>
          )}
          {err && (
            <p className="inline-error" role="alert">
              {err}
            </p>
          )}
          <div className="row">
            <Button variant="ghost" onClick={() => setStep(0)}>
              ‹ Back
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void done()}>
              {busy ? 'Pausing…' : 'Done'}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function SortSheet({
  mode,
  meds,
  onPick,
  onCustomSave,
  onClose,
}: {
  mode: MedSortMode;
  meds: Medication[];
  onPick: (m: MedSortMode) => void;
  onCustomSave: (orderedIds: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [order, setOrder] = useState(() => meds.map((m) => m.id));
  const [busy, setBusy] = useState(false);
  const medById = new Map(meds.map((m) => [m.id, m]));

  const move = (i: number, dir: -1 | 1) =>
    setOrder((o) => {
      const n = [...o];
      const j = i + dir;
      if (j < 0 || j >= n.length) return o;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  return (
    <Modal title="Sort medications" onClose={onClose}>
      <div className="sort-list" role="radiogroup" aria-label="Sort order">
        {SORT_MODES.map((s) => (
          <label key={s.value} className="row-check">
            <input
              type="radio"
              name="med-sort"
              checked={mode === s.value}
              onChange={() => onPick(s.value)}
            />
            {s.label}
          </label>
        ))}
      </div>
      {mode === 'custom' && (
        <ul className="reorder-list">
          {order.map((id, i) => (
            <li key={id} className="reorder-item">
              <span>{medById.get(id)?.name}</span>
              <span className="edit-btns">
                <Button variant="ghost" aria-label={`Move ${medById.get(id)?.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </Button>
                <Button variant="ghost" aria-label={`Move ${medById.get(id)?.name} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {mode === 'custom' && (
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onCustomSave(order).then(onClose).catch(() => setBusy(false));
          }}
        >
          {busy ? 'Saving…' : 'Save order'}
        </Button>
      )}
    </Modal>
  );
}

export default function MedsPage() {
  const { data, run } = useData();
  const today = useToday();
  const [editing, setEditing] = useState<Medication | null>(null);
  const [wizard, setWizard] = useState(false);
  const [pauseFlow, setPauseFlow] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const meds = data?.meds ?? [];
  const mode: MedSortMode = (data?.settings?.ui_prefs?.med_sort as MedSortMode) ?? 'first_added';
  const sorted = useMemo(
    () => sortMeds(data?.meds ?? [], mode, data?.medLogs ?? []),
    [data, mode],
  );
  const active = sorted.filter((m) => !m.archived);
  const scheduled = active.filter((m) => !isPaused(m, today));
  const paused = active.filter((m) => isPaused(m, today));
  const archived = meds.filter((m) => m.archived);

  const setSort = (m: MedSortMode) =>
    void run((r) =>
      r.updateSettings({ ui_prefs: { ...data!.settings!.ui_prefs, med_sort: m } }),
    ).catch((e) => setErr(e instanceof Error ? e.message : 'Failed'));

  const pause = (ids: string[], until: string | null) =>
    run(async (r) => {
      for (const id of ids) {
        await r.saveMedication({ id, paused_from: today, paused_until: until });
      }
    });

  const resume = (id: string) =>
    run((r) => r.saveMedication({ id, paused_from: null, paused_until: null })).catch(
      (e) => setErr(e instanceof Error ? e.message : 'Failed'),
    );

  const saveCustomOrder = (orderedIds: string[]) =>
    run(async (r) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await r.saveMedication({ id: orderedIds[i], sort_order: i });
      }
    });

  return (
    <div className="meds-page">
      <div className="row space-between meds-head">
        <h1 className="retro">Meds</h1>
        <div className="row meds-head-btns">
          <Button variant="ghost" aria-label="Share or export" onClick={() => setExportOpen(true)}>
            ↑ Share
          </Button>
          <Button variant="ghost" onClick={() => setSortOpen(true)}>
            Sort
          </Button>
          <Button variant="ghost" onClick={() => setPauseFlow(true)}>
            Pause
          </Button>
          <Button onClick={() => setWizard(true)}>+ Add</Button>
        </div>
      </div>
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}

      {scheduled.length === 0 && paused.length === 0 ? (
        <Card className="empty">
          <p>No medications yet. Add your first one!</p>
        </Card>
      ) : (
        <>
          {scheduled.length > 0 && (
            <>
              <h2 className="meds-section">Scheduled ({scheduled.length})</h2>
              <ul className="med-list">
                {scheduled.map((m) => (
                  <MedRow key={m.id} med={m} today={today} onEdit={() => setEditing(m)} />
                ))}
              </ul>
            </>
          )}
          {paused.length > 0 && (
            <>
              <div className="row space-between">
                <h2 className="meds-section">Paused ({paused.length})</h2>
                <Button
                  variant="ghost"
                  onClick={() =>
                    void run(async (r) => {
                      for (const m of paused) {
                        await r.saveMedication({
                          id: m.id,
                          paused_from: null,
                          paused_until: null,
                        });
                      }
                    }).catch((e) => setErr(e instanceof Error ? e.message : 'Failed'))
                  }
                >
                  Resume all
                </Button>
              </div>
              <ul className="med-list">
                {paused.map((m) => (
                  <MedRow
                    key={m.id}
                    med={m}
                    today={today}
                    onEdit={() => setEditing(m)}
                    onResume={() => void resume(m.id)}
                  />
                ))}
              </ul>
            </>
          )}
        </>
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
          med={editing}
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
      {wizard && (
        <MedWizard
          today={today}
          onSave={async (m) => {
            await run((r) => r.saveMedication(m));
          }}
          onClose={() => setWizard(false)}
        />
      )}
      {pauseFlow && (
        <PauseFlow meds={scheduled} today={today} onPause={pause} onClose={() => setPauseFlow(false)} />
      )}
      {sortOpen && (
        <SortSheet
          mode={mode}
          meds={active}
          onPick={setSort}
          onCustomSave={saveCustomOrder}
          onClose={() => setSortOpen(false)}
        />
      )}
      {exportOpen && <ExportSheet onClose={() => setExportOpen(false)} />}
    </div>
  );
}

