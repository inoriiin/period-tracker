import { useMemo, useState, type ReactNode } from 'react';
import { diffDays } from '@shared/dates.ts';
import { fertileInfoForDate, pregnancyChance, type Phase } from '@shared/prediction.ts';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import type { ActivityLog, ActivityType, FlowLevel } from '../data/types';
import { Button, ChipGroup, Field, Segmented } from './ui';

const SYMPTOMS = [
  'cramps',
  'headache',
  'bloating',
  'mood swings',
  'fatigue',
  'acne',
  'cravings',
  'back pain',
  'tender breasts',
  'nausea',
];
const MOODS = ['happy', 'calm', 'sad', 'irritable', 'anxious', 'energetic', 'tired'];
const FLOWS: { value: FlowLevel; label: string }[] = [
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
];
const SHORT_DISCLAIMER =
  'Estimates only. This app is not medical advice and is not a reliable form of birth control. Talk to a doctor for health decisions.';
const CHANCE_LABEL = { low: 'Low', medium: 'Medium', high: 'High' } as const;
const CHANCE_ICON = { low: '○', medium: '◐', high: '●' } as const;

const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

function useDayInfo(date: string): { cycleDay: number | null; phase: Phase | null } {
  const { prediction, periodDates, today } = usePrediction();
  const { data } = useData();
  return useMemo(() => {
    const anchor = prediction.lastPeriodStart ?? today;
    const cycleDay = date >= anchor ? diffDays(anchor, date) + 1 : null;
    const isPeriod = (data?.periodDays ?? []).some(
      (p) => p.date <= date && date === p.date,
    );
    const w = fertileInfoForDate(date, periodDates, prediction);
    let phase: Phase;
    if (isPeriod) phase = 'menstrual';
    else if (date < w.fertileStart) phase = 'follicular';
    else if (date <= w.fertileEnd) phase = 'fertile';
    else phase = 'luteal';
    return { cycleDay, phase };
  }, [date, prediction, periodDates, today, data]);
}

function ChanceBadge({ activity, date }: { activity: ActivityLog; date: string }) {
  const { prediction, periodDates } = usePrediction();
  const rating = pregnancyChance(
    {
      type: activity.type,
      protection: activity.protection,
      condom_failure: activity.condom_failure,
    },
    date,
    periodDates,
    prediction,
  );
  if (!rating) return null;
  return (
    <div className={`chance chance-${rating}`}>
      <span>
        Pregnancy chance: <b>{CHANCE_LABEL[rating]}</b>{' '}
        <span aria-hidden>{CHANCE_ICON[rating]}</span>
      </span>
      <small>{SHORT_DISCLAIMER}</small>
    </div>
  );
}

interface ActivityForm {
  id?: string;
  type: ActivityType;
  protection: 'protected' | 'unprotected' | null;
  withdrawal: boolean;
  emergency_contraception: boolean;
  condom_failure: boolean;
  time: string;
  note: string;
}

const emptyActivity: ActivityForm = {
  type: 'vaginal',
  protection: 'unprotected',
  withdrawal: false,
  emergency_contraception: false,
  condom_failure: false,
  time: '',
  note: '',
};

export default function DaySheet({
  date,
  medsSection,
}: {
  date: string;
  /** Phase 6 slot: rendered inside the sheet (e.g. med doses for the day). */
  medsSection?: ReactNode;
}) {
  const { data, run } = useData();
  const { prediction } = usePrediction();
  const { cycleDay, phase } = useDayInfo(date);

  const periodRow = data?.periodDays.find((p) => p.date === date) ?? null;
  const noteRow = data?.notes.find((n) => n.date === date) ?? null;
  const dayActivities = (data?.activities ?? []).filter((a) => a.date === date);

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [isPeriod, setIsPeriod] = useState<boolean | null>(null);
  const [pDirty, setPDirty] = useState(false);
  const [flow, setFlow] = useState<FlowLevel | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [pMood, setPMood] = useState<string[]>([]);
  const [pNote, setPNote] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState(date);
  const [nDirty, setNDirty] = useState(false);
  const [note, setNote] = useState<string>('');
  const [nMood, setNMood] = useState<string[]>([]);
  const [act, setAct] = useState<ActivityForm | null>(null);

  const period = isPeriod ?? !!periodRow;
  const flowVal = pDirty ? flow : (periodRow?.flow_level ?? null);
  const symVal = pDirty ? symptoms : (periodRow?.symptoms ?? []);
  const pMoodVal = pDirty ? pMood : (periodRow?.mood ?? []);
  const pNoteVal = pDirty ? pNote : (periodRow?.note ?? '');
  const noteVal = nDirty ? note : (noteRow?.note ?? '');
  const nMoodVal = nDirty ? nMood : (noteRow?.mood ?? []);

  const dirty =
    <A extends unknown[]>(fn: (...a: A) => void) =>
    (...a: A) => {
      if (!pDirty) {
        setFlow(periodRow?.flow_level ?? null);
        setSymptoms(periodRow?.symptoms ?? []);
        setPMood(periodRow?.mood ?? []);
        setPNote(periodRow?.note ?? '');
        setPDirty(true);
      }
      fn(...a);
    };
  const nDirty_ =
    <A extends unknown[]>(fn: (...a: A) => void) =>
    (...a: A) => {
      if (!nDirty) {
        setNote(noteRow?.note ?? '');
        setNMood(noteRow?.mood ?? []);
        setNDirty(true);
      }
      fn(...a);
    };

  async function go(fn: Parameters<typeof run>[0]) {
    setBusy(true);
    setErr(null);
    try {
      await run(fn);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const niceDate = new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="day-sheet">
      <header className="day-head">
        <h2>{niceDate}</h2>
        <p className="day-meta">
          {cycleDay !== null && <>Cycle day {cycleDay} · </>}
          {phase && <span className={`phase-tag phase-${phase}`}>{phase}</span>}
          {prediction.isDefault && <span className="hint"> · default estimate</span>}
        </p>
      </header>

      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}

      <section className="sheet-section">
        <h3>Period</h3>
        <label className="row-check">
          <input
            type="checkbox"
            checked={period}
            onChange={(e) => {
              const on = e.target.checked;
              setIsPeriod(on);
              void go((r) =>
                on
                  ? r.upsertPeriodDay({
                      date,
                      flow_level: flowVal,
                      symptoms: symVal,
                      mood: pMoodVal,
                      note: pNoteVal || null,
                    })
                  : r.deletePeriodDay(date),
              );
            }}
          />
          Period day
        </label>
        {period && (
          <>
            <Segmented
              label="Flow"
              options={FLOWS}
              value={flowVal}
              onChange={dirty((v) => {
                setFlow(v);
                void go((r) =>
                  r.upsertPeriodDay({
                    date,
                    flow_level: v,
                    symptoms: symVal,
                    mood: pMoodVal,
                    note: pNoteVal || null,
                  }),
                );
              })}
            />
            <Field label="Symptoms">
              <ChipGroup
                options={SYMPTOMS}
                selected={symVal}
                onToggle={dirty((o) => setSymptoms(toggle(symVal, o)))}
              />
            </Field>
            <Field label="Mood">
              <ChipGroup
                options={MOODS}
                selected={pMoodVal}
                onToggle={dirty((o) => setPMood(toggle(pMoodVal, o)))}
              />
            </Field>
            <Field label="Period note" htmlFor="p-note">
              <textarea
                id="p-note"
                value={pNoteVal}
                onChange={dirty((e) => setPNote(e.target.value))}
                rows={2}
              />
            </Field>
            <Button
              disabled={busy}
              onClick={() =>
                void go((r) =>
                  r.upsertPeriodDay({
                    date,
                    flow_level: flowVal,
                    symptoms: symVal,
                    mood: pMoodVal,
                    note: pNoteVal || null,
                  }),
                )
              }
            >
              Save period details
            </Button>
            <Field label="Log a range (this day → end)" htmlFor="range-end">
              <div className="row">
                <input
                  id="range-end"
                  type="date"
                  value={rangeEnd}
                  min={date}
                  onChange={(e) => setRangeEnd(e.target.value)}
                />
                <Button
                  disabled={busy || rangeEnd < date}
                  onClick={() =>
                    void go((r) => r.setPeriodRange(date, rangeEnd))
                  }
                >
                  Log range
                </Button>
              </div>
            </Field>
          </>
        )}
      </section>

      <section className="sheet-section">
        <h3>Daily note</h3>
        <Field label="Note" htmlFor="d-note">
          <textarea
            id="d-note"
            value={noteVal}
            onChange={nDirty_((e) => setNote(e.target.value))}
            rows={3}
            placeholder="How was today?"
          />
        </Field>
        <Field label="Mood">
          <ChipGroup
            options={MOODS}
            selected={nMoodVal}
            onToggle={nDirty_((o) => setNMood(toggle(nMoodVal, o)))}
          />
        </Field>
        <div className="row">
          <Button
            disabled={busy || (!noteVal && nMoodVal.length === 0)}
            onClick={() =>
              void go((r) =>
                r.upsertDayNote({ date, note: noteVal, mood: nMoodVal }),
              )
            }
          >
            Save note
          </Button>
          {noteRow && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void go((r) => r.deleteDayNote(date))}
            >
              Delete note
            </Button>
          )}
        </div>
      </section>

      <section className="sheet-section">
        <h3>Activity</h3>
        {dayActivities.map((a) => (
          <div key={a.id} className="activity-row">
            <div>
              <b>{a.type}</b>
              {a.time && <span> · {a.time}</span>}
              {a.protection && <span> · {a.protection}</span>}
              {a.withdrawal && <span> · withdrawal</span>}
              {a.emergency_contraception && <span> · EC</span>}
              {a.note && <span> · {a.note}</span>}
            </div>
            <ChanceBadge activity={a} date={date} />
            <div className="row">
              <Button
                variant="ghost"
                onClick={() =>
                  setAct({
                    id: a.id,
                    type: a.type,
                    protection: a.protection,
                    withdrawal: a.withdrawal,
                    emergency_contraception: a.emergency_contraception,
                    condom_failure: a.condom_failure,
                    time: a.time ?? '',
                    note: a.note ?? '',
                  })
                }
              >
                Edit
              </Button>
              <Button
                variant="danger"
                onClick={() => void go((r) => r.deleteActivity(a.id))}
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
        {act === null ? (
          <Button variant="ghost" onClick={() => setAct({ ...emptyActivity })}>
            + Add activity
          </Button>
        ) : (
          <form
            className="activity-form"
            onSubmit={(e) => {
              e.preventDefault();
              const a = act;
              void go((r) =>
                r.saveActivity({
                  id: a.id,
                  date,
                  type: a.type,
                  protection: a.type === 'vaginal' ? a.protection : null,
                  withdrawal: a.type === 'vaginal' ? a.withdrawal : false,
                  emergency_contraception:
                    a.type === 'vaginal' ? a.emergency_contraception : false,
                  condom_failure: a.type === 'vaginal' ? a.condom_failure : false,
                  time: a.time || null,
                  note: a.note || null,
                }),
              );
              setAct(null);
            }}
          >
            <Segmented
              label="Type"
              options={[
                { value: 'vaginal', label: 'Vaginal sex' },
                { value: 'oral', label: 'Oral sex' },
                { value: 'masturbation', label: 'Masturbation' },
                { value: 'other', label: 'Other / none' },
              ]}
              value={act.type}
              onChange={(v) => v && setAct({ ...act, type: v })}
            />
            {act.type === 'vaginal' && (
              <>
                <Segmented
                  label="Protection"
                  options={[
                    { value: 'protected', label: 'Protected' },
                    { value: 'unprotected', label: 'Unprotected' },
                  ]}
                  value={act.protection}
                  onChange={(v) => setAct({ ...act, protection: v })}
                />
                <label className="row-check">
                  <input
                    type="checkbox"
                    checked={act.withdrawal}
                    onChange={(e) => setAct({ ...act, withdrawal: e.target.checked })}
                  />
                  Withdrawal
                </label>
                <label className="row-check">
                  <input
                    type="checkbox"
                    checked={act.emergency_contraception}
                    onChange={(e) =>
                      setAct({ ...act, emergency_contraception: e.target.checked })
                    }
                  />
                  Emergency contraception taken
                </label>
                {act.protection === 'protected' && (
                  <label className="row-check">
                    <input
                      type="checkbox"
                      checked={act.condom_failure}
                      onChange={(e) =>
                        setAct({ ...act, condom_failure: e.target.checked })
                      }
                    />
                    Condom failure
                  </label>
                )}
              </>
            )}
            <div className="row">
              <Field label="Time (optional)" htmlFor="act-time">
                <input
                  id="act-time"
                  type="time"
                  value={act.time}
                  onChange={(e) => setAct({ ...act, time: e.target.value })}
                />
              </Field>
              <Field label="Note (optional)" htmlFor="act-note">
                <input
                  id="act-note"
                  type="text"
                  value={act.note}
                  onChange={(e) => setAct({ ...act, note: e.target.value })}
                />
              </Field>
            </div>
            <div className="row">
              <Button type="submit" disabled={busy}>
                {act.id ? 'Save' : 'Add'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setAct(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </section>

      {medsSection && <section className="sheet-section">{medsSection}</section>}
    </div>
  );
}
