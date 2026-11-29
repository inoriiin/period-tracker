import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  eachDay,
  endOfMonth,
  monthGrid,
  nowTimeInTz,
  parseISO,
  startOfMonth,
  todayInTz,
  toISO,
  zonedDateTimeToISO,
} from './dates.ts';

describe('dates', () => {
  it('parseISO / toISO round-trip', () => {
    expect(toISO(parseISO('2026-02-28'))).toBe('2026-02-28');
  });

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29'); // leap year
    expect(addDays('2026-03-10', -10)).toBe('2026-02-28');
  });

  it('diffDays returns b - a in whole days', () => {
    expect(diffDays('2026-01-01', '2026-01-29')).toBe(28);
    expect(diffDays('2026-01-29', '2026-01-01')).toBe(-28);
    expect(diffDays('2026-01-01', '2026-01-01')).toBe(0);
  });

  it('todayInTz returns a YYYY-MM-DD date in the given timezone', () => {
    const d = todayInTz('Asia/Manila');
    expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Manila is UTC+8; it must be within 1 day of the UTC date.
    const utc = new Date().toISOString().slice(0, 10);
    expect(Math.abs(diffDays(utc, d))).toBeLessThanOrEqual(1);
  });

  it('nowTimeInTz returns HH:MM', () => {
    expect(nowTimeInTz('Asia/Manila')).toMatch(/^\d{2}:\d{2}$/);
  });

  it('eachDay is inclusive and empty when start > end', () => {
    expect(eachDay('2026-01-30', '2026-02-02')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ]);
    expect(eachDay('2026-02-02', '2026-01-30')).toEqual([]);
  });

  it('startOfMonth / endOfMonth', () => {
    expect(startOfMonth('2026-02-14')).toBe('2026-02-01');
    expect(endOfMonth('2026-02-14')).toBe('2026-02-28');
    expect(endOfMonth('2024-02-14')).toBe('2024-02-29');
  });

  it('zonedDateTimeToISO converts local date+time to UTC ISO', () => {
    // Manila is always UTC+8.
    expect(zonedDateTimeToISO('2026-11-29', '08:00', 'Asia/Manila')).toBe(
      '2026-11-29T00:00:00.000Z',
    );
    expect(zonedDateTimeToISO('2026-11-29', '08:00', 'UTC')).toBe(
      '2026-11-29T08:00:00.000Z',
    );
    // New York is UTC-5 in November (EST, after DST ends).
    expect(zonedDateTimeToISO('2026-11-29', '08:00', 'America/New_York')).toBe(
      '2026-11-29T13:00:00.000Z',
    );
    // Same clock time on a DST date (July, EDT = UTC-4).
    expect(zonedDateTimeToISO('2026-07-15', '08:00', 'America/New_York')).toBe(
      '2026-07-15T12:00:00.000Z',
    );
  });

  it('monthGrid returns 42 dates (6x7) starting on weekStartsOn', () => {
    const grid = monthGrid(2026, 1, 0); // Jan 1 2026 is a Thursday
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2025-12-28'); // Sunday
    expect(grid[41]).toBe('2026-02-07');
    const mondayGrid = monthGrid(2026, 1, 1);
    expect(mondayGrid[0]).toBe('2025-12-29');
    // 7 columns: every 7th entry is the same weekday
    for (let i = 0; i < 42; i += 7) {
      expect(parseISO(grid[i]).getUTCDay()).toBe(0);
    }
  });
});
