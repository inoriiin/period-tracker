// Pure day-marker classification for the calendar. Builds a context once per
// month and classifies each date — keeps rendering logic out of components.

export interface DayMarks {
  /** Logged period day (rose fill + drop icon). */
  period: boolean;
  /** Predicted-but-not-logged period day (dashed rose outline). */
  predictedPeriod: boolean;
  /** Fertile window day (blue + dot pattern). */
  fertile: boolean;
  /** Ovulation day (star marker). */
  ovulation: boolean;
  /** Has a daily note or a period-day note. */
  note: boolean;
  /** Has activity logs (hidden when hideActivityIcons). */
  activity: boolean;
}

export interface MarkContext {
  periodDates: Set<string>;
  predictedPeriods: { start: string; end: string }[];
  fertileWindows: { start: string; end: string }[];
  ovulations: Set<string>;
  noteDates: Set<string>;
  activityDates: Set<string>;
  hideActivityIcons: boolean;
}

const inRange = (d: string, r: { start: string; end: string }) =>
  d >= r.start && d <= r.end;

export function dayMarkers(date: string, ctx: MarkContext): DayMarks {
  const period = ctx.periodDates.has(date);
  return {
    period,
    predictedPeriod: !period && ctx.predictedPeriods.some((r) => inRange(date, r)),
    fertile: ctx.fertileWindows.some((r) => inRange(date, r)),
    ovulation: ctx.ovulations.has(date),
    note: ctx.noteDates.has(date),
    activity: !ctx.hideActivityIcons && ctx.activityDates.has(date),
  };
}
