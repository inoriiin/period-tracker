import { describe, expect, it } from 'vitest';
import type { Medication } from '@shared/medSchedule.ts';
import { sortMeds } from './medSort';

const med = (id: string, over: Partial<Medication> = {}): Medication => ({
  id,
  name: id,
  dose: 'x',
  form: null,
  color: null,
  instructions: null,
  notes: null,
  times_of_day: ['08:00'],
  days_on: 1,
  days_off: 0,
  cycle_start: '2025-01-01',
  end_date: null,
  stock_qty: 0,
  doses_per_intake: 1,
  archived: false,
  start_date: '2025-01-01',
  ...over,
});

const meds = [
  med('b', { name: 'Beta', created_at: '2025-02-01T00:00:00Z', sort_order: 1 }),
  med('a', { name: 'Alpha', created_at: '2025-01-01T00:00:00Z', sort_order: 0 }),
  med('c', { name: 'Gamma', created_at: '2025-03-01T00:00:00Z', sort_order: null }),
];

describe('sortMeds', () => {
  it('first/recently added use created_at', () => {
    expect(sortMeds(meds, 'first_added').map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(sortMeds(meds, 'recently_added').map((m) => m.id)).toEqual(['c', 'b', 'a']);
  });

  it('most_taken / most_skipped count logs', () => {
    const logs = [
      { med_id: 'b', status: 'taken' as const },
      { med_id: 'b', status: 'taken' as const },
      { med_id: 'a', status: 'taken' as const },
      { med_id: 'c', status: 'skipped' as const },
      { med_id: 'c', status: 'missed' as const },
    ];
    expect(sortMeds(meds, 'most_taken', logs).map((m) => m.id)).toEqual(['b', 'a', 'c']);
    expect(sortMeds(meds, 'most_skipped', logs).map((m) => m.id)).toEqual(['c', 'a', 'b']);
  });

  it('a–z by name', () => {
    expect(sortMeds(meds, 'az').map((m) => m.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  it('custom uses sort_order, nulls last', () => {
    expect(sortMeds(meds, 'custom').map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });
});
