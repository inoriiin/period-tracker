import type { Medication } from '@shared/medSchedule.ts';
import type { CycleHistoryEntry } from '@shared/prediction.ts';
import type { DayLog, DayNote, MedLog } from '../data/types';

// CSV builders for the share/export sheet. Never includes day-log tags
// (sex/activity data stays in the app).

const esc = (v: string | number | null | undefined): string => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const rows = (lines: (string | number | null | undefined)[][]): string =>
  lines.map((l) => l.map(esc).join(',')).join('\r\n') + '\r\n';

const scheduleLabel = (m: Medication): string =>
  m.days_off === 0 ? 'Daily' : `${m.days_on} day active, ${m.days_off} day break`;

export function medListCsv(meds: Medication[]): string {
  return rows([
    ['Name', 'Dose', 'Form', 'Schedule', 'Times', 'Start date', 'End date', 'Stock', 'Archived', 'Paused from', 'Paused until'],
    ...meds.map((m) => [
      m.name,
      m.dose,
      m.form ?? '',
      scheduleLabel(m),
      m.times_of_day.join(' '),
      m.start_date,
      m.end_date ?? '',
      m.stock_qty,
      m.archived ? 'yes' : 'no',
      m.paused_from ?? '',
      m.paused_until ?? '',
    ]),
  ]);
}

export function medRecordsCsv(meds: Medication[], logs: MedLog[]): string {
  const name = new Map(meds.map((m) => [m.id, m.name]));
  const sorted = [...logs].sort((a, b) =>
    `${a.date} ${a.scheduled_time}`.localeCompare(`${b.date} ${b.scheduled_time}`),
  );
  return rows([
    ['Date', 'Medication', 'Scheduled time', 'Status', 'Taken at'],
    ...sorted.map((l) => [
      l.date,
      name.get(l.med_id ?? '') ?? '',
      l.scheduled_time,
      l.status,
      l.taken_at ?? '',
    ]),
  ]);
}

/** Date + note text ONLY — no tags, no symptoms, no weight. */
export function noteRecordsCsv(notes: DayNote[]): string {
  const sorted = [...notes].filter((n) => n.note).sort((a, b) => a.date.localeCompare(b.date));
  return rows([
    ['Date', 'Note'],
    ...sorted.map((n) => [n.date, n.note]),
  ]);
}

export function cycleHistoryCsv(cycles: CycleHistoryEntry[]): string {
  return rows([
    ['Cycle start', 'Cycle end', 'Cycle length (days)', 'Period length (days)', 'Current'],
    ...cycles.map((c) => [c.start, c.end, c.length, c.periodLength, c.current ? 'yes' : 'no']),
  ]);
}

export function weightCsv(dayLogs: DayLog[]): string {
  const rows_ = [...dayLogs]
    .filter((l) => l.weight_kg !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => [l.date, l.weight_kg]);
  return rows([['Date', 'Weight (kg)'], ...rows_]);
}
