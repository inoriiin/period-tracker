import { describe, expect, it } from 'vitest';
import { dayMarkers, type MarkContext } from './calendarMarks';

const ctx = (over: Partial<MarkContext> = {}): MarkContext => ({
  periodDates: new Set(['2026-01-01', '2026-01-02']),
  predictedPeriods: [{ start: '2026-01-29', end: '2026-02-02' }],
  fertileWindows: [{ start: '2026-01-10', end: '2026-01-16' }],
  ovulations: new Set(['2026-01-15']),
  dataDates: new Set(['2026-01-12']),
  sexDates: new Set(['2026-01-11']),
  hideActivityIcons: false,
  showCycleDay: true,
  cycleDayFor: (d) => (d >= '2026-01-01' ? Number(d.slice(8, 10)) : null),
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

  it('hasData and sex flags; sex hidden when toggle on', () => {
    expect(dayMarkers('2026-01-12', ctx()).hasData).toBe(true);
    expect(dayMarkers('2026-01-11', ctx()).sex).toBe(true);
    expect(dayMarkers('2026-01-11', ctx({ hideActivityIcons: true })).sex).toBe(false);
  });

  it('cycleDay shown only when enabled', () => {
    expect(dayMarkers('2026-01-05', ctx()).cycleDay).toBe(5);
    expect(dayMarkers('2026-01-05', ctx({ showCycleDay: false })).cycleDay).toBeNull();
    expect(dayMarkers('2025-12-31', ctx()).cycleDay).toBeNull();
  });
});
