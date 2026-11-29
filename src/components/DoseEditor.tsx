import { useState } from 'react';
import { nowTimeInTz, zonedDateTimeToISO } from '@shared/dates.ts';
import { useData } from '../data/DataProvider';
import type { MedLog, Medication } from '../data/types';
import { Button, Field, Modal } from './ui';

export type DoseStatus = 'taken' | 'skipped' | 'missed';

export default function DoseEditor({
  med,
  date,
  slot,
  log,
  today,
  onClose,
}: {
  med: Medication;
  date: string;
  /** Scheduled slot this editor is bound to ('HH:MM'). */
  slot: string;
  log: MedLog | undefined;
  today: string;
  onClose: () => void;
}) {
  const { data, run } = useData();
  const tz = data?.settings?.timezone ?? 'Asia/Manila';
  const [status, setStatus] = useState<DoseStatus | 'clear'>(log?.status ?? 'taken');
  const [takenDate, setTakenDate] = useState(date);
  const [takenTime, setTakenTime] = useState(
    date === today ? nowTimeInTz(tz) : slot,
  );
  const [note, setNote] = useState(log?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      if (status === 'clear') {
        if (log) await run((r) => r.deleteMedLog(log.id));
      } else {
        await run((r) =>
          r.upsertMedLog({
            med_id: med.id,
            date,
            scheduled_time: slot,
            status,
            taken_at:
              status === 'taken'
                ? zonedDateTimeToISO(takenDate, takenTime, tz)
                : null,
            note: note || null,
          }),
        );
      }
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${med.name} — ${date} ${slot}`} onClose={onClose}>
      <fieldset className="segmented">
        <legend>Status</legend>
        <div className="segmented-row" role="group" aria-label="Status">
          {(['taken', 'skipped', 'missed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${status === s ? 'chip-on' : ''}`}
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
            >
              {s}
            </button>
          ))}
          {log && (
            <button
              type="button"
              className={`chip ${status === 'clear' ? 'chip-on' : ''}`}
              aria-pressed={status === 'clear'}
              onClick={() => setStatus('clear')}
            >
              clear
            </button>
          )}
        </div>
      </fieldset>
      {status === 'taken' && (
        <div className="row">
          <Field label="Taken on" htmlFor="de-date">
            <input
              id="de-date"
              type="date"
              value={takenDate}
              onChange={(e) => setTakenDate(e.target.value)}
            />
          </Field>
          <Field label="At" htmlFor="de-time">
            <input
              id="de-time"
              type="time"
              value={takenTime}
              onChange={(e) => setTakenTime(e.target.value)}
            />
          </Field>
        </div>
      )}
      <Field label="Note" htmlFor="de-note">
        <input id="de-note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}
      <div className="row">
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
