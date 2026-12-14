import { describe, expect, it } from 'vitest';
import { addDays, eachDay } from './dates.ts';
import {
  cycleDayFor,
  cycleHistory,
  cycleStats,
  fertileInfoForDate,
  futureCycles,
  groupPeriods,
  pastOvulationWindows,
  predict,
  pregnancyChanceForTags,
} from './prediction.ts';

/** 5-day periods starting at each given start date. */
function periodsFromStarts(starts: string[], len = 5): string[] {
  return starts.flatMap((s) => eachDay(s, addDays(s, len - 1)));
}

describe('groupPeriods', () => {
  it('merges consecutive days and allows a 1-day gap', () => {
    const periods = groupPeriods(['2026-01-01', '2026-01-02', '2026-01-04']);
    expect(periods).toEqual([{ start: '2026-01-01', end: '2026-01-04', length: 4 }]);
  });

  it('splits periods separated by a 2+ day gap and dedupes/sorts input', () => {
    const periods = groupPeriods(['2026-01-06', '2026-01-01', '2026-01-01']);
    expect(periods).toEqual([
      { start: '2026-01-01', end: '2026-01-01', length: 1 },
      { start: '2026-01-06', end: '2026-01-06', length: 1 },
    ]);
  });
});

describe('predict', () => {
  it('no data: default 28/5 estimate anchored at today, flagged default', () => {
    const p = predict([], {}, '2026-01-10');
    expect(p.noHistory).toBe(true);
    expect(p.isDefault).toBe(true);
    expect(p.avgCycleLen).toBe(28);
    expect(p.avgPeriodLen).toBe(5);
    expect(p.lastPeriodStart).toBeNull();
    expect(p.currentCycleDay).toBe(1);
    expect(p.nextPeriodStart).toBe('2026-02-07'); // today + 28
    expect(p.daysUntilPeriod).toBe(28);
  });

  it('single period: default cycle length, logged period length, still default', () => {
    const dates = eachDay('2026-01-01', '2026-01-07'); // 7-day period
    const p = predict(dates, {}, '2026-01-20');
    expect(p.noHistory).toBe(false);
    expect(p.isDefault).toBe(true);
    expect(p.avgCycleLen).toBe(28);
    expect(p.avgPeriodLen).toBe(7);
    expect(p.lastPeriodStart).toBe('2026-01-01');
    expect(p.nextPeriodStart).toBe('2026-01-29');
  });

  it('three regular 30-day cycles: average is used for next period', () => {
    const starts = ['2025-10-01', '2025-10-31', '2025-11-30'];
    const p = predict(periodsFromStarts(starts), {}, '2025-12-10');
    expect(p.isDefault).toBe(false);
    expect(p.avgCycleLen).toBe(30);
    expect(p.avgPeriodLen).toBe(5);
    expect(p.cycleLengths).toEqual([30, 30]);
    expect(p.nextPeriodStart).toBe('2025-12-30');
    expect(p.daysUntilPeriod).toBe(20);
    expect(p.currentCycleDay).toBe(11);
    expect(p.irregular).toBe(false);
  });

  it('flags irregular when cycle-length range exceeds 7 days', () => {
    const starts = ['2025-01-01', '2025-01-21', '2025-03-02']; // 20 and 40
    const p = predict(periodsFromStarts(starts), {}, '2025-03-05');
    expect(p.cycleLengths).toEqual([20, 40]);
    expect(p.irregular).toBe(true);
    expect(p.avgCycleLen).toBe(30);
  });

  it('uses only the last 6 completed cycles', () => {
    const starts = ['2025-01-01'];
    // One 50-day cycle, then six 30-day cycles (7 completed cycle lengths).
    let s = '2025-01-01';
    for (const len of [50, 30, 30, 30, 30, 30, 30]) {
      s = addDays(s, len);
      starts.push(s);
    }
    const p = predict(periodsFromStarts(starts), {}, '2025-09-01');
    expect(p.cycleLengths).toEqual([30, 30, 30, 30, 30, 30]);
    expect(p.avgCycleLen).toBe(30);
    expect(p.nextPeriodStart).toBe(addDays(starts[starts.length - 1], 30));
  });

  it('fertile window is exactly ovulation -5..+1', () => {
    const p = predict(periodsFromStarts(['2026-01-01']), {}, '2026-01-05');
    expect(p.nextPeriodStart).toBe('2026-01-29');
    expect(p.ovulation).toBe('2026-01-15'); // next - 14
    expect(p.fertileStart).toBe('2026-01-10');
    expect(p.fertileEnd).toBe('2026-01-16');
    expect(eachDay(p.fertileStart, p.fertileEnd)).toHaveLength(7);
  });

  it('keeps the missed date and flags a late period', () => {
    const starts = ['2025-10-01', '2025-10-31', '2025-11-30'];
    const p = predict(periodsFromStarts(starts), {}, '2025-12-31'); // next was 12-30
    expect(p.nextPeriodStart).toBe('2025-12-30');
    expect(p.late).toBe(true);
    expect(p.daysLate).toBe(1);
    expect(p.daysUntilPeriod).toBe(-1);
  });

  it('computes phase and PMS flag', () => {
    const dates = eachDay('2026-01-01', '2026-01-05');
    expect(predict(dates, {}, '2026-01-03').phase).toBe('menstrual');
    expect(predict(dates, {}, '2026-01-08').phase).toBe('follicular');
    expect(predict(dates, {}, '2026-01-12').phase).toBe('fertile');
    const luteal = predict(dates, {}, '2026-01-20');
    expect(luteal.phase).toBe('luteal');
    expect(luteal.inPms).toBe(false); // pmsStart = 01-24
    expect(predict(dates, {}, '2026-01-26').inPms).toBe(true);
  });
});

describe('futureCycles', () => {
  it('produces cycles through untilDate covering at least 3 months', () => {
    const p = predict(periodsFromStarts(['2026-01-01']), {}, '2026-01-05');
    const until = addDays(p.nextPeriodStart, 100);
    const cycles = futureCycles(p, until, '2026-01-05');
    expect(cycles.length).toBeGreaterThanOrEqual(4); // 100 days / 28
    expect(cycles[0].periodStart).toBe('2026-01-29');
    expect(cycles[0].periodEnd).toBe('2026-02-02'); // avgPeriodLen 5
    expect(cycles[0].ovulation).toBe('2026-01-15');
    for (let i = 1; i < cycles.length; i++) {
      expect(cycles[i].periodStart).toBe(addDays(cycles[i - 1].periodStart, 28));
    }
    expect(cycles[cycles.length - 1].periodStart <= until).toBe(true);
  });
});

describe('fertileInfoForDate', () => {
  const starts = ['2025-10-01', '2025-10-31', '2025-11-30'];
  const dates = periodsFromStarts(starts);
  const p = predict(dates, {}, '2025-12-10'); // next 12-30

  it('uses the actual next start for dates inside a completed cycle', () => {
    const w = fertileInfoForDate('2025-11-10', dates, p);
    // Cycle 10-31 -> 11-30: ovulation = 11-30 - 14 = 11-16
    expect(w.ovulation).toBe('2025-11-16');
    expect(w.fertileStart).toBe('2025-11-11');
    expect(w.fertileEnd).toBe('2025-11-17');
  });

  it('uses the prediction for dates in the current cycle', () => {
    const w = fertileInfoForDate('2025-12-15', dates, p);
    expect(w.ovulation).toBe('2025-12-16'); // 12-30 - 14
  });

  it('steps forward for dates in later predicted cycles', () => {
    const w = fertileInfoForDate('2026-02-01', dates, p);
    // 30-day cycles: ends at 12-30, 01-29, 02-28. 02-01 falls in the cycle
    // ending 02-28, so ovulation = 02-28 - 14 = 02-14.
    expect(w.ovulation).toBe('2026-02-14');
  });
});

describe('lutealLen', () => {
  it('shifts ovulation estimates when a custom luteal length is set', () => {
    const dates = periodsFromStarts(['2026-01-01']);
    const p = predict(dates, { lutealLen: 12 }, '2026-01-05');
    expect(p.lutealLen).toBe(12);
    expect(p.ovulation).toBe('2026-01-17'); // next 01-29 minus 12
    expect(p.fertileStart).toBe('2026-01-12');
    expect(p.fertileEnd).toBe('2026-01-18');
  });
});

describe('late / skip month', () => {
  it('keeps counting cycle day and rolls future predicted starts to tomorrow', () => {
    // Two 30-day cycles then a gap: next was expected 12-30, today is 01-09
    const starts = ['2025-10-01', '2025-10-31', '2025-11-30'];
    const dates = periodsFromStarts(starts);
    const today = '2026-01-09';
    const p = predict(dates, {}, today);
    expect(p.late).toBe(true);
    expect(p.daysLate).toBe(10);
    expect(p.currentCycleDay).toBe(41); // still counting (cycle day 41)

    const cycles = futureCycles(p, addDays(today, 100), today);
    expect(cycles[0].periodStart).toBe('2026-01-10'); // today + 1
    expect(cycles[1].periodStart).toBe(addDays('2026-01-10', p.avgCycleLen));
    // current cycle ovulation estimate stays anchored to the missed start
    expect(p.ovulation).toBe('2025-12-16'); // 12-30 - 14, in the past — not moved
  });
});

describe('cycleHistory + cycleStats', () => {
  it('lists completed cycles newest-first plus the current cycle', () => {
    const starts = ['2025-09-01', '2025-10-01', '2025-11-16'];
    const dates = periodsFromStarts(starts);
    const h = cycleHistory(dates, '2025-12-01');
    expect(h).toHaveLength(3);
    expect(h[0].current).toBe(true);
    expect(h[0].start).toBe('2025-11-16');
    expect(h[0].length).toBe(16); // 11-16 → 12-01 so far
    expect(h[1]).toEqual({
      start: '2025-10-01',
      end: '2025-11-15',
      length: 46,
      periodLength: 5,
      current: false,
    });
    expect(h[2].length).toBe(30);

    const s = cycleStats(h);
    expect(s.avgCycle).toBe(38); // (30 + 46) / 2 — ALL completed cycles
    expect(s.min).toBe(30);
    expect(s.max).toBe(46);
    expect(s.avgPeriod).toBe(5);
  });

  it('returns nulls when no completed cycles', () => {
    expect(cycleStats(cycleHistory([], '2026-01-01'))).toEqual({
      avgCycle: null,
      avgPeriod: null,
      min: null,
      max: null,
    });
  });
});

describe('cycleDayFor', () => {
  const dates = periodsFromStarts(['2026-01-01', '2026-01-29']);
  const p = predict(dates, {}, '2026-02-10'); // next 02-26, avg 28

  it('counts from the latest logged start, keeps counting when late', () => {
    expect(cycleDayFor('2026-01-01', dates, p)).toBe(1);
    expect(cycleDayFor('2026-01-29', dates, p)).toBe(1);
    expect(cycleDayFor('2026-02-10', dates, p)).toBe(13); // still in cycle 2
  });

  it('walks predicted starts for future dates', () => {
    expect(cycleDayFor('2026-02-26', dates, p)).toBe(1);
    expect(cycleDayFor('2026-03-01', dates, p)).toBe(4);
  });

  it('null before the first logged period / with no history', () => {
    expect(cycleDayFor('2025-12-31', dates, p)).toBeNull();
    expect(cycleDayFor('2026-01-01', [], predict([], {}, '2026-01-01'))).toBeNull();
  });
});

describe('pastOvulationWindows', () => {
  it('derives ovulation from the actual next start for completed cycles', () => {
    const dates = periodsFromStarts(['2025-10-01', '2025-10-31', '2025-11-30']);
    const w = pastOvulationWindows(dates);
    expect(w).toHaveLength(2);
    expect(w[0].ovulation).toBe('2025-10-17'); // 10-31 - 14
    expect(w[1].ovulation).toBe('2025-11-16'); // 11-30 - 14
    expect(w[1].fertileStart).toBe('2025-11-11');
    expect(w[1].fertileEnd).toBe('2025-11-17');
    const w12 = pastOvulationWindows(dates, 12);
    expect(w12[1].ovulation).toBe('2025-11-18');
  });
});

describe('pregnancyChanceForTags', () => {
  const dates = periodsFromStarts(['2026-01-01']);
  const p = predict(dates, {}, '2026-01-05');
  // ovulation 01-15, fertile 01-10..01-16
  const chance = (tags: string[], date: string) =>
    pregnancyChanceForTags(tags, date, dates, p);

  it('returns null unless tags include unprotected', () => {
    expect(chance([], '2026-01-12')).toBeNull();
    expect(chance(['protected'], '2026-01-12')).toBeNull();
    expect(chance(['oral', 'orgasm'], '2026-01-12')).toBeNull();
    expect(chance(['none'], '2026-01-12')).toBeNull();
  });

  it('High inside the fertile window and within 1 day of ovulation', () => {
    expect(chance(['unprotected'], '2026-01-10')).toBe('high'); // window edge
    expect(chance(['unprotected'], '2026-01-16')).toBe('high'); // window edge
    expect(chance(['unprotected'], '2026-01-14')).toBe('high'); // ov - 1
    expect(chance(['unprotected'], '2026-01-15')).toBe('high'); // ovulation
  });

  it('Medium within 2 days outside the window', () => {
    expect(chance(['unprotected'], '2026-01-08')).toBe('medium'); // start - 2
    expect(chance(['unprotected'], '2026-01-18')).toBe('medium'); // end + 2
  });

  it('Low far from the window', () => {
    expect(chance(['unprotected'], '2026-01-05')).toBe('low');
    expect(chance(['unprotected'], '2026-01-22')).toBe('low');
  });
});
