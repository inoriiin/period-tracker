import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Field } from '../components/ui';
import { useData } from '../data/DataProvider';

interface NoteItem {
  date: string;
  note: string;
  mood: string[];
  kind: 'daily' | 'period';
}

export default function NotesPage() {
  const { data } = useData();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [mood, setMood] = useState('');

  const items = useMemo<NoteItem[]>(() => {
    const all: NoteItem[] = [
      ...(data?.notes ?? [])
        .filter((n) => n.note || n.mood.length)
        .map((n) => ({ date: n.date, note: n.note, mood: n.mood, kind: 'daily' as const })),
      ...(data?.periodDays ?? [])
        .filter((p) => p.note)
        .map((p) => ({
          date: p.date,
          note: p.note ?? '',
          mood: p.mood,
          kind: 'period' as const,
        })),
    ];
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }, [data]);

  const moods = useMemo(
    () => [...new Set(items.flatMap((i) => i.mood))].sort(),
    [items],
  );
  const filtered = items.filter(
    (i) =>
      (!mood || i.mood.includes(mood)) &&
      (!q || i.note.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="notes-page">
      <h1 className="retro">Notes</h1>
      <Card>
        <div className="row">
          <Field label="Search" htmlFor="notes-q">
            <input
              id="notes-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search notes…"
            />
          </Field>
          <Field label="Mood" htmlFor="notes-mood">
            <select
              id="notes-mood"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
            >
              <option value="">All</option>
              {moods.map((mo) => (
                <option key={mo} value={mo}>
                  {mo}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>
      {filtered.length === 0 ? (
        <Card className="empty">
          <p>No notes yet. Tap a day on the calendar to write one.</p>
        </Card>
      ) : (
        <ul className="notes-list">
          {filtered.map((i) => (
            <li key={`${i.kind}-${i.date}`}>
              <button
                type="button"
                className="note-item"
                onClick={() => nav(`/calendar?date=${i.date}`)}
              >
                <span className="note-date">
                  {i.date} {i.kind === 'period' && <em>(period)</em>}
                </span>
                {i.mood.length > 0 && (
                  <span className="note-moods">{i.mood.join(', ')}</span>
                )}
                <span className="note-text">{i.note}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
