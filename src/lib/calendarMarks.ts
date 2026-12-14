// Pure day-marker classification for the calendar. Builds a context once per
// month and classifies each date — keeps rendering logic out of components.

export interface DayMarks {
  /** Logged period day (filled rose circle). */
  period: boolean;
  /** Predicted-but-not-logged period day (dotted rose ring). */
  predictedPeriod: boolean;
  /** Fertile window day (blue number + tint). */
  fertile: boolean;
  /** Ovulation day, predicted or past-estimated (dotted blue ring). */
  ovulation: boolean;
  /** Has tags / note / weight logged (gray dot icon). */
  hasData: boolean;
  /** Sex category has any tag other than 'none' (red heart icon). */
  sex: boolean;
  /** 1-based cycle day (null before the first logged period). */
  cycleDay: number | null;
}

export interface MarkContext {
  periodDates: Set<string>;
  predictedPeriods: { start: string; end: string }[];
  fertileWindows: { start: string; end: string }[];
  ovulations: Set<string>;
  /** Dates with day_logs tags/weight or a non-empty day_notes note. */
  dataDates: Set<string>;
  sexDates: Set<string>;
  hideActivityIcons: boolean;
  showCycleDay: boolean;
  cycleDayFor: (date: string) => number | null;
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
    hasData: ctx.dataDates.has(date),
    sex: !ctx.hideActivityIcons && ctx.sexDates.has(date),
    cycleDay: ctx.showCycleDay ? ctx.cycleDayFor(date) : null,
  };
}
