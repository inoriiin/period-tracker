import { NavLink } from 'react-router-dom';
import { diffDays } from '@shared/dates.ts';
import { cycleHistory, cycleStats } from '@shared/prediction.ts';
import { Card } from '../components/ui';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import { formatDate, formatRange } from '../lib/format';

export default function InsightsPage() {
  const { data } = useData();
  const { today, periodDates } = usePrediction();
  const history = cycleHistory(periodDates, today);
  const stats = cycleStats(history);
  const weights = (data?.dayLogs ?? [])
    .filter((l) => l.weight_kg !== null)
    .sort((a, b) => b.date.localeCompare(a.date));
  const notes = (data?.notes ?? [])
    .filter((n) => n.note)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (!data) return null;
  const enough = history.length >= 2;
  const maxLen = Math.max(20, stats.max ?? 0);
  const scale = 160 / maxLen; // px per day

  return (
    <div className="insights">
      <h1 className="retro">Insights</h1>
      <div className="home-grid">
        <Card title={`Your average cycle length: ${stats.avgCycle ?? '—'} days`}>
          {!enough ? (
            <p className="empty">
              Log at least two periods to see cycle insights.{' '}
              <NavLink to="/calendar">Open calendar</NavLink>
            </p>
          ) : (
            <>
              <div className="cycle-cols" role="img" aria-label="Cycle duration chart">
                {history
                  .slice()
                  .reverse()
                  .map((c) => (
                    <div key={c.start} className="col" title={`${c.length} days`}>
                      <div
                        className={`col-bar ${c.current ? 'col-current' : ''} ${
                          !c.current &&
                          (Math.abs(c.length - (stats.avgCycle ?? 0)) > 7 ||
                            c.length < 21 ||
                            c.length > 35)
                            ? 'col-outlier'
                            : ''
                        }`}
                        style={{ height: Math.max(8, c.length * 1.8) }}
                      />
                    </div>
                  ))}
              </div>
              <ul className="cycle-rows">
                {history.map((c) => {
                  const outlier =
                    !c.current &&
                    (Math.abs(c.length - (stats.avgCycle ?? 0)) > 7 ||
                      c.length < 21 ||
                      c.length > 35);
                  return (
                    <li key={c.start} className={`cycle-row ${outlier ? 'cycle-outlier' : ''}`}>
                      <div className="cycle-row-head">
                        <span className="cycle-range">
                          {c.current && <span className="chip-current">CURRENT CYCLE</span>}
                          {formatRange(c.start, c.end)}
                          {outlier && (
                            <span className="outlier-flag" title="Outside your usual range">
                              ⚠
                            </span>
                          )}
                        </span>
                        <b>{c.length} days</b>
                      </div>
                      <div className="cycle-bar-track">
                        <div
                          className="cycle-bar-period"
                          style={{ width: Math.min(120, c.periodLength * scale) }}
                        />
                        <div
                          className="cycle-bar-rest"
                          style={{
                            width: Math.max(8, (c.length - c.periodLength) * scale),
                          }}
                        />
                        <div
                          className="avg-line"
                          style={{ left: (stats.avgCycle ?? 0) * scale }}
                          aria-hidden
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="avg-legend">— — average ({stats.avgCycle} days)</p>
            </>
          )}
        </Card>

        <Card title={`Period length: avg ${stats.avgPeriod ?? '—'} days`}>
          {!enough ? (
            <p className="empty">Log periods to see period-length stats.</p>
          ) : (
            <ul className="mini-rows">
              {history.map((c) => (
                <li key={c.start}>
                  {formatRange(c.start, c.end)} — {c.periodLength} day
                  {c.periodLength === 1 ? '' : 's'}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={
            weights.length
              ? `Weight: latest ${weights[0].weight_kg} kg`
              : 'Weight'
          }
        >
          {weights.length === 0 ? (
            <p className="empty">Log weight from a day's panel to see trends.</p>
          ) : (
            <>
              <svg
                className="weight-chart"
                viewBox="0 0 300 90"
                role="img"
                aria-label="Weight trend"
              >
                <polyline
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="2"
                  points={weights
                    .slice()
                    .reverse()
                    .map((w, _i, arr) => {
                      const xs = arr.map((x) => x.date);
                      const [t0, t1] = [xs[0], xs[xs.length - 1]];
                      const span = Math.max(1, diffDays(t0, t1));
                      const x = 8 + (diffDays(t0, w.date) / span) * 284;
                      const ws = arr.map((x) => x.weight_kg ?? 0);
                      const lo = Math.min(...ws);
                      const hi = Math.max(...ws);
                      const y = 80 - (((w.weight_kg ?? 0) - lo) / Math.max(1, hi - lo)) * 64;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              </svg>
              <ul className="mini-rows">
                {weights.slice(0, 10).map((w) => (
                  <li key={w.date}>
                    {formatDate(w.date)} — {w.weight_kg} kg
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card title="Notes">
          {notes.length === 0 ? (
            <p className="empty">No notes yet — add them from a day's panel.</p>
          ) : (
            <ul className="mini-rows">
              {notes.slice(0, 20).map((n) => (
                <li key={n.date}>
                  <b>{formatDate(n.date)}</b> — {n.note}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
