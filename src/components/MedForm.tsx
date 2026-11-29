import { useState } from 'react';
import type { Medication } from '../data/types';
import { Button, Field, Modal, Segmented } from './ui';

const FORMS = ['pill', 'capsule', 'liquid', 'injection', 'patch', 'other'];
const COLORS = ['rose', 'blue', 'sage', 'butter', 'lavender', 'peach'];
const PRESETS = [
  { key: 'continuous', label: 'Continuous', on: 1, off: 0 },
  { key: '21-7', label: '21 on / 7 off', on: 21, off: 7 },
  { key: 'eod', label: 'Every other day', on: 1, off: 1 },
  { key: 'custom', label: 'Custom', on: 7, off: 0 },
] as const;

type Preset = (typeof PRESETS)[number]['key'];

interface FormState {
  name: string;
  dose: string;
  form: string;
  color: string;
  instructions: string;
  notes: string;
  start_date: string;
  cycle_start: string;
  end_date: string;
  times: string[];
  preset: Preset;
  days_on: number;
  days_off: number;
  stock_qty: number;
  doses_per_intake: number;
}

function fromMed(med: Medication | null, today: string): FormState {
  if (!med) {
    return {
      name: '',
      dose: '',
      form: 'pill',
      color: 'rose',
      instructions: '',
      notes: '',
      start_date: today,
      cycle_start: today,
      end_date: '',
      times: ['08:00'],
      preset: 'continuous',
      days_on: 1,
      days_off: 0,
      stock_qty: 0,
      doses_per_intake: 1,
    };
  }
  const preset =
    PRESETS.find((p) => p.on === med.days_on && p.off === med.days_off)?.key ?? 'custom';
  return {
    name: med.name,
    dose: med.dose,
    form: med.form ?? 'pill',
    color: med.color ?? 'rose',
    instructions: med.instructions ?? '',
    notes: med.notes ?? '',
    start_date: med.start_date,
    cycle_start: med.cycle_start,
    end_date: med.end_date ?? '',
    times: med.times_of_day.length ? [...med.times_of_day] : ['08:00'],
    preset,
    days_on: med.days_on,
    days_off: med.days_off,
    stock_qty: med.stock_qty,
    doses_per_intake: med.doses_per_intake,
  };
}

export default function MedForm({
  med,
  today,
  onSave,
  onClose,
}: {
  med: Medication | null;
  today: string;
  onSave: (m: Partial<Medication> & { name: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [f, setF] = useState<FormState>(() => fromMed(med, today));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setF((s) => ({ ...s, [k]: v }));

  const preset = PRESETS.find((p) => p.key === f.preset)!;
  const daysOn = f.preset === 'custom' ? f.days_on : preset.on;
  const daysOff = f.preset === 'custom' ? f.days_off : preset.off;
  const valid =
    f.name.trim() !== '' &&
    f.times.length >= 1 &&
    f.times.every((t) => /^\d{2}:\d{2}$/.test(t)) &&
    daysOn >= 1 &&
    daysOff >= 0;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await onSave({
        id: med?.id,
        name: f.name.trim(),
        dose: f.dose.trim(),
        form: f.form || null,
        color: f.color,
        instructions: f.instructions.trim() || null,
        notes: f.notes.trim() || null,
        start_date: f.start_date,
        cycle_start: f.cycle_start || f.start_date,
        end_date: f.end_date || null,
        times_of_day: [...f.times].sort(),
        days_on: daysOn,
        days_off: daysOff,
        stock_qty: f.stock_qty,
        doses_per_intake: f.doses_per_intake > 0 ? f.doses_per_intake : 1,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={med ? 'Edit medication' : 'Add medication'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Name (required)" htmlFor="mf-name">
          <input
            id="mf-name"
            value={f.name}
            onChange={(e) => set('name', e.target.value)}
            required
          />
        </Field>
        <div className="row">
          <Field label="Dose / strength" htmlFor="mf-dose">
            <input
              id="mf-dose"
              value={f.dose}
              onChange={(e) => set('dose', e.target.value)}
              placeholder="e.g. 500 mg"
            />
          </Field>
          <Field label="Form" htmlFor="mf-form">
            <select id="mf-form" value={f.form} onChange={(e) => set('form', e.target.value)}>
              {FORMS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Color tag">
          <div className="swatches" role="radiogroup" aria-label="Color tag">
            {COLORS.map((c) => (
              <label key={c} className="swatch">
                <input
                  type="radio"
                  name="mf-color"
                  checked={f.color === c}
                  onChange={() => set('color', c)}
                />
                <span className={`sw sw-${c}`} /> {c}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Notes" htmlFor="mf-notes">
          <input id="mf-notes" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="row">
          <Field label="Start date" htmlFor="mf-start">
            <input
              id="mf-start"
              type="date"
              value={f.start_date}
              onChange={(e) => set('start_date', e.target.value)}
            />
          </Field>
          <Field label="Cycle starts on" htmlFor="mf-cstart">
            <input
              id="mf-cstart"
              type="date"
              value={f.cycle_start}
              onChange={(e) => set('cycle_start', e.target.value)}
            />
          </Field>
          <Field label="End date (optional)" htmlFor="mf-end">
            <input
              id="mf-end"
              type="date"
              value={f.end_date}
              onChange={(e) => set('end_date', e.target.value)}
            />
          </Field>
        </div>
        <Field label="Times of day (at least one)">
          {f.times.map((t, i) => (
            <div key={i} className="row">
              <input
                type="time"
                aria-label={`Dose time ${i + 1}`}
                value={t}
                onChange={(e) =>
                  set('times', f.times.map((x, j) => (j === i ? e.target.value : x)))
                }
              />
              {f.times.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => set('times', f.times.filter((_, j) => j !== i))}
                >
                  Remove
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="ghost" onClick={() => set('times', [...f.times, '20:00'])}>
            + Add time
          </Button>
        </Field>
        <Segmented
          label="Schedule"
          options={PRESETS.map((p) => ({ value: p.key, label: p.label }))}
          value={f.preset}
          onChange={(v) => v && set('preset', v)}
        />
        {f.preset === 'custom' && (
          <div className="row">
            <Field label="Days on" htmlFor="mf-on">
              <input
                id="mf-on"
                type="number"
                min={1}
                value={f.days_on}
                onChange={(e) => set('days_on', Math.max(1, Number(e.target.value) || 1))}
              />
            </Field>
            <Field label="Days off" htmlFor="mf-off">
              <input
                id="mf-off"
                type="number"
                min={0}
                value={f.days_off}
                onChange={(e) => set('days_off', Math.max(0, Number(e.target.value) || 0))}
              />
            </Field>
          </div>
        )}
        <Field label="Instructions (e.g. take with food)" htmlFor="mf-instr">
          <input
            id="mf-instr"
            value={f.instructions}
            onChange={(e) => set('instructions', e.target.value)}
          />
        </Field>
        <div className="row">
          <Field label="Stock (pills left)" htmlFor="mf-stock">
            <input
              id="mf-stock"
              type="number"
              min={0}
              step="any"
              value={f.stock_qty}
              onChange={(e) => set('stock_qty', Number(e.target.value) || 0)}
            />
          </Field>
          <Field label="Units per intake" htmlFor="mf-dpi">
            <input
              id="mf-dpi"
              type="number"
              min={0.5}
              step="any"
              value={f.doses_per_intake}
              onChange={(e) => set('doses_per_intake', Number(e.target.value) || 1)}
            />
          </Field>
        </div>
        {err && (
          <p className="inline-error" role="alert">
            {err}
          </p>
        )}
        <div className="row">
          <Button type="submit" disabled={!valid || busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
