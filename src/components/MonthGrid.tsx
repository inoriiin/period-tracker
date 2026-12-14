import type { DayMarks } from '../lib/calendarMarks';

interface Props {
  dates: string[];
  /** 'YYYY-MM' of the displayed month; other-month cells are dimmed. */
  month: string;
  marksFor: (date: string) => DayMarks;
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
  /** Hide the weekday header (year view). */
  compact?: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function MonthGrid({
  dates,
  month,
  marksFor,
  today,
  selected,
  onSelect,
  compact = false,
}: Props) {
  return (
    <div className={`month-grid${compact ? ' mini' : ''}`} role="grid" aria-label="Calendar">
      {!compact &&
        WEEKDAYS.map((d) => (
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
          m.ovulation ? 'mark-ov' : '',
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
            aria-label={`${date}${date === today ? ' (today)' : ''}`}
            aria-pressed={date === selected}
          >
            {!compact && m.cycleDay !== null && (
              <span className="cday" aria-hidden>
                {m.cycleDay}
              </span>
            )}
            <span className="day-num">{Number(date.slice(8, 10))}</span>
            {!compact && (
              <span className="day-icons" aria-hidden>
                {m.hasData && <span className="ic ic-data">●</span>}
                {m.sex && <span className="ic ic-sex">♥</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
