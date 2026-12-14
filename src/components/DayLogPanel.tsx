import { useMemo, useState } from 'react';
import {
  CATEGORIES,
  categoryById,
  orderedCategories,
  type CategoryDef,
  type TagDef,
} from '../content/categories';
import { useData } from '../data/DataProvider';
import type { DayLog, FlowLevel } from '../data/types';
import { Button, Field, Segmented } from './ui';

const FLOWS: { value: FlowLevel; label: string }[] = [
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
];

const hasTags = (tags: Record<string, string[]>) =>
  Object.values(tags).some((v) => v.length > 0);

function sortedCats(settings: { ui_prefs?: { categories?: { order?: string[]; hidden?: string[] } } } | null) {
  return orderedCategories(settings?.ui_prefs?.categories ?? {});
}

export default function DayLogPanel({ date }: { date: string }) {
  const { data, run } = useData();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const dayLog = data?.dayLogs.find((l) => l.date === date);
  const tags = dayLog?.tags ?? {};
  const noteRow = data?.notes.find((n) => n.date === date);
  const periodRow = data?.periodDays.find((p) => p.date === date);
  const hideOvulation = data?.settings?.hide_ovulation ?? false;

  const cats = useMemo(() => sortedCats(data?.settings ?? null), [data]);

  const save = (fn: Parameters<typeof run>[0]) =>
    run(fn).catch((e) => setErr(e instanceof Error ? e.message : 'Failed to save'));

  /** Persist a new tags object; drop the row when nothing remains. */
  const saveTags = (newTags: Record<string, string[]>) => {
    const weight = dayLog?.weight_kg ?? null;
    if (!hasTags(newTags) && weight === null) {
      void save((r) => r.deleteDayLog(date));
    } else {
      void save((r) => r.upsertDayLog({ date, tags: newTags, weight_kg: weight }));
    }
  };

  const toggleTag = (cat: CategoryDef, tag: TagDef) => {
    const cur = tags[cat.id] ?? [];
    let next: string[];
    if (cur.includes(tag.id)) {
      next = cur.filter((t) => t !== tag.id);
    } else if (tag.exclusive || cat.single) {
      next = [tag.id];
    } else {
      // adding a normal tag clears the exclusive ('none') tag
      next = [...cur.filter((t) => !cat.tags.find((x) => x.id === t)?.exclusive), tag.id];
    }
    const newTags = { ...tags };
    if (next.length) newTags[cat.id] = next;
    else delete newTags[cat.id];
    saveTags(newTags);
  };

  const filteredCats = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = cats;
    if (hideOvulation) list = list.filter((c) => c.id !== 'ovulation_test');
    if (!s) return list;
    return list
      .map((c) => ({ ...c, tags: c.tags.filter((t) => t.label.toLowerCase().includes(s)) }))
      .filter((c) => c.tags.length > 0);
  }, [cats, q, hideOvulation]);

  return (
    <div className="day-log">
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}

      <div className="row space-between">
        <Field label="Search tags" htmlFor="dl-search">
          <input
            id="dl-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
          />
        </Field>
        <Button variant="ghost" onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
          Edit categories
        </Button>
      </div>

      {editing && <CategoryEditor onClose={() => setEditing(false)} />}

      {filteredCats.map((cat) => (
        <section key={cat.id} className="cat-section">
          <h3 className="cat-title">{cat.title}</h3>
          <div className="chip-group">
            {cat.tags.map((tag) => {
              const on = (tags[cat.id] ?? []).includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`chip tag-chip ${on ? 'chip-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggleTag(cat, tag)}
                >
                  <span aria-hidden>{tag.icon}</span> {tag.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <section className="cat-section">
        <h3 className="cat-title">Weight</h3>
        <WeightEditor date={date} dayLog={dayLog} onSave={save} />
      </section>

      <section className="cat-section">
        <h3 className="cat-title">Notes</h3>
        <NoteEditor date={date} note={noteRow?.note ?? ''} onSave={save} />
      </section>

      {periodRow && (
        <section className="cat-section">
          <h3 className="cat-title">Flow</h3>
          <Segmented
            label="Flow level"
            options={FLOWS}
            value={periodRow.flow_level}
            onChange={(v) =>
              void save((r) =>
                r.upsertPeriodDay({ ...periodRow, flow_level: v }),
              )
            }
          />
        </section>
      )}
    </div>
  );
}

function WeightEditor({
  date,
  dayLog,
  onSave,
}: {
  date: string;
  dayLog: DayLog | undefined;
  onSave: (fn: Parameters<ReturnType<typeof useData>['run']>[0]) => void;
}) {
  const [v, setV] = useState<string | null>(null);
  const val = v ?? (dayLog?.weight_kg != null ? String(dayLog.weight_kg) : '');
  return (
    <div className="row">
      <Field label="Weight (kg)" htmlFor={`w-${date}`}>
        <input
          id={`w-${date}`}
          type="number"
          step="0.1"
          min={0}
          inputMode="decimal"
          value={val}
          onChange={(e) => setV(e.target.value)}
        />
      </Field>
      <Button
        disabled={val === (dayLog?.weight_kg != null ? String(dayLog.weight_kg) : '')}
        onClick={() => {
          const n = Number(val);
          onSave((r) =>
            r.upsertDayLog({
              date,
              tags: dayLog?.tags ?? {},
              weight_kg: val === '' || !Number.isFinite(n) ? null : n,
            }),
          );
          setV(null);
        }}
      >
        Save
      </Button>
      {dayLog?.weight_kg != null && (
        <Button
          variant="danger"
          onClick={() => {
            onSave((r) =>
              hasTags(dayLog.tags)
                ? r.upsertDayLog({ date, tags: dayLog.tags, weight_kg: null })
                : r.deleteDayLog(date),
            );
            setV('');
          }}
        >
          Delete
        </Button>
      )}
    </div>
  );
}

function NoteEditor({
  date,
  note,
  onSave,
}: {
  date: string;
  note: string;
  onSave: (fn: Parameters<ReturnType<typeof useData>['run']>[0]) => void;
}) {
  const [v, setV] = useState<string | null>(null);
  const val = v ?? note;
  return (
    <>
      <Field label="Note" htmlFor={`n-${date}`}>
        <textarea
          id={`n-${date}`}
          rows={3}
          value={val}
          placeholder="How was today?"
          onChange={(e) => setV(e.target.value)}
        />
      </Field>
      <div className="row">
        <Button
          disabled={val === note || !val.trim()}
          onClick={() => {
            onSave((r) => r.upsertDayNote({ date, note: val, mood: [] }));
            setV(null);
          }}
        >
          Save note
        </Button>
        {note !== '' && (
          <Button variant="danger" onClick={() => onSave((r) => r.deleteDayNote(date))}>
            Delete note
          </Button>
        )}
      </div>
    </>
  );
}

/** Reorder + show/hide the category list, persisted in settings.ui_prefs. */
function CategoryEditor({ onClose }: { onClose: () => void }) {
  const { data, run } = useData();
  const prefs = data?.settings?.ui_prefs?.categories ?? {};
  const [order, setOrder] = useState<string[]>(() => {
    const known = new Set(CATEGORIES.map((c) => c.id));
    return [
      ...(prefs.order ?? []).filter((id) => known.has(id)),
      ...CATEGORIES.map((c) => c.id).filter((id) => !(prefs.order ?? []).includes(id)),
    ];
  });
  const [hidden, setHidden] = useState<string[]>(prefs.hidden ?? []);
  const [err, setErr] = useState<string | null>(null);

  const move = (id: string, dir: -1 | 1) => {
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };

  const save = () =>
    run((r) =>
      r.updateSettings({
        ui_prefs: {
          ...(data?.settings?.ui_prefs ?? {}),
          categories: { order, hidden },
        },
      }),
    )
      .then(onClose)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Failed to save'));

  return (
    <div className="cat-editor" role="group" aria-label="Edit categories">
      <ul className="cat-edit-list">
        {order.map((id, i) => (
          <li key={id} className="cat-edit-row">
            <span className="cat-edit-name">{categoryById.get(id)?.title ?? id}</span>
            <Button variant="ghost" aria-label={`Move ${id} up`} disabled={i === 0} onClick={() => move(id, -1)}>
              ↑
            </Button>
            <Button
              variant="ghost"
              aria-label={`Move ${id} down`}
              disabled={i === order.length - 1}
              onClick={() => move(id, 1)}
            >
              ↓
            </Button>
            <Button
              variant="ghost"
              aria-pressed={hidden.includes(id)}
              onClick={() =>
                setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))
              }
            >
              {hidden.includes(id) ? 'Show' : 'Hide'}
            </Button>
          </li>
        ))}
      </ul>
      {err && <p className="inline-error" role="alert">{err}</p>}
      <div className="row">
        <Button onClick={() => void save()}>Save order</Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
