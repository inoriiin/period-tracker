// Pure cycle-prediction module. No I/O, no Date.now — `today` is always
// passed in as 'YYYY-MM-DD' so this file is fully unit-testable and also
// runnable inside Deno Edge Functions.

import { addDays, diffDays } from './dates.ts';

export interface Period {
  start: string;
  end: string;
  length: number;
}

export type Phase = 'menstrual' | 'follicular' | 'fertile' | 'luteal';

export interface PredictionOptions {
  defaultCycleLen?: number;
  defaultPeriodLen?: number;
  /** Days from ovulation to next period start (8–17 typical). Default 14. */
  lutealLen?: number;
}

export interface Prediction {
  /** True when there is no completed cycle to average (fewer than 2 period starts). */
  isDefault: boolean;
  /** True when nothing has ever been logged. */
  noHistory: boolean;
  avgCycleLen: number;
  avgPeriodLen: number;
  /** Completed cycle lengths (start -> next start) used in the average, oldest first. */
  cycleLengths: number[];
  /** True when the range of used cycle lengths is > 7 days. */
  irregular: boolean;
  lastPeriodStart: string | null;
  nextPeriodStart: string;
  ovulation: string;
  fertileStart: string;
  fertileEnd: string;
  /** 1-based day of the current cycle. */
  currentCycleDay: number;
  phase: Phase;
  /** Days from today until nextPeriodStart (0 = expected today). */
  daysUntilPeriod: number;
  pmsStart: string;
  /** True in late luteal phase, from pmsStart onward. */
  inPms: boolean;
  /** True when today is past nextPeriodStart (period is late). */
  late: boolean;
  daysLate: number;
  /** Luteal length used for ovulation estimates (resolved, default 14). */
  lutealLen: number;
}

export interface FutureCycle {
  periodStart: string;
  periodEnd: string;
  ovulation: string;
  fertileStart: string;
  fertileEnd: string;
}

export interface FertileWindow {
  ovulation: string;
  fertileStart: string;
  fertileEnd: string;
}

/** A logged cycle: start of a period through the day before the next start
 * (or today for the current, still-running cycle). */
export interface CycleHistoryEntry {
  start: string;
  end: string;
  /** Completed cycles: days start→next start. Current: days elapsed so far. */
  length: number;
  /** Length of the period that opened the cycle. */
  periodLength: number;
  current: boolean;
}

export interface CycleStats {
  /** Average completed cycle length (all completed cycles), null if none. */
  avgCycle: number | null;
  avgPeriod: number | null;
  min: number | null;
  max: number | null;
}

/**
 * Merge logged period dates into contiguous periods. Consecutive days merge,
 * and a single 1-day gap is allowed (e.g. days 1, 2 and 4 are one period).
 */
export function groupPeriods(periodDates: string[]): Period[] {
  const sorted = [...new Set(periodDates)].sort();
  const periods: Period[] = [];
  for (const d of sorted) {
    const last = periods[periods.length - 1];
    if (last && diffDays(last.end, d) <= 2) {
      last.end = d;
      last.length = diffDays(last.start, last.end) + 1;
    } else {
      periods.push({ start: d, end: d, length: 1 });
    }
  }
  return periods;
}

const round = (n: number) => Math.round(n);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Predict the next period, ovulation and fertile window from logged period
 * dates. With zero history the current day is treated as cycle day 1 so a
 * default 28/5 estimate still renders (flagged via noHistory / isDefault).
 * When today is past the predicted start, the date is kept and `late` /
 * `daysLate` are set instead of silently rolling forward.
 */
export function predict(
  periodDates: string[],
  options: PredictionOptions,
  today: string,
): Prediction {
  const {
    defaultCycleLen = 28,
    defaultPeriodLen = 5,
    lutealLen = 14,
  } = options;
  const periods = groupPeriods(periodDates);
  const starts = periods.map((p) => p.start);

  const allCycleLengths: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    allCycleLengths.push(diffDays(starts[i - 1], starts[i]));
  }
  const cycleLengths = allCycleLengths.slice(-6);
  const recentPeriods = periods.slice(-6);

  const noHistory = periods.length === 0;
  const isDefault = cycleLengths.length < 1;
  const avgCycleLen = cycleLengths.length ? round(mean(cycleLengths)) : defaultCycleLen;
  const avgPeriodLen = recentPeriods.length
    ? round(mean(recentPeriods.map((p) => p.length)))
    : defaultPeriodLen;
  const irregular =
    cycleLengths.length > 0 && Math.max(...cycleLengths) - Math.min(...cycleLengths) > 7;

  const lastPeriodStart = noHistory ? null : starts[starts.length - 1];
  const anchor = lastPeriodStart ?? today;
  const nextPeriodStart = addDays(anchor, avgCycleLen);
  const ovulation = addDays(nextPeriodStart, -lutealLen);
  const fertileStart = addDays(ovulation, -5);
  const fertileEnd = addDays(ovulation, 1);
  const currentCycleDay = diffDays(anchor, today) + 1;
  const daysUntilPeriod = diffDays(today, nextPeriodStart);
  const late = daysUntilPeriod < 0;
  const daysLate = late ? -daysUntilPeriod : 0;
  const pmsStart = addDays(nextPeriodStart, -5);

  const inLoggedPeriod = periods.some((p) => p.start <= today && today <= p.end);
  let phase: Phase;
  if (inLoggedPeriod) {
    phase = 'menstrual';
  } else if (today < fertileStart) {
    phase = 'follicular';
  } else if (today <= fertileEnd) {
    phase = 'fertile';
  } else {
    phase = 'luteal';
  }
  const inPms = phase === 'luteal' && today >= pmsStart;

  return {
    isDefault,
    noHistory,
    avgCycleLen,
    avgPeriodLen,
    cycleLengths,
    irregular,
    lastPeriodStart,
    nextPeriodStart,
    ovulation,
    fertileStart,
    fertileEnd,
    currentCycleDay,
    phase,
    daysUntilPeriod,
    pmsStart,
    inPms,
    late,
    daysLate,
    lutealLen,
  };
}

/**
 * Predicted cycles repeating every avgCycleLen days, through untilDate
 * (inclusive of any cycle that starts on or before untilDate). When the
 * current prediction is late ("skip month"), the first predicted start is
 * rolled to today + 1 instead of staying in the past; the current cycle's
 * ovulation estimate is not moved — it stays anchored to nextPeriodStart.
 */
export function futureCycles(
  prediction: Prediction,
  untilDate: string,
  today: string,
): FutureCycle[] {
  const out: FutureCycle[] = [];
  const first = prediction.late
    ? addDays(today, 1)
    : prediction.nextPeriodStart;
  for (
    let start = first;
    start <= untilDate;
    start = addDays(start, prediction.avgCycleLen)
  ) {
    const ovulation = addDays(start, -prediction.lutealLen);
    out.push({
      periodStart: start,
      periodEnd: addDays(start, prediction.avgPeriodLen - 1),
      ovulation,
      fertileStart: addDays(ovulation, -5),
      fertileEnd: addDays(ovulation, 1),
    });
  }
  return out;
}

/**
 * The fertile window relevant to `date`. For a date inside a completed
 * (fully logged) cycle, ovulation is derived from the actual next period
 * start. Otherwise the predicted/future cycle containing the date is used.
 */
export function fertileInfoForDate(
  date: string,
  periodDates: string[],
  prediction: Prediction,
): FertileWindow {
  const starts = groupPeriods(periodDates).map((p) => p.start);
  for (let i = 0; i < starts.length - 1; i++) {
    if (date >= starts[i] && date < starts[i + 1]) {
      const ovulation = addDays(starts[i + 1], -prediction.lutealLen);
      return {
        ovulation,
        fertileStart: addDays(ovulation, -5),
        fertileEnd: addDays(ovulation, 1),
      };
    }
  }
  // Date falls outside completed cycles. The current cycle ends at
  // nextPeriodStart; each later cycle ends avgCycleLen after that. Ovulation
  // for a cycle is its ending period start minus 14 days.
  const anchor = prediction.lastPeriodStart ?? prediction.nextPeriodStart;
  let cycleEnd = prediction.nextPeriodStart;
  if (date < anchor) {
    const ovulation = prediction.ovulation;
    return {
      ovulation,
      fertileStart: addDays(ovulation, -5),
      fertileEnd: addDays(ovulation, 1),
    };
  }
  while (date >= cycleEnd) {
    cycleEnd = addDays(cycleEnd, prediction.avgCycleLen);
  }
  const ovulation = addDays(cycleEnd, -prediction.lutealLen);
  return { ovulation, fertileStart: addDays(ovulation, -5), fertileEnd: addDays(ovulation, 1) };
}

/**
 * Completed + current cycle history, newest first. Completed cycle i runs
 * from its period start to the day before the next period start; its length
 * is start→next start. The last period opens the current cycle (length so far).
 */
export function cycleHistory(periodDates: string[], today: string): CycleHistoryEntry[] {
  const periods = groupPeriods(periodDates);
  const out: CycleHistoryEntry[] = [];
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    const next = periods[i + 1];
    if (next) {
      out.push({
        start: p.start,
        end: addDays(next.start, -1),
        length: diffDays(p.start, next.start),
        periodLength: p.length,
        current: false,
      });
    } else {
      out.push({
        start: p.start,
        end: today,
        length: diffDays(p.start, today) + 1,
        periodLength: p.length,
        current: true,
      });
    }
  }
  return out.reverse();
}

/** Aggregate stats over completed cycles only (all of them — predictions use
 * the last 6, the stats card shows the whole picture). */
export function cycleStats(history: CycleHistoryEntry[]): CycleStats {
  const done = history.filter((c) => !c.current);
  if (done.length === 0) {
    return { avgCycle: null, avgPeriod: null, min: null, max: null };
  }
  const lens = done.map((c) => c.length);
  return {
    avgCycle: round(mean(lens)),
    avgPeriod: round(mean(done.map((c) => c.periodLength))),
    min: Math.min(...lens),
    max: Math.max(...lens),
  };
}

/**
 * 1-based cycle day for a date. Uses the latest logged start ≤ date, then
 * walks predicted starts forward so future dates also get a day. Null before
 * the first logged period or with no history.
 */
export function cycleDayFor(
  date: string,
  periodDates: string[],
  prediction: Prediction,
): number | null {
  const starts = groupPeriods(periodDates).map((p) => p.start);
  let anchor: string | null = null;
  for (const s of starts) {
    if (s <= date) anchor = s;
  }
  if (anchor === null) return null;
  let start = anchor;
  for (;;) {
    const next = addDays(start, prediction.avgCycleLen);
    if (next <= date) start = next;
    else break;
  }
  return diffDays(start, date) + 1;
}

/** Estimated ovulation + fertile window for every COMPLETED logged cycle
 * (ovulation = next period start − lutealLen), oldest first. */
export function pastOvulationWindows(
  periodDates: string[],
  lutealLen = 14,
): FertileWindow[] {
  const starts = groupPeriods(periodDates).map((p) => p.start);
  const out: FertileWindow[] = [];
  for (let i = 1; i < starts.length; i++) {
    const ovulation = addDays(starts[i], -lutealLen);
    out.push({
      ovulation,
      fertileStart: addDays(ovulation, -5),
      fertileEnd: addDays(ovulation, 1),
    });
  }
  return out;
}

/**
 * Pregnancy-chance rating from the day's logged "sex" category tags.
 * Rated only when tags include 'unprotected'. High inside the fertile window
 * or within 1 day of ovulation; Medium within 2 days outside it; else Low.
 */
export function pregnancyChanceForTags(
  sexTags: string[],
  date: string,
  periodDates: string[],
  prediction: Prediction,
): 'low' | 'medium' | 'high' | null {
  if (!sexTags.includes('unprotected')) return null;

  const { ovulation, fertileStart, fertileEnd } = fertileInfoForDate(
    date,
    periodDates,
    prediction,
  );
  if (
    (date >= fertileStart && date <= fertileEnd) ||
    Math.abs(diffDays(date, ovulation)) <= 1
  ) {
    return 'high';
  }
  if (date >= addDays(fertileStart, -2) && date <= addDays(fertileEnd, 2)) {
    return 'medium';
  }
  return 'low';
}
