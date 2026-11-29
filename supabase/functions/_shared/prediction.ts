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

export interface Activity {
  type: 'vaginal' | 'oral' | 'masturbation' | 'other';
  protection: 'protected' | 'unprotected' | null;
  condom_failure?: boolean;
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
  const { defaultCycleLen = 28, defaultPeriodLen = 5 } = options;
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
  const ovulation = addDays(nextPeriodStart, -14);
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
  };
}

/**
 * Predicted cycles starting at prediction.nextPeriodStart and repeating every
 * avgCycleLen days, through untilDate (inclusive of any cycle that starts on
 * or before untilDate).
 */
export function futureCycles(prediction: Prediction, untilDate: string): FutureCycle[] {
  const out: FutureCycle[] = [];
  for (
    let start = prediction.nextPeriodStart;
    start <= untilDate;
    start = addDays(start, prediction.avgCycleLen)
  ) {
    const ovulation = addDays(start, -14);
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
      const ovulation = addDays(starts[i + 1], -14);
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
  const ovulation = addDays(cycleEnd, -14);
  return { ovulation, fertileStart: addDays(ovulation, -5), fertileEnd: addDays(ovulation, 1) };
}

/**
 * Simple pregnancy-chance rating for a logged activity.
 * Returns null unless the activity is vaginal AND unprotected (a null
 * protection on vaginal counts as unprotected) OR protected with a condom
 * failure. High inside the fertile window or within 1 day of ovulation;
 * Medium within 2 days outside the window; otherwise Low.
 */
export function pregnancyChance(
  activity: Activity,
  date: string,
  periodDates: string[],
  prediction: Prediction,
): 'low' | 'medium' | 'high' | null {
  if (activity.type !== 'vaginal') return null;
  const counts =
    activity.protection !== 'protected' ||
    (activity.protection === 'protected' && activity.condom_failure === true);
  if (!counts) return null;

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
