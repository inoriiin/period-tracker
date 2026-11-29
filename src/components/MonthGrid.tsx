import type { DayMarks } from '../lib/calendarMarks';
import type { ReactNode } from 'react';

interface Props {
  dates: string[];
  /** 'YYYY-MM' of the displayed month; other-month cells are dimmed. */
  month: string;
  marksFor: (date: string) => DayMarks;
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
  /** Phase 6 slot: extra markers (e.g. med dose dots) per date. */
  renderExtras?: (date: string) => ReactNode;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function MonthGrid({
  dates,
  month,
  marksFor,
  today,
  selected,
  onSelect,
  renderExtras,
}: Props) {
  return (
    <div className="month-grid" role="grid" aria-label="Calendar">
      {WEEKDAYS.map((d) => (
        <div key={d} className="weekday" role="columnheader">
          {d}
        </div>
      ))}
      {dates.map((date) => {
        const m = marksFor(date);
        const classes = [
          'day-cell',
          date.slice(0, 7) !== month ? 'other-month' : '',
          date === today ? 'today' : '',
          date === selected ? 'selected' : '',
          m.period ? 'mark-period' : '',
          m.predictedPeriod ? 'mark-pred-period' : '',
          m.fertile ? 'mark-fertile' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={date}
            type="button"
            role="gridcell"
            className={classes}
            onClick={() => onSelect(date)}
            aria-label={date}
            aria-pressed={date === selected}
          >
            <span className="day-num">{Number(date.slice(8, 10))}</span>
            <span className="day-icons" aria-hidden>
              {m.period && <span className="ic" title="Period">💧</span>}
              {m.ovulation && <span className="ic ic-ov" title="Ovulation">✦</span>}
              {m.note && <span className="ic" title="Note">✎</span>}
              {m.activity && <span className="ic" title="Activity">♥</span>}
              {renderExtras?.(date)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
