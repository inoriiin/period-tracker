import { describe, expect, it } from 'vitest';
import { zonedDateTimeToISO } from './dates.ts';
import type { Medication } from './medSchedule.ts';
import { buildDigestEmail, computeDueReminders, type SettingsRow } from './reminders.ts';

const TZ = 'Asia/Manila'; // UTC+8, no DST � easy to reason about

const at = (date: string, hhmm: string) => new Date(zonedDateTimeToISO(date, hhmm, TZ));

const settings = (over: Partial<SettingsRow> = {}): SettingsRow => ({
  display_name: 'Ylya',
  default_cycle_len: 28,
  default_period_len: 5,
  timezone: TZ,
  run_low_days: 7,
  reminder_toggles: {
    dose_due: true,
    missed_dose: false,
    missed_delay_min: 60,
    period_soon: true,
    period_soon_days: 2,
    period_today: true,
    fertile_start: true,
    low_stock: true,
  },
  ...over,
});

const med = (over: Partial<Medication> = {}): Medication => ({
  id: 'm1',
  name: 'Cyclen',
  dose: '30 mcg',
  form: 'pill',
  color: 'rose',
  instructions: null,
  notes: null,
  times_of_day: ['08:00', '20:00'],
  days_on: 21,
  days_off: 7,
  cycle_start: '2026-01-01',
  end_date: null,
  stock_qty: 60,
  doses_per_intake: 1,
  archived: false,
  start_date: '2026-01-01',
  ...over,
});

describe('dose_due', () => {
  const s = settings();
  const m = med();

  it('fires inside the 60-minute window after the slot', () => {
    const out = computeDueReminders({
      now: at('2026-01-05', '08:30'),
      settings: s,
      meds: [m],
      medLogs: [],
      periodDates: [],
    });
    const dose = out.find((r) => r.type === 'dose_due');
    expect(dose?.line).toBe('Time to take your 08:00 meds: Cyclen');
    expect(dose?.ref_id).toBe('m1@08:00');
    expect(dose?.date).toBe('2026-01-05');
  });

  it('does not fire before the window, after it, on a break day, or when logged', () => {
    for (const [now, logs] of [
      [at('2026-01-05', '07:59'), []],
      [at('2026-01-05', '09:00'), []],
      [at('2026-01-25', '08:30'), []], // break day
      [
        at('2026-01-05', '08:30'),
        [{ med_id: 'm1', date: '2026-01-05', scheduled_time: '08:00', status: 'taken' as const }],
      ],
    ] as const) {
      const out = computeDueReminders({
        now,
        settings: s,
        meds: [m],
        medLogs: [...logs],
        periodDates: [],
      });
      expect(out.filter((r) => r.type === 'dose_due')).toEqual([]);
    }
  });
});

describe('missed_dose', () => {
  const m = med();
  const s = settings({ reminder_toggles: { missed_dose: true, missed_delay_min: 60 } });

  it('off by default, fires at slot+delay, stops once logged', () => {
    const defaultOff = computeDueReminders({
      now: at('2026-01-05', '09:30'),
      settings: settings(),
      meds: [m],
      medLogs: [],
      periodDates: [],
    });
    expect(defaultOff.filter((r) => r.type === 'missed_dose')).toEqual([]);

    const out = computeDueReminders({
      now: at('2026-01-05', '09:30'),
      settings: s,
      meds: [m],
      medLogs: [],
      periodDates: [],
    });
    expect(out.find((r) => r.type === 'missed_dose')?.line).toContain('08:00 Cyclen');

    const logged = computeDueReminders({
      now: at('2026-01-05', '09:30'),
      settings: s,
      meds: [m],
      medLogs: [
        { med_id: 'm1', date: '2026-01-05', scheduled_time: '08:00', status: 'skipped' },
      ],
      periodDates: [],
    });
    expect(logged.filter((r) => r.type === 'missed_dose')).toEqual([]);
  });
});

describe('daytime-gated reminders', () => {
  // period start 2026-01-01 ? next 01-29, ovulation 01-15, fertile 01-10..16
  const periodDates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'];
  const m = med({ times_of_day: ['23:00'] }); // avoid dose noise

  it('period_soon exactly N days before, period_today on the day', () => {
    const soon = computeDueReminders({
      now: at('2026-01-27', '12:00'),
      settings: settings(),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(soon.find((r) => r.type === 'period_soon')?.line).toContain('about 2 days');
    expect(soon.find((r) => r.type === 'period_soon')?.ref_id).toBe('2026-01-29');
    expect(soon.find((r) => r.type === 'period_today')).toBeUndefined();

    const today = computeDueReminders({
      now: at('2026-01-29', '12:00'),
      settings: settings(),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(today.find((r) => r.type === 'period_today')).toBeDefined();
    expect(today.find((r) => r.type === 'period_soon')).toBeUndefined();
  });

  it('fertile_start on the first fertile day', () => {
    const out = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings(),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(out.find((r) => r.type === 'fertile_start')?.ref_id).toBe('2026-01-10');
    const dayAfter = computeDueReminders({
      now: at('2026-01-11', '12:00'),
      settings: settings(),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(dayAfter.find((r) => r.type === 'fertile_start')).toBeUndefined();
  });

  it('daytime gating: nothing period-related at 03:00 or 23:00', () => {
    for (const t of ['03:00', '23:00']) {
      const out = computeDueReminders({
        now: at('2026-01-27', t),
        settings: settings(),
        meds: [m],
        medLogs: [],
        periodDates,
      });
      expect(out.filter((r) => r.type !== 'dose_due' && r.type !== 'missed_dose')).toEqual([]);
    }
  });

  it('hide_ovulation suppresses fertile_start even when the toggle is on', () => {
    const out = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings({ hide_ovulation: true }),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(out.find((r) => r.type === 'fertile_start')).toBeUndefined();
  });

  it('custom luteal_len shifts the fertile reminder date', () => {
    // luteal 12 ? ovulation 01-17, fertile starts 01-12
    const out = computeDueReminders({
      now: at('2026-01-12', '12:00'),
      settings: settings({ luteal_len: 12 }),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(out.find((r) => r.type === 'fertile_start')?.ref_id).toBe('2026-01-12');
    const old = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings({ luteal_len: 12 }),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(old.find((r) => r.type === 'fertile_start')).toBeUndefined();
  });

  it('toggles off suppress their reminders', () => {
    const out = computeDueReminders({
      now: at('2026-01-27', '12:00'),
      settings: settings({
        reminder_toggles: { period_soon: false, period_today: false, fertile_start: false },
      }),
      meds: [m],
      medLogs: [],
      periodDates,
    });
    expect(out.find((r) => r.type === 'period_soon')).toBeUndefined();
  });
});

describe('low_stock', () => {
  it('fires at/below threshold and when out of stock', () => {
    // 21/7, 1 slot/day, stock 5 ? ~5+ days supply (incl. a break pause)
    const low = med({ times_of_day: ['08:00'], stock_qty: 5 });
    const out = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings(),
      meds: [low],
      medLogs: [],
      periodDates: [],
    });
    const r = out.find((x) => x.type === 'low_stock');
    expect(r?.line).toContain('Cyclen is running low');
    expect(r?.ref_id).toBe('m1');

    const empty = med({ times_of_day: ['08:00'], stock_qty: 0 });
    const out2 = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings(),
      meds: [empty],
      medLogs: [],
      periodDates: [],
    });
    expect(out2.find((x) => x.type === 'low_stock')?.line).toContain('out of stock');

    const plenty = med({ times_of_day: ['08:00'], stock_qty: 500 });
    const out3 = computeDueReminders({
      now: at('2026-01-10', '12:00'),
      settings: settings(),
      meds: [plenty],
      medLogs: [],
      periodDates: [],
    });
    expect(out3.find((x) => x.type === 'low_stock')).toBeUndefined();
  });
});

describe('buildDigestEmail', () => {
  it('singular and plural subjects, and never contains activity words', () => {
    const one = buildDigestEmail(
      [{ type: 'dose_due', ref_id: 'x', date: '2026-01-01', line: 'Time to take your 08:00 meds: Cyclen' }],
      'Ylya',
    );
    expect(one.subject).toBe('Time to take your 08:00 meds: Cyclen');
    const many = buildDigestEmail(
      [
        { type: 'dose_due', ref_id: 'x', date: '2026-01-01', line: 'Time to take your 08:00 meds: Cyclen' },
        { type: 'low_stock', ref_id: 'y', date: '2026-01-01', line: 'Cyclen is out of stock.' },
      ],
      'Ylya',
    );
    expect(many.subject).toBe('Ylya, you have 2 reminders');
    for (const w of ['sex', 'vaginal', 'oral', 'masturbation', 'activity']) {
      expect(many.text.toLowerCase()).not.toContain(w);
      expect(many.html.toLowerCase()).not.toContain(w);
    }
  });
});

describe('paused meds', () => {
  it('a paused med gets no dose_due reminder', () => {
    const p = med({ paused_from: '2026-01-01', paused_until: '2026-01-20' });
    const out = computeDueReminders({
      now: at('2026-01-05', '08:30'),
      settings: settings(),
      meds: [p],
      medLogs: [],
      periodDates: [],
    });
    expect(out.filter((r) => r.type === 'dose_due')).toHaveLength(0);
    // and none after resume either is NOT tested here — covered by medSchedule tests
  });
});
