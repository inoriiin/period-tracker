import { describe, expect, it } from 'vitest';
import { addDays, eachDay } from './dates.ts';
import {
  fertileInfoForDate,
  futureCycles,
  groupPeriods,
  predict,
  pregnancyChance,
  type Activity,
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
    const cycles = futureCycles(p, until);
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

describe('pregnancyChance', () => {
  const dates = periodsFromStarts(['2026-01-01']);
  const p = predict(dates, {}, '2026-01-05');
  // ovulation 01-15, fertile 01-10..01-16

  const act = (a: Partial<Activity>): Activity => ({
    type: 'vaginal',
    protection: 'unprotected',
    ...a,
  });

  it('returns null for oral, masturbation and other', () => {
    for (const type of ['oral', 'masturbation', 'other'] as const) {
      expect(pregnancyChance(act({ type }), '2026-01-12', dates, p)).toBeNull();
    }
  });

  it('returns null for protected vaginal unless condom_failure', () => {
    expect(
      pregnancyChance(act({ protection: 'protected' }), '2026-01-12', dates, p),
    ).toBeNull();
    expect(
      pregnancyChance(
        act({ protection: 'protected', condom_failure: true }),
        '2026-01-12',
        dates,
        p,
      ),
    ).toBe('high');
  });

  it('treats null protection on vaginal as unprotected', () => {
    expect(pregnancyChance(act({ protection: null }), '2026-01-12', dates, p)).toBe('high');
  });

  it('High inside the fertile window and within 1 day of ovulation', () => {
    expect(pregnancyChance(act({}), '2026-01-10', dates, p)).toBe('high'); // window edge
    expect(pregnancyChance(act({}), '2026-01-16', dates, p)).toBe('high'); // window edge
    expect(pregnancyChance(act({}), '2026-01-14', dates, p)).toBe('high'); // ov - 1
    expect(pregnancyChance(act({}), '2026-01-15', dates, p)).toBe('high'); // ovulation
  });

  it('Medium within 2 days outside the window', () => {
    expect(pregnancyChance(act({}), '2026-01-08', dates, p)).toBe('medium'); // start - 2
    expect(pregnancyChance(act({}), '2026-01-18', dates, p)).toBe('medium'); // end + 2
  });

  it('Low far from the window', () => {
    expect(pregnancyChance(act({}), '2026-01-05', dates, p)).toBe('low');
    expect(pregnancyChance(act({}), '2026-01-22', dates, p)).toBe('low');
  });
});
