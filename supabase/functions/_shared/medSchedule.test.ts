import { describe, expect, it } from 'vitest';
import {
  adherence,
  cycleStartForPackDay,
  daysOfSupply,
  dosesForDate,
  isOnDay,
  isPaused,
  medDayStatus,
  nextRestart,
  packDay,
  runOutDate,
  scheduleRange,
  shiftCycleStartToDate,
  supplyFrom,
  type Medication,
} from './medSchedule.ts';

function makeMed(overrides: Partial<Medication> = {}): Medication {
  return {
    id: 'med-1',
    name: 'Test Med',
    dose: '20mg',
    form: 'pill',
    color: 'rose',
    instructions: null,
    notes: null,
    times_of_day: ['08:00'],
    days_on: 21,
    days_off: 7,
    cycle_start: '2025-01-01',
    end_date: null,
    stock_qty: 100,
    doses_per_intake: 1,
    archived: false,
    start_date: '2025-01-01',
    ...overrides,
  };
}

describe('21 on / 7 off schedule', () => {
  const med = makeMed();

  it('on days 1-21, break days 22-28, on again day 29', () => {
    expect(isOnDay(med, '2025-01-01')).toBe(true); // day 1
    expect(isOnDay(med, '2025-01-21')).toBe(true); // day 21
    expect(isOnDay(med, '2025-01-22')).toBe(false); // break day 1
    expect(isOnDay(med, '2025-01-28')).toBe(false); // break day 7
    expect(isOnDay(med, '2025-01-29')).toBe(true); // restart, day 1
    expect(packDay(med, '2025-01-28')).toEqual({ dayInCycle: 28, on: false });
    expect(packDay(med, '2025-01-29')).toEqual({ dayInCycle: 1, on: true });
    expect(packDay(med, '2024-12-31')).toBeNull(); // before cycle_start
  });

  it('nextRestart finds the next day-1 after a break', () => {
    expect(nextRestart(med, '2025-01-05')).toBe('2025-01-29');
    expect(nextRestart(med, '2025-01-22')).toBe('2025-01-29'); // during break
    expect(nextRestart(med, '2025-01-29')).toBe('2025-02-26'); // day-1 asks for the NEXT restart
  });

  it('scheduleRange reports on/off for each date', () => {
    const range = scheduleRange(med, '2025-01-20', '2025-01-30');
    expect(range.map((r) => r.on)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
  });
});

describe('continuous and every-other-day schedules', () => {
  it('days_off = 0 is always on, nextRestart null', () => {
    const med = makeMed({ days_on: 1, days_off: 0 });
    expect(isOnDay(med, '2025-03-15')).toBe(true);
    expect(nextRestart(med, '2025-03-15')).toBeNull();
  });

  it('1 on / 1 off alternates days', () => {
    const med = makeMed({ days_on: 1, days_off: 1 });
    expect(isOnDay(med, '2025-01-01')).toBe(true);
    expect(isOnDay(med, '2025-01-02')).toBe(false);
    expect(isOnDay(med, '2025-01-03')).toBe(true);
    expect(nextRestart(med, '2025-01-02')).toBe('2025-01-03');
  });
});

describe('cycle start shifting and end_date', () => {
  it('shiftCycleStartToDate re-anchors the pattern', () => {
    const med = makeMed();
    expect(isOnDay(med, '2025-01-25')).toBe(false); // was a break day
    const shifted = shiftCycleStartToDate(med, '2025-01-10');
    expect(shifted.cycle_start).toBe('2025-01-10');
    expect(isOnDay(shifted, '2025-01-25')).toBe(true); // now pack day 16
    expect(packDay(shifted, '2025-01-25')).toEqual({ dayInCycle: 16, on: true });
  });

  it('cycleStartForPackDay computes the start for "I am on day N"', () => {
    expect(cycleStartForPackDay('2025-01-21', 21)).toBe('2025-01-01');
    expect(cycleStartForPackDay('2025-01-10', 1)).toBe('2025-01-10');
  });

  it('shifting via "today is day N" recomputes nextRestart', () => {
    const shifted = makeMed({ cycle_start: cycleStartForPackDay('2025-01-10', 5) });
    expect(shifted.cycle_start).toBe('2025-01-06');
    // Day 5 of 28 on 01-10 → this cycle ends 02-02, next restart 02-03.
    expect(packDay(shifted, '2025-01-10')).toEqual({ dayInCycle: 5, on: true });
    expect(nextRestart(shifted, '2025-01-10')).toBe('2025-02-03');
    expect(nextRestart(shifted, '2025-01-01')).toBe('2025-02-03');
  });

  it('end_date stops the schedule', () => {
    const med = makeMed({ end_date: '2025-01-15' });
    expect(isOnDay(med, '2025-01-15')).toBe(true);
    expect(isOnDay(med, '2025-01-16')).toBe(false);
    expect(nextRestart(med, '2025-01-20')).toBeNull();
    expect(dosesForDate(med, '2025-01-16')).toEqual([]);
  });
});

describe('doses and stock', () => {
  it('dosesForDate lists slots on on-days and is empty on break/archived', () => {
    const med = makeMed({ times_of_day: ['08:00', '20:00'] });
    expect(dosesForDate(med, '2025-01-10')).toEqual([
      { scheduled_time: '08:00' },
      { scheduled_time: '20:00' },
    ]);
    expect(dosesForDate(med, '2025-01-25')).toEqual([]); // break day
    expect(dosesForDate({ ...med, archived: true }, '2025-01-10')).toEqual([]);
  });

  it('runOutDate accounts for break days and twice-daily dosing', () => {
    // 2 doses/day on on-days; stock 84 = 42 on-days. First cycle has 21 on
    // days (Jan 1-21), break Jan 22-28, then Jan 29 - Feb 18 is 21 more.
    const med = makeMed({ times_of_day: ['08:00', '20:00'], stock_qty: 84 });
    expect(runOutDate(med, '2025-01-01')).toBe('2025-02-18');
    expect(daysOfSupply(med, '2025-01-01')).toBe(49); // Jan 1 -> Feb 18
  });

  it('runOutDate returns null with no stock or no consumption', () => {
    expect(runOutDate(makeMed({ stock_qty: 0 }), '2025-01-01')).toBeNull();
    expect(runOutDate(makeMed({ times_of_day: [] }), '2025-01-01')).toBeNull();
    expect(runOutDate(makeMed({ archived: true }), '2025-01-01')).toBeNull();
  });

  it('respects end_date and multiple doses per intake', () => {
    const med = makeMed({
      days_on: 7,
      days_off: 0,
      end_date: '2025-01-14',
      doses_per_intake: 2,
      stock_qty: 100,
    });
    // 14 on days * 2 = 28 consumed; med ends before stock runs out.
    expect(runOutDate(med, '2025-01-01')).toBe('2025-01-14');
  });
});

describe('adherence', () => {
  it('reports per-slot status for the trailing days', () => {
    const med = makeMed({ times_of_day: ['08:00', '20:00'] });
    const logs = [
      { date: '2025-01-09', scheduled_time: '08:00', status: 'taken' as const },
      { date: '2025-01-10', scheduled_time: '08:00', status: 'missed' as const },
      { date: '2025-01-10', scheduled_time: '20:00', status: 'skipped' as const },
    ];
    const days = adherence(med, logs, '2025-01-10', 14);
    expect(days).toHaveLength(14);
    expect(days[0].date).toBe('2024-12-28'); // 14 days ending 01-10
    expect(days[0].on).toBe(false); // before cycle_start
    const d9 = days.find((d) => d.date === '2025-01-09')!;
    expect(d9.slots).toEqual([
      { scheduled_time: '08:00', status: 'taken' },
      { scheduled_time: '20:00', status: null },
    ]);
    const d10 = days.find((d) => d.date === '2025-01-10')!;
    expect(d10.slots[0].status).toBe('missed');
    expect(d10.slots[1].status).toBe('skipped');
  });
});

describe('supplyFrom', () => {
  const med = makeMed({ times_of_day: ['08:00', '20:00'] });

  it('returns today when slots are not all taken', () => {
    expect(supplyFrom(med, [], '2025-01-05')).toBe('2025-01-05');
    const logs = [
      { med_id: 'med-1', date: '2025-01-05', scheduled_time: '08:00', status: 'taken' as const },
    ];
    expect(supplyFrom(med, logs, '2025-01-05')).toBe('2025-01-05');
  });

  it('returns tomorrow when all slots today are taken', () => {
    const logs = [
      { med_id: 'med-1', date: '2025-01-05', scheduled_time: '08:00', status: 'taken' as const },
      { med_id: 'med-1', date: '2025-01-05', scheduled_time: '20:00', status: 'taken' as const },
    ];
    expect(supplyFrom(med, logs, '2025-01-05')).toBe('2025-01-06');
  });

  it('ignores break days (returns today on a break day)', () => {
    expect(supplyFrom(med, [], '2025-01-25')).toBe('2025-01-25'); // break day
  });
});

describe('medDayStatus', () => {
  const med = makeMed({ times_of_day: ['08:00', '20:00'] });
  const log = (time: string, status: 'taken' | 'skipped' | 'missed') => ({
    med_id: 'med-1',
    date: '2025-01-05',
    scheduled_time: time,
    status,
  });

  it('classifies days', () => {
    expect(medDayStatus(med, [], '2024-12-31')).toBe('none'); // before start
    expect(medDayStatus(med, [], '2025-01-25')).toBe('break'); // break day
    expect(medDayStatus(med, [], '2025-01-05')).toBe('pending');
    expect(medDayStatus(med, [log('08:00', 'taken')], '2025-01-05')).toBe('partial');
    expect(
      medDayStatus(med, [log('08:00', 'taken'), log('20:00', 'taken')], '2025-01-05'),
    ).toBe('taken');
    expect(
      medDayStatus(med, [log('08:00', 'taken'), log('20:00', 'skipped')], '2025-01-05'),
    ).toBe('missed');
    expect(medDayStatus(makeMed({ end_date: '2025-01-10' }), [], '2025-01-20')).toBe(
      'none',
    );
    expect(medDayStatus(makeMed({ archived: true }), [], '2025-01-05')).toBe('none');
  });
});

describe('multiple meds on the same day', () => {
  it('independent dosesForDate on a break day', () => {
    const cyclic = makeMed({ id: 'a', times_of_day: ['21:00'] });
    const daily = makeMed({ id: 'b', days_on: 1, days_off: 0, times_of_day: ['08:00', '20:00'] });
    // 2025-01-25 is a break day for `cyclic` only.
    expect(dosesForDate(cyclic, '2025-01-25')).toEqual([]);
    expect(dosesForDate(daily, '2025-01-25')).toEqual([
      { scheduled_time: '08:00' },
      { scheduled_time: '20:00' },
    ]);
  });
});

describe('schedule repeats backward from cycle_start', () => {
  // 21/7, pack restarted Nov 19; med started Oct 1.
  const med = makeMed({ cycle_start: '2025-11-19', start_date: '2025-10-01' });
  it('computes on/break before cycle_start, none before start_date', () => {
    expect(isOnDay(med, '2025-11-12')).toBe(false); // break (pos 21)
    expect(isOnDay(med, '2025-11-18')).toBe(false); // break (pos 27)
    expect(isOnDay(med, '2025-11-11')).toBe(true); // pos 20, last on day
    expect(isOnDay(med, '2025-10-22')).toBe(true); // pos 0, a restart day
    expect(isOnDay(med, '2025-10-01')).toBe(true); // pos 16 of that cycle... check
    expect(isOnDay(med, '2025-09-30')).toBe(false); // before start_date
    expect(medDayStatus(med, [], '2025-11-15')).toBe('break');
    expect(medDayStatus(med, [], '2025-09-30')).toBe('none');
    expect(packDay(med, '2025-09-30')).toBeNull();
    expect(packDay(med, '2025-11-12')).toEqual({ dayInCycle: 22, on: false });
  });
});

describe('pause window', () => {
  const paused = makeMed({ paused_from: '2025-01-10', paused_until: '2025-01-15' });

  it('isPaused covers [paused_from, paused_until], open-ended and expired', () => {
    expect(isPaused(paused, '2025-01-09')).toBe(false);
    expect(isPaused(paused, '2025-01-10')).toBe(true);
    expect(isPaused(paused, '2025-01-15')).toBe(true);
    expect(isPaused(paused, '2025-01-16')).toBe(false);
    expect(isPaused(makeMed({ paused_from: '2025-01-10', paused_until: null }), '2025-06-01')).toBe(true);
    expect(isPaused(makeMed(), '2025-01-10')).toBe(false);
  });

  it('dosesForDate returns [] on paused days and resumes after', () => {
    expect(dosesForDate(paused, '2025-01-10')).toEqual([]);
    expect(dosesForDate(paused, '2025-01-16')).toEqual([{ scheduled_time: '08:00' }]);
  });

  it('runOutDate does not consume stock on paused days', () => {
    // 5 pills, 1/day, continuous: without the pause supply from Jan 9 would
    // run out Jan 13; the Jan 10-14 pause skips those days entirely.
    const cont = makeMed({ stock_qty: 5, paused_from: '2025-01-10', paused_until: '2025-01-14', days_on: 21, days_off: 0, cycle_start: '2025-01-01' });
    // Jan 9 on, Jan 10-14 paused (skip), Jan 15-18 consume 4 → run out Jan 18
    expect(runOutDate(cont, '2025-01-09')).toBe('2025-01-18');
    expect(daysOfSupply(cont, '2025-01-09')).toBe(10); // 9th..18th inclusive
  });

  it("medDayStatus returns 'paused' inside the window", () => {
    expect(medDayStatus(paused, [], '2025-01-12')).toBe('paused');
    expect(medDayStatus(paused, [], '2025-01-16')).toBe('pending');
  });
});
