// Pure medication-schedule engine. Cyclic pattern = days_on then days_off,
// repeating from cycle_start. All dates are 'YYYY-MM-DD'; no I/O, no Date.now.

import { addDays, diffDays, eachDay } from './dates.ts';

export interface Medication {
  id: string;
  name: string;
  dose: string;
  form: string | null;
  color: string | null;
  instructions: string | null;
  notes: string | null;
  /** Dose slots, 'HH:MM' each. */
  times_of_day: string[];
  days_on: number;
  /** 0 = continuous (no breaks). */
  days_off: number;
  /** Date ('YYYY-MM-DD') the current on/off cycle started (pack day 1). */
  cycle_start: string;
  /** Optional fixed stop date; null = ongoing. */
  end_date: string | null;
  /** Pills/doses currently in stock. */
  stock_qty: number;
  /** Units consumed per intake slot. */
  doses_per_intake: number;
  archived: boolean;
  /** Date the med was first started (display/metadata). */
  start_date: string;
  /** Optional pause window (part-B features); null = not paused. */
  paused_from?: string | null;
  paused_until?: string | null;
  /** Manual ordering for the meds list; null = default order. */
  sort_order?: number | null;
  /** Insert timestamp (used by "recently/first added" sorts). */
  created_at?: string | null;
}

export interface MedLog {
  med_id?: string;
  date: string;
  scheduled_time: string;
  status: 'taken' | 'skipped' | 'missed';
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** True when `date` falls inside the med's pause window. An open-ended
 * pause (paused_until null) covers every day from paused_from; an expired
 * pause (paused_until < date) no longer applies. */
export function isPaused(med: Medication, date: string): boolean {
  if (med.paused_from == null) return false;
  if (date < med.paused_from) return false;
  if (med.paused_until != null && date > med.paused_until) return false;
  return true;
}

/** True when `date` is a scheduled "on" day for the med. The on/off pattern
 * repeats in both directions from cycle_start down to start_date; dates before
 * start_date (or after end_date) are outside the schedule entirely. */
export function isOnDay(med: Medication, date: string): boolean {
  if (date < med.start_date) return false;
  if (med.end_date !== null && date > med.end_date) return false;
  if (med.days_off === 0) return true;
  const pos = mod(diffDays(med.cycle_start, date), med.days_on + med.days_off);
  return pos < med.days_on;
}

/**
 * 1-based day within the repeating on/off cycle, plus whether it is an "on"
 * day. Null before start_date or after end_date. For continuous meds,
 * dayInCycle wraps within days_on.
 */
export function packDay(med: Medication, date: string): { dayInCycle: number; on: boolean } | null {
  if (date < med.start_date || (med.end_date !== null && date > med.end_date)) return null;
  const elapsed = diffDays(med.cycle_start, date);
  if (med.days_off === 0) {
    return { dayInCycle: mod(elapsed, med.days_on) + 1, on: true };
  }
  const dayInCycle = mod(elapsed, med.days_on + med.days_off) + 1;
  return { dayInCycle, on: dayInCycle <= med.days_on };
}

/**
 * Next date >= from that is day 1 of a new cycle following a break.
 * Null for continuous meds (days_off = 0) or when the med has ended.
 */
export function nextRestart(med: Medication, from: string): string | null {
  if (med.days_off === 0) return null;
  if (from < med.cycle_start) from = med.cycle_start;
  if (med.end_date !== null && from > med.end_date) return null;
  const cycleLen = med.days_on + med.days_off;
  const pos = mod(diffDays(med.cycle_start, from), cycleLen);
  // A day-1 date strictly after `from`'s own cycle start: if `from` is itself
  // pack day 1 (or the initial cycle_start, which never follows a break), the
  // next restart is a full cycle ahead.
  const restart = addDays(from, pos === 0 ? cycleLen : cycleLen - pos);
  if (med.end_date !== null && restart > med.end_date) return null;
  return restart;
}

/** On/off flag for every date in [start, end]. */
export function scheduleRange(
  med: Medication,
  start: string,
  end: string,
): { date: string; on: boolean }[] {
  return eachDay(start, end).map((date) => ({ date, on: isOnDay(med, date) }));
}

/** Scheduled dose slots for a date; empty on break days, when archived, or past end_date. */
export function dosesForDate(med: Medication, date: string): { scheduled_time: string }[] {
  if (med.archived || isPaused(med, date) || !isOnDay(med, date)) return [];
  return med.times_of_day.map((scheduled_time) => ({ scheduled_time }));
}

const THREE_YEARS_DAYS = 3 * 366;

/**
 * Simulate consumption forward from `from` and return the last date whose
 * scheduled doses are fully covered by stock_qty. Each on-day consumes
 * times_of_day.length * doses_per_intake units. Returns null when nothing is
 * consumable (no stock, med never on, archived). Simulation capped at 3 years.
 */
export function runOutDate(med: Medication, from: string): string | null {
  if (med.archived) return null;
  const daily = med.times_of_day.length * med.doses_per_intake;
  if (daily <= 0 || med.stock_qty <= 0) return null;
  let stock = med.stock_qty;
  let covered: string | null = null;
  const cap = addDays(from, THREE_YEARS_DAYS);
  for (let d = from; d <= cap; d = addDays(d, 1)) {
    if (!isOnDay(med, d) || isPaused(med, d)) continue;
    if (stock < daily) return covered;
    stock -= daily;
    covered = d;
    if (med.end_date !== null && d >= med.end_date) break;
  }
  return covered;
}

/** Calendar days of supply remaining from `from` (0 when runOutDate is null). */
export function daysOfSupply(med: Medication, from: string): number {
  const runOut = runOutDate(med, from);
  return runOut === null ? 0 : diffDays(from, runOut) + 1;
}

/**
 * Date from which stock simulation should start: today, unless every one of
 * today's scheduled slots is already logged 'taken' (those doses are already
 * consumed and must not be counted twice) — then tomorrow.
 */
export function supplyFrom(
  med: Medication,
  logs: Pick<MedLog, 'med_id' | 'date' | 'scheduled_time' | 'status'>[],
  today: string,
): string {
  if (isOnDay(med, today)) {
    const todayLogs = logs.filter((l) => l.med_id === med.id && l.date === today);
    const allTaken = med.times_of_day.every(
      (t) => todayLogs.find((l) => l.scheduled_time === t)?.status === 'taken',
    );
    if (allTaken) return addDays(today, 1);
  }
  return today;
}

export type MedDayStatus =
  | 'none'
  | 'break'
  | 'paused'
  | 'pending'
  | 'partial'
  | 'taken'
  | 'missed';

/**
 * Aggregate status of a med on a date — drives calendar dots and adherence UI.
 * 'none' for archived/schedule-inactive days, 'break' on break days,
 * 'taken' when every slot is taken, 'missed' when any slot is missed/skipped,
 * 'partial' when some (not all) slots are taken, 'pending' when nothing is
 * logged yet.
 */
export function medDayStatus(
  med: Medication,
  logs: Pick<MedLog, 'med_id' | 'date' | 'scheduled_time' | 'status'>[],
  date: string,
): MedDayStatus {
  if (isPaused(med, date) && !med.archived) return 'paused';
  if (med.archived || !isOnDay(med, date)) {
    // A day before cycle_start / past end_date counts as 'none', an in-cycle
    // off day counts as 'break'.
    if (med.archived || date < med.start_date || (med.end_date && date > med.end_date)) {
      return 'none';
    }
    return 'break';
  }
  const statuses = med.times_of_day.map(
    (t) =>
      logs.find((l) => l.med_id === med.id && l.date === date && l.scheduled_time === t)
        ?.status ?? null,
  );
  if (statuses.every((s) => s === 'taken')) return 'taken';
  if (statuses.some((s) => s === 'missed' || s === 'skipped')) return 'missed';
  if (statuses.some((s) => s === 'taken')) return 'partial';
  return 'pending';
}

/** Return a copy of the med with the cycle re-anchored so day 1 = `date`. */
export function shiftCycleStartToDate(med: Medication, date: string): Medication {
  return { ...med, cycle_start: date };
}

/** cycle_start ('YYYY-MM-DD') such that `today` is pack day `n` (1-based). */
export function cycleStartForPackDay(today: string, n: number): string {
  return addDays(today, -(n - 1));
}

export interface AdherenceDay {
  date: string;
  on: boolean;
  slots: { scheduled_time: string; status: 'taken' | 'skipped' | 'missed' | null }[];
}

/**
 * Per-slot taken/skipped/missed status for the `days` ending at endDate
 * (default: last 14 days). Slots on off-days are still listed with their
 * logged status (usually none).
 */
export function adherence(
  med: Medication,
  logs: MedLog[],
  endDate: string,
  days = 14,
): AdherenceDay[] {
  const byKey = new Map(logs.map((l) => [`${l.date} ${l.scheduled_time}`, l.status]));
  const start = addDays(endDate, -(days - 1));
  return eachDay(start, endDate).map((date) => ({
    date,
    on: isOnDay(med, date),
    slots: med.times_of_day.map((scheduled_time) => ({
      scheduled_time,
      status: byKey.get(`${date} ${scheduled_time}`) ?? null,
    })),
  }));
}
