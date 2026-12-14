import { useState } from 'react';
import { addDays } from '@shared/dates.ts';
import { daysOfSupply, runOutDate, supplyFrom } from '@shared/medSchedule.ts';
import { usePrediction } from '../hooks/usePrediction';
import { useData } from '../data/DataProvider';

export interface Banner {
  id: string;
  tone: 'info' | 'warn';
  text: string;
}

/** In-app reminder banners derived from prediction + settings.
 * Extend here for low-stock / dose-due banners (Phase 6). */
export function useBanners(): Banner[] {
  const { data } = useData();
  const { today, prediction } = usePrediction();
  const banners: Banner[] = [];
  const toggles = data?.settings?.reminder_toggles;

  if (!data) return banners;

  if (prediction.late) {
    banners.push({
      id: 'period-late',
      tone: 'warn',
      text: `Period is ${prediction.daysLate} day${prediction.daysLate === 1 ? '' : 's'} late.`,
    });
  } else if (prediction.daysUntilPeriod === 0 && toggles?.period_today !== false) {
    banners.push({ id: 'period-today', tone: 'warn', text: 'Period expected today.' });
  } else if (
    toggles?.period_soon !== false &&
    prediction.daysUntilPeriod > 0 &&
    prediction.daysUntilPeriod <= (toggles?.period_soon_days ?? 2)
  ) {
    banners.push({
      id: 'period-soon',
      tone: 'info',
      text: `Period expected in ${prediction.daysUntilPeriod} day${prediction.daysUntilPeriod === 1 ? '' : 's'}.`,
    });
  }

  if (
    !data.settings?.hide_ovulation &&
    toggles?.fertile_start !== false &&
    (prediction.fertileStart === today || prediction.fertileStart === addDays(today, 1))
  ) {
    banners.push({
      id: 'fertile-start',
      tone: 'info',
      text:
        prediction.fertileStart === today
          ? 'Fertile window starts today.'
          : 'Fertile window starts tomorrow.',
    });
  }

  if (toggles?.low_stock !== false) {
    const threshold = data.settings?.run_low_days ?? 7;
    for (const med of data.meds) {
      if (med.archived || med.times_of_day.length === 0) continue;
      if (med.stock_qty <= 0) {
        banners.push({ id: `out-${med.id}`, tone: 'warn', text: `Out of ${med.name}.` });
        continue;
      }
      const from = supplyFrom(med, data.medLogs, today);
      const supply = daysOfSupply(med, from);
      if (supply > 0 && supply <= threshold) {
        banners.push({
          id: `low-${med.id}`,
          tone: 'warn',
          text: `Running low: ${med.name} — about ${supply} day${supply === 1 ? '' : 's'} left, runs out ~${runOutDate(med, from)}.`,
        });
      }
    }
  }

  return banners;
}

export default function Banners() {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const banners = useBanners().filter((b) => !dismissed.has(b.id));
  if (banners.length === 0) return null;
  return (
    <div className="banners" role="region" aria-label="Reminders">
      {banners.map((b) => (
        <div key={b.id} className={`banner banner-${b.tone}`} role="status">
          <span>{b.text}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setDismissed((s) => new Set(s).add(b.id))}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
