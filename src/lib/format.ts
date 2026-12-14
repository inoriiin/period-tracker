import { parseISO } from '@shared/dates.ts';

// Friendly date formatting — never show raw ISO in the UI.

const now = () => new Date().getFullYear();

const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
  parseISO(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });

/** "Dec 19" — year appended (", 2027") only when not the current year. */
export function formatDate(d: string): string {
  const year = Number(d.slice(0, 4));
  const base = fmt(d, { month: 'short', day: 'numeric' });
  return year === now() ? base : `${base}, ${year}`;
}

/** "Sat, Dec 19" — year appended only when not the current year. */
export function formatDay(d: string): string {
  const year = Number(d.slice(0, 4));
  const base = fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
  return year === now() ? base : `${base}, ${year}`;
}

/** "Dec 13 – 19" / "Dec 28 – Jan 3" / with year when not current year. */
export function formatRange(a: string, b: string): string {
  const da = parseISO(a);
  const db = parseISO(b);
  const sameYear = da.getUTCFullYear() === db.getUTCFullYear();
  const sameMonth = sameYear && da.getUTCMonth() === db.getUTCMonth();
  const suffix = (y: number) => (y === now() ? '' : `, ${y}`);
  const m = (d: Date) => fmt(d.toISOString().slice(0, 10), { month: 'short' });
  if (sameMonth)
    return `${m(da)} ${da.getUTCDate()} – ${db.getUTCDate()}${suffix(da.getUTCFullYear())}`;
  const left = `${m(da)} ${da.getUTCDate()}${sameYear ? '' : suffix(da.getUTCFullYear())}`;
  return `${left} – ${m(db)} ${db.getUTCDate()}${suffix(db.getUTCFullYear())}`;
}

/** Taken-time display: ISO timestamp → "8:03 AM". */
export function formatTime(isoTs: string): string {
  return new Date(isoTs).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}
