import { useEffect, useRef } from 'react';
import { monthGrid } from '@shared/dates.ts';
import type { DayMarks } from '../lib/calendarMarks';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Flo-style year view: 12 mini month grids per year with the same marks
 * scaled down. Tapping a month title jumps to Month view for that month. */
export default function YearView({
  years,
  marksFor,
  today,
  onPickMonth,
}: {
  /** Years to render, oldest first (scrolls from earliest logged year). */
  years: number[];
  marksFor: (date: string) => DayMarks;
  today: string;
  onPickMonth: (ym: string) => void;
}) {
  const currentYm = today.slice(0, 7);
  const curRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    curRef.current?.scrollIntoView({ block: 'start' });
  }, [currentYm]);

  return (
    <div className="year-view">
      {years.map((year) => (
        <section
          key={year}
          className="year-block"
          ref={Number(currentYm.slice(0, 4)) === year ? (el) => { curRef.current = el; } : undefined}
        >
          <h2 className="year-title retro">{year}</h2>
          <div className="year-months">
            {Array.from({ length: 12 }, (_, i) => {
              const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
              const label = new Date(`${ym}-15T00:00:00`).toLocaleDateString(undefined, {
                month: 'short',
              });
              return (
                <div key={ym} className="mini-month">
                  <button
                    type="button"
                    className="mini-title"
                    onClick={() => onPickMonth(ym)}
                    aria-label={`${label} ${year}`}
                  >
                    {label}
                  </button>
                  <div className="mini-grid" aria-hidden>
                    {WEEKDAYS.map((d, j) => (
                      <span key={j} className="mini-wd">
                        {d}
                      </span>
                    ))}
                    {monthGrid(year, i + 1, 0).map((date) => {
                      const m = marksFor(date);
                      const inMonth = date.slice(0, 7) === ym;
                      const cls = [
                        'mini-cell',
                        !inMonth ? 'other-month' : '',
                        date === today ? 'today' : '',
                        m.period ? 'mark-period' : '',
                        m.predictedPeriod ? 'mark-pred-period' : '',
                        m.fertile ? 'mark-fertile' : '',
                        m.ovulation ? 'mark-ov' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <span key={date} className={cls}>
                          {inMonth ? Number(date.slice(8, 10)) : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
