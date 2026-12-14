import { useState } from 'react';
import { cycleStartForPackDay } from '@shared/medSchedule.ts';
import type { Medication } from '../data/types';
import { Button, Field, Segmented } from './ui';

const FORMS = [
  { value: 'pill', label: 'Tablet', icon: '💊' },
  { value: 'capsule', label: 'Capsule', icon: '🫧' },
  { value: 'liquid', label: 'Liquid', icon: '🧴' },
  { value: 'injection', label: 'Injection', icon: '💉' },
  { value: 'patch', label: 'Patch', icon: '🩹' },
  { value: 'other', label: 'Other', icon: '✨' },
];
const COLORS = ['rose', 'blue', 'sage', 'butter', 'lavender', 'peach'];
const PRESETS = [
  { key: 'daily', label: 'Daily', on: 1, off: 0 },
  { key: '21-7', label: '21 on, 7 off', on: 21, off: 7 },
  { key: 'eod', label: 'Every other day', on: 1, off: 1 },
  { key: 'custom', label: 'Custom', on: 7, off: 0 },
] as const;

type Preset = (typeof PRESETS)[number]['key'];
const STEPS = ['Name', 'Form', 'Schedule', 'Stock'] as const;

export default function MedWizard({
  today,
  onSave,
  onClose,
}: {
  today: string;
  onSave: (m: Partial<Medication> & { name: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [form, setForm] = useState('pill');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [preset, setPreset] = useState<Preset>('daily');
  const [daysOn, setDaysOn] = useState(1);
  const [daysOff, setDaysOff] = useState(0);
  const [startDate, setStartDate] = useState(today);
  const [packDayN, setPackDayN] = useState(1);
  const [endDate, setEndDate] = useState('');
  const [stock, setStock] = useState(0);
  const [perIntake, setPerIntake] = useState(1);
  const [color, setColor] = useState('rose');
  const [instructions, setInstructions] = useState('');
  const [notes, setNotes] = useState('');

  const p = PRESETS.find((x) => x.key === preset)!;
  const on = preset === 'custom' ? daysOn : p.on;
  const off = preset === 'custom' ? daysOff : p.off;

  const valid =
    step === 0 ? name.trim().length > 0
    : step === 2 ? times.length > 0 && dose.trim().length > 0
    : true;

  const setTime = (i: number, v: string) =>
    setTimes((t) => t.map((x, j) => (j === i ? v : x)));

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const cycleStart =
        off > 0 ? cycleStartForPackDay(startDate, packDayN) : startDate;
      await onSave({
        name: name.trim(),
        dose: dose.trim(),
        form,
        color,
        instructions: instructions || null,
        notes: notes || null,
        times_of_day: [...times].sort(),
        days_on: on,
        days_off: off,
        start_date: startDate,
        cycle_start: cycleStart,
        end_date: endDate || null,
        stock_qty: stock,
        doses_per_intake: perIntake,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="picker-backdrop">
      <div className="picker wizard" role="dialog" aria-modal="true" aria-label="Add medication" tabIndex={-1}>
        <div className="picker-head">
          <h2>Add medication</h2>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
        <div className="wizard-progress" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={`wseg ${i <= step ? 'wseg-on' : ''}`} />
          ))}
        </div>
        <p className="wizard-crumbs" aria-label={`Step ${step + 1} of 4: ${STEPS[step]}`}>
          {STEPS.map((s, i) => (
            <span key={s} className={i === step ? 'crumb-on' : 'crumb'}>
              {s}
              {i < STEPS.length - 1 ? ' › ' : ''}
            </span>
          ))}
        </p>
        <div className="picker-scroll">
          {step === 0 && (
            <Field label="Medication name" htmlFor="wz-name">
              <input
                id="wz-name"
                className="big-input"
                placeholder="Type here"
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          )}

          {step === 1 && (
            <div className="form-tiles" role="radiogroup" aria-label="Form">
              {FORMS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  role="radio"
                  aria-checked={form === f.value}
                  className={`form-tile ${form === f.value ? 'form-tile-on' : ''}`}
                  onClick={() => setForm(f.value)}
                >
                  <span className="form-icon" aria-hidden>{f.icon}</span>
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <>
              <Field label="Dose / strength" htmlFor="wz-dose">
                <input
                  id="wz-dose"
                  placeholder="e.g. 30 mcg, 500 mg"
                  value={dose}
                  onChange={(e) => setDose(e.target.value)}
                />
              </Field>
              <Field label="Times of day">
                <div className="times-list">
                  {times.map((t, i) => (
                    <div key={i} className="row">
                      <input
                        type="time"
                        aria-label={`Dose time ${i + 1}`}
                        value={t}
                        onChange={(e) => setTime(i, e.target.value)}
                      />
                      {times.length > 1 && (
                        <Button
                          variant="ghost"
                          aria-label={`Remove time ${i + 1}`}
                          onClick={() => setTimes((x) => x.filter((_, j) => j !== i))}
                        >
                          ✕
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button variant="ghost" onClick={() => setTimes((t) => [...t, '20:00'])}>
                    + Add time
                  </Button>
                </div>
              </Field>
              <Segmented<Preset>
                label="Schedule"
                options={PRESETS.map((x) => ({ value: x.key, label: x.label }))}
                value={preset}
                onChange={(v) => v && setPreset(v)}
              />
              {preset === 'custom' && (
                <div className="row">
                  <Field label="Days on" htmlFor="wz-on">
                    <input
                      id="wz-on"
                      type="number"
                      min={1}
                      value={daysOn}
                      onChange={(e) => setDaysOn(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </Field>
                  <Field label="Days off" htmlFor="wz-off">
                    <input
                      id="wz-off"
                      type="number"
                      min={0}
                      value={daysOff}
                      onChange={(e) => setDaysOff(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </Field>
                </div>
              )}
              <div className="row">
                <Field label="Start date" htmlFor="wz-start">
                  <input
                    id="wz-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </Field>
                <Field label="End date (optional)" htmlFor="wz-end">
                  <input
                    id="wz-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </Field>
              </div>
              {off > 0 && (
                <Field label={`I'm on day N of the pack (1–${on + off})`} htmlFor="wz-pack">
                  <input
                    id="wz-pack"
                    type="number"
                    min={1}
                    max={on + off}
                    value={packDayN}
                    onChange={(e) =>
                      setPackDayN(Math.min(on + off, Math.max(1, Number(e.target.value) || 1)))
                    }
                  />
                </Field>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <div className="row">
                <Field label="Pills/doses in stock" htmlFor="wz-stock">
                  <input
                    id="wz-stock"
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(Math.max(0, Number(e.target.value) || 0))}
                  />
                </Field>
                <Field label="Doses per intake" htmlFor="wz-dpi">
                  <input
                    id="wz-dpi"
                    type="number"
                    min={1}
                    value={perIntake}
                    onChange={(e) => setPerIntake(Math.max(1, Number(e.target.value) || 1))}
                  />
                </Field>
              </div>
              <Field label="Color tag">
                <div className="chips">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`chip sw-${c} ${color === c ? 'chip-on' : ''}`}
                      aria-pressed={color === c}
                      onClick={() => setColor(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Instructions (optional)" htmlFor="wz-inst">
                <input
                  id="wz-inst"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </Field>
              <Field label="Notes (optional)" htmlFor="wz-notes">
                <textarea
                  id="wz-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
            </>
          )}

          {err && (
            <p className="inline-error" role="alert">
              {err}
            </p>
          )}
        </div>
        <div className="picker-head wizard-foot">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            ‹ Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button variant="primary" disabled={!valid} onClick={() => setStep((s) => s + 1)}>
              Next ›
            </Button>
          ) : (
            <Button variant="primary" disabled={busy} onClick={() => void submit()}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
