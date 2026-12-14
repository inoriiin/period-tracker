import type { MedLog, Medication } from '@shared/medSchedule.ts';
import type { MedSortMode } from '../data/types';

export const SORT_MODES: { value: MedSortMode; label: string }[] = [
  { value: 'first_added', label: 'First added' },
  { value: 'recently_added', label: 'Recently added' },
  { value: 'most_taken', label: 'Most taken' },
  { value: 'most_skipped', label: 'Most skipped' },
  { value: 'az', label: 'A–Z' },
  { value: 'custom', label: 'Custom order' },
];

const ts = (m: Medication) => (m.created_at ? Date.parse(m.created_at) : 0);

/** Pure meds ordering. `logs` is needed for the most_taken/most_skipped
 * counts; custom mode reads sort_order (nulls last, then name). */
export function sortMeds(
  meds: Medication[],
  mode: MedSortMode,
  logs: Pick<MedLog, 'med_id' | 'status'>[] = [],
): Medication[] {
  const count = (id: string, statuses: string[]) =>
    logs.filter((l) => l.med_id === id && statuses.includes(l.status)).length;
  const byName = (a: Medication, b: Medication) => a.name.localeCompare(b.name);
  const list = [...meds];
  switch (mode) {
    case 'first_added':
      return list.sort((a, b) => ts(a) - ts(b) || byName(a, b));
    case 'recently_added':
      return list.sort((a, b) => ts(b) - ts(a) || byName(a, b));
    case 'most_taken':
      return list.sort(
        (a, b) => count(b.id ?? '', ['taken']) - count(a.id ?? '', ['taken']) || byName(a, b),
      );
    case 'most_skipped':
      return list.sort(
        (a, b) =>
          count(b.id ?? '', ['skipped', 'missed']) -
            count(a.id ?? '', ['skipped', 'missed']) || byName(a, b),
      );
    case 'az':
      return list.sort(byName);
    case 'custom':
      return list.sort(
        (a, b) => (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) || byName(a, b),
      );
  }
}
