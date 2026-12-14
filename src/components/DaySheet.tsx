import type { ReactNode } from 'react';
import { addDays } from '@shared/dates.ts';
import { fertileInfoForDate, cycleDayFor, pregnancyChanceForTags, type Phase } from '@shared/prediction.ts';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { formatDay } from '../lib/format';
import DayLogPanel from './DayLogPanel';
import { Button } from './ui';

const SHORT_DISCLAIMER =
  'Estimates only. This app is not medical advice and is not a reliable form of birth control. Talk to a doctor for health decisions.';
const CHANCE_LABEL = { low: 'Low', medium: 'Medium', high: 'High' } as const;
const CHANCE_ICON = { low: '○', medium: '◐', high: '●' } as const;

/** When ovulation is hidden, "fertile" is never shown as a phase. */
export function displayPhase(phase: Phase, hideOvulation: boolean): Phase {
  return hideOvulation && phase === 'fertile' ? 'follicular' : phase;
}

export default function DaySheet({
  date,
  medsSection,
  onDateChange,
}: {
  date: string;
  /** Slot: rendered inside the sheet (e.g. med doses for the day). */
  medsSection?: ReactNode;
  /** When provided, ‹ › buttons step the viewed day. */
  onDateChange?: (date: string) => void;
}) {
  const { data } = useData();
  const { prediction, periodDates } = usePrediction();
  const hideOvulation = data?.settings?.hide_ovulation ?? false;

  const cycleDay = cycleDayFor(date, periodDates, prediction);
  const w = fertileInfoForDate(date, periodDates, prediction);
  const isPeriod = (data?.periodDays ?? []).some((p) => p.date === date);
  let phase: Phase;
  if (isPeriod) phase = 'menstrual';
  else if (date < w.fertileStart) phase = 'follicular';
  else if (date <= w.fertileEnd) phase = 'fertile';
  else phase = 'luteal';
  const shownPhase = displayPhase(phase, hideOvulation);
  const onFertileDay = !hideOvulation && phase === 'fertile';

  const sexTags = data?.dayLogs.find((l) => l.date === date)?.tags['sex'] ?? [];
  const chance = hideOvulation
    ? null
    : pregnancyChanceForTags(sexTags, date, periodDates, prediction);

  const niceDate = formatDay(date);
  const title = `${niceDate}${cycleDay !== null ? ` · Cycle day ${cycleDay}` : ''}`;

  return (
    <div className="day-sheet">
      <header className="day-head">
        {onDateChange ? (
          <div className="day-stepper">
            <Button variant="ghost" aria-label="Previous day" onClick={() => onDateChange(addDays(date, -1))}>
              ‹
            </Button>
            <h2 className="day-step-title">{title}</h2>
            <Button variant="ghost" aria-label="Next day" onClick={() => onDateChange(addDays(date, 1))}>
              ›
            </Button>
          </div>
        ) : (
          <h2>{title}</h2>
        )}
        <p className="day-meta">
          <span className={`phase-tag phase-${shownPhase}`}>{shownPhase}</span>
          {prediction.isDefault && <span className="hint"> · default estimate</span>}
        </p>
        {chance && (
          <p className={`chance chance-${chance}`}>
            <span>
              Chance of pregnancy: <b>{CHANCE_LABEL[chance]}</b>{' '}
              <span aria-hidden>{CHANCE_ICON[chance]}</span>
            </span>
            <small>{SHORT_DISCLAIMER}</small>
          </p>
        )}
        {!chance && onFertileDay && (
          <p className="hint">In the estimated fertile window.</p>
        )}
      </header>

      <DayLogPanel date={date} />

      {medsSection && <section className="sheet-section">{medsSection}</section>}
    </div>
  );
}
