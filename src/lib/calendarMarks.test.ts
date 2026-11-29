import { describe, expect, it } from 'vitest';
import { dayMarkers, type MarkContext } from './calendarMarks';

const ctx = (over: Partial<MarkContext> = {}): MarkContext => ({
  periodDates: new Set(['2026-01-01', '2026-01-02']),
  predictedPeriods: [{ start: '2026-01-29', end: '2026-02-02' }],
  fertileWindows: [{ start: '2026-01-10', end: '2026-01-16' }],
  ovulations: new Set(['2026-01-15']),
  noteDates: new Set(['2026-01-12']),
  activityDates: new Set(['2026-01-11']),
  hideActivityIcons: false,
  ...over,
});

describe('dayMarkers', () => {
  it('logged period day wins over predicted', () => {
    const m = dayMarkers('2026-01-01', ctx({ predictedPeriods: [{ start: '2026-01-01', end: '2026-01-05' }] }));
    expect(m.period).toBe(true);
    expect(m.predictedPeriod).toBe(false);
  });

  it('predicted period for unlogged days in range', () => {
    expect(dayMarkers('2026-01-30', ctx()).predictedPeriod).toBe(true);
    expect(dayMarkers('2026-02-03', ctx()).predictedPeriod).toBe(false);
  });

  it('fertile window inclusive at both ends', () => {
    expect(dayMarkers('2026-01-10', ctx()).fertile).toBe(true);
    expect(dayMarkers('2026-01-16', ctx()).fertile).toBe(true);
    expect(dayMarkers('2026-01-17', ctx()).fertile).toBe(false);
  });

  it('ovulation only on the exact day', () => {
    expect(dayMarkers('2026-01-15', ctx()).ovulation).toBe(true);
    expect(dayMarkers('2026-01-14', ctx()).ovulation).toBe(false);
  });

  it('note and activity flags; activity hidden when toggle on', () => {
    expect(dayMarkers('2026-01-12', ctx()).note).toBe(true);
    expect(dayMarkers('2026-01-11', ctx()).activity).toBe(true);
    expect(dayMarkers('2026-01-11', ctx({ hideActivityIcons: true })).activity).toBe(false);
  });
});
