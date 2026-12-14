import { describe, expect, it } from 'vitest';
import { cycleHistoryCsv, medListCsv, medRecordsCsv, noteRecordsCsv, weightCsv } from './export';

const med = {
  id: 'm1',
  name: 'Vit "D", daily',
  dose: '1 cap',
  form: 'capsule',
  color: 'butter',
  instructions: null,
  notes: 'line one\nline two',
  times_of_day: ['08:00'],
  days_on: 21,
  days_off: 7,
  cycle_start: '2025-01-01',
  end_date: null,
  stock_qty: 20,
  doses_per_intake: 1,
  archived: false,
  start_date: '2025-01-01',
  paused_from: '2025-06-01',
  paused_until: null,
};

describe('export CSV builders', () => {
  it('medListCsv escapes commas/quotes/newlines and includes pause fields', () => {
    const csv = medListCsv([med]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toContain('Name,Dose,Form,Schedule');
    expect(lines[1]).toContain('"Vit ""D"", daily"');
    expect(lines[1]).toContain('21 day active, 7 day break');
    expect(lines[1]).toContain('2025-06-01');
  });

  it('medRecordsCsv sorts and includes taken_at', () => {
    const csv = medRecordsCsv(
      [med],
      [
        { med_id: 'm1', date: '2025-01-02', scheduled_time: '08:00', status: 'taken', taken_at: '2025-01-02T08:03:00Z' } as never,
        { med_id: 'm1', date: '2025-01-01', scheduled_time: '08:00', status: 'skipped' } as never,
      ],
    );
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Date,Medication,Scheduled time,Status,Taken at');
    expect(lines[1]).toContain('2025-01-01');
    expect(lines[1]).toContain('skipped');
    expect(lines[2]).toContain('2025-01-02T08:03:00Z');
  });

  it('noteRecordsCsv has only date+note and skips empty', () => {
    const csv = noteRecordsCsv([
      { date: '2025-01-02', note: 'hello, world', mood: [] },
      { date: '2025-01-01', note: '', mood: [] },
    ] as never);
    expect(csv).toBe('Date,Note\r\n2025-01-02,"hello, world"\r\n');
  });

  it('cycleHistoryCsv emits start/end/length/period/current', () => {
    const csv = cycleHistoryCsv([
      { start: '2025-11-01', end: '2025-11-28', length: 28, periodLength: 5, current: false },
      { start: '2025-11-29', end: '2025-12-15', length: 17, periodLength: 4, current: true },
    ] as never);
    expect(csv).toContain('2025-11-29,2025-12-15,17,4,yes');
  });

  it('weightCsv skips null weights', () => {
    const csv = weightCsv([
      { date: '2025-01-02', tags: {}, weight_kg: 61.2 },
      { date: '2025-01-01', tags: {}, weight_kg: null },
    ] as never);
    expect(csv).toBe('Date,Weight (kg)\r\n2025-01-02,61.2\r\n');
  });
});
