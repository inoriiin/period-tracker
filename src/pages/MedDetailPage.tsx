import { useMemo, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { addDays, eachDay, monthGrid } from '@shared/dates.ts';
import {
  adherence,
  cycleStartForPackDay,
  daysOfSupply,
  isOnDay,
  isPaused,
  nextRestart,
  runOutDate,
  supplyFrom,
  type Medication,
} from '@shared/medSchedule.ts';
import { formatDate, formatTime } from '../lib/format';
import DoseEditor from '../components/DoseEditor';
import MedForm from '../components/MedForm';
import { Button, Card, Field } from '../components/ui';
import { useData } from '../data/DataProvider';
import { useToday } from '../hooks/useToday';
import { scheduleSummary, statusSummary } from './MedsPage';

const STATUS_ICON = { taken: '✓', skipped: '–', missed: '✗' } as const;

function ScheduleStrip({ med, today }: { med: Medication; today: string }) {
  const end = addDays(today, 100);
  const restart = nextRestart(med, today);
  const months = [...new Set(eachDay(today, end).map((d) => d.slice(0, 7)))];
  return (
    <div className="sched-strip">
      {months.map((mo) => {
        const [y, m] = mo.split('-').map(Number);
        return (
          <div key={mo} className="mini-month">
            <div className="mini-title">
              {new Date(`${mo}-15T00:00:00`).toLocaleDateString(undefined, {
                month: 'short',
                year: 'numeric',
              })}
            </div>
            <div className="mini-grid">
              {monthGrid(y, m, 0).map((d) => {
                if (d.slice(0, 7) !== mo) return <span key={d} />;
                const outOfSchedule =
                  d < med.start_date || (med.end_date !== null && d > med.end_date);
                const on = isOnDay(med, d);
                const paused = isPaused(med, d);
                return (
                  <span
                    key={d}
                    className={`mini-day ${paused ? 'mini-paused' : on ? 'mini-on' : 'mini-break'} ${outOfSchedule ? 'mini-none' : ''} ${d === restart ? 'mini-restart' : ''} ${d === today ? 'mini-today' : ''}`}
                    title={`${d}${paused ? ' (paused)' : on ? '' : ' (break)'}`}
                  >
                    {outOfSchedule ? '' : on ? Number(d.slice(8, 10)) : '–'}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function MedDetailPage() {
  const { id } = useParams();
  const { data, run } = useData();
  const today = useToday();
  const med = data?.meds.find((m) => m.id === id);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelPurchase, setConfirmDelPurchase] = useState<string | null>(null);
  const [doseEdit, setDoseEdit] = useState<{ date: string; slot: string } | null>(null);
  const [backDate, setBackDate] = useState(today);
  const [newCycleStart, setNewCycleStart] = useState(today);
  const [dayN, setDayN] = useState(1);
  const [stockEdit, setStockEdit] = useState<string | null>(null);
  const [purchase, setPurchase] = useState({
    date: today,
    time: '',
    place: '',
    location: '',
    price: '',
    currency: 'PHP',
    quantity: '',
    note: '',
    addToStock: true,
  });
  const [err, setErr] = useState<string | null>(null);
  const [nav, setNav] = useState(false);

  const logs = useMemo(() => (data?.medLogs ?? []).filter((l) => l.med_id === id), [data, id]);
  const grid = useMemo(
    () => (med ? adherence(med, data?.medLogs ?? [], today, 14) : []),
    [med, data, today],
  );

  if (!med) {
    return (
      <Card>
        <p>
          Medication not found. <NavLink to="/meds">Back to meds</NavLink>
        </p>
      </Card>
    );
  }

  const from = supplyFrom(med, data?.medLogs ?? [], today);
  const runOut = runOutDate(med, from);
  const supply = daysOfSupply(med, from);
  const restart = nextRestart(med, today);
  const previewRestart = (newStart: string) =>
    nextRestart({ ...med, cycle_start: newStart }, today);
  const purchases = (data?.purchases ?? [])
    .filter((p) => p.med_id === med.id)
    .sort((a, b) => b.purchased_date.localeCompare(a.purchased_date));

  const save = async (fn: Parameters<typeof run>[0]) => {
    setErr(null);
    try {
      await run(fn);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    }
  };

  const cellFor = (date: string, slot: string) =>
    logs.find((l) => l.date === date && l.scheduled_time === slot);

  return (
    <div className="med-detail">
      <p>
        <NavLink to="/meds">← All meds</NavLink>
      </p>
      <Card>
        <div className="row space-between">
          <h1 className="retro">
            <span className={`sw med-color sw-${med.color ?? 'sage'}`} aria-hidden />{' '}
            {med.name}
          </h1>
          <div className="row">
            <Button variant="ghost" onClick={() => setEditing(true)}>
              Edit
            </Button>
            {confirmArchive ? (
              <>
                <Button
                  variant="danger"
                  onClick={() =>
                    void save((r) => r.setMedArchived(med.id, true)).then(() => setNav(true))
                  }
                >
                  Confirm archive
                </Button>
                <Button variant="ghost" onClick={() => setConfirmArchive(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="danger" onClick={() => setConfirmArchive(true)}>
                Archive
              </Button>
            )}
          </div>
        </div>
        <p>
          {med.dose} {med.form && `· ${med.form}`} · {scheduleSummary(med)}
        </p>
        <p>
          {statusSummary(med, today)}
          {restart && ` · Next restart: ${formatDate(restart)}`}
        </p>
        {med.instructions && <p className="hint">{med.instructions}</p>}
        {med.notes && <p className="hint">{med.notes}</p>}
      </Card>
      {nav && (
        <Card>
          <p>
            Archived. <NavLink to="/meds">Back to meds</NavLink>
          </p>
        </Card>
      )}
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}

      <Card title="Schedule (next months)">
        <ScheduleStrip med={med} today={today} />
        <p className="hint">
          hatched – = break day{restart ? ', outlined = restart' : ''}, lavender = paused.
        </p>
      </Card>

      <Card title="Correct cycle">
        <div className="row">
          <Field label="I actually started this pack on" htmlFor="cc-date">
            <input
              id="cc-date"
              type="date"
              value={newCycleStart}
              onChange={(e) => setNewCycleStart(e.target.value)}
            />
          </Field>
          <Button
            variant="ghost"
            onClick={() =>
              void save((r) => r.saveMedication({ id: med.id, name: med.name, cycle_start: newCycleStart }))
            }
          >
            Set start
          </Button>
        </div>
        <p className="hint">
          New next restart:{' '}
          {previewRestart(newCycleStart) ? formatDate(previewRestart(newCycleStart)!) : 'none (continuous/ended)'}
        </p>
        <div className="row">
          <Field label="Today is day N of the pack" htmlFor="cc-n">
            <input
              id="cc-n"
              type="number"
              min={1}
              value={dayN}
              onChange={(e) => setDayN(Math.max(1, Number(e.target.value) || 1))}
            />
          </Field>
          <Button
            variant="ghost"
            onClick={() =>
              void save((r) =>
                r.saveMedication({
                  id: med.id,
                  name: med.name,
                  cycle_start: cycleStartForPackDay(today, dayN),
                }),
              )
            }
          >
            Set day {dayN}
          </Button>
        </div>
        <p className="hint">
          New next restart:{' '}
          {previewRestart(cycleStartForPackDay(today, dayN))
            ? formatDate(previewRestart(cycleStartForPackDay(today, dayN))!)
            : 'none (continuous/ended)'}
        </p>
      </Card>

      <Card title="Last 14 days">
        <div className="adherence-wrap">
          <table className="adherence">
            <thead>
              <tr>
                <th>Date</th>
                {med.times_of_day.map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...grid].reverse().map((d) => (
                <tr key={d.date} className={d.on ? '' : 'break-row'}>
                  <th scope="row">
                    {formatDate(d.date)}
                    {!d.on && <span className="hint"> (break)</span>}
                  </th>
                  {d.slots.map((s) => (
                    <td key={s.scheduled_time}>
                      {d.on || s.status ? (
                        <button
                          type="button"
                          className={`ad-cell st-${s.status ?? 'pending'}`}
                          onClick={() =>
                            setDoseEdit({ date: d.date, slot: s.scheduled_time })
                          }
                          aria-label={`${formatDate(d.date)} ${s.scheduled_time} ${s.status ?? 'pending'}`}
                          title={
                            s.status === 'taken' && cellFor(d.date, s.scheduled_time)?.taken_at
                              ? `Taken ${formatTime(cellFor(d.date, s.scheduled_time)!.taken_at!)}`
                              : undefined
                          }
                        >
                          {s.status ? STATUS_ICON[s.status] : '?'}
                        </button>
                      ) : (
                        <span className="ad-cell st-break">–</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row">
          <Field label="Log a dose on another date" htmlFor="bd-date">
            <input
              id="bd-date"
              type="date"
              value={backDate}
              onChange={(e) => setBackDate(e.target.value)}
            />
          </Field>
          {med.times_of_day.map((t) => (
            <Button
              key={t}
              variant="ghost"
              onClick={() => setDoseEdit({ date: backDate, slot: t })}
            >
              {t}
            </Button>
          ))}
        </div>
        {!isOnDay(med, backDate) && <p className="hint">That was a break day.</p>}
      </Card>

      <Card title="Stock">
        <p>
          <b>{med.stock_qty}</b> left
          {runOut
            ? ` · runs out ~${formatDate(runOut)} (${supply} days of supply)`
            : med.stock_qty <= 0
              ? ' · out of stock'
              : ''}
        </p>
        <div className="row">
          <Field label="Correct stock" htmlFor="st-qty">
            <input
              id="st-qty"
              type="number"
              min={0}
              step="any"
              value={stockEdit ?? med.stock_qty}
              onChange={(e) => setStockEdit(e.target.value)}
            />
          </Field>
          <Button
            variant="ghost"
            disabled={stockEdit === null}
            onClick={() =>
              void save((r) => r.setStock(med.id, Number(stockEdit) || 0))
            }
          >
            Update stock
          </Button>
        </div>
      </Card>

      <Card title="Purchases">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const qty = purchase.quantity === '' ? null : Number(purchase.quantity);
            void save((r) =>
              r.addPurchase(
                {
                  med_id: med.id,
                  purchased_date: purchase.date,
                  purchased_time: purchase.time || null,
                  place: purchase.place || null,
                  location: purchase.location || null,
                  price: purchase.price === '' ? null : Number(purchase.price),
                  currency: purchase.currency || 'PHP',
                  quantity: qty,
                  note: purchase.note || null,
                },
                purchase.addToStock && qty !== null,
              ),
            ).then(() =>
              setPurchase({ ...purchase, time: '', place: '', location: '', price: '', quantity: '', note: '' }),
            );
          }}
        >
          <div className="row">
            <Field label="Date" htmlFor="pu-date">
              <input
                id="pu-date"
                type="date"
                required
                value={purchase.date}
                onChange={(e) => setPurchase({ ...purchase, date: e.target.value })}
              />
            </Field>
            <Field label="Time" htmlFor="pu-time">
              <input
                id="pu-time"
                type="time"
                value={purchase.time}
                onChange={(e) => setPurchase({ ...purchase, time: e.target.value })}
              />
            </Field>
          </div>
          <div className="row">
            <Field label="Store / place" htmlFor="pu-place">
              <input
                id="pu-place"
                value={purchase.place}
                onChange={(e) => setPurchase({ ...purchase, place: e.target.value })}
              />
            </Field>
            <Field label="Location / address" htmlFor="pu-loc">
              <input
                id="pu-loc"
                value={purchase.location}
                onChange={(e) => setPurchase({ ...purchase, location: e.target.value })}
              />
            </Field>
          </div>
          <div className="row">
            <Field label="Price" htmlFor="pu-price">
              <input
                id="pu-price"
                type="number"
                min={0}
                step="any"
                value={purchase.price}
                onChange={(e) => setPurchase({ ...purchase, price: e.target.value })}
              />
            </Field>
            <Field label="Currency" htmlFor="pu-cur">
              <input
                id="pu-cur"
                value={purchase.currency}
                onChange={(e) => setPurchase({ ...purchase, currency: e.target.value })}
              />
            </Field>
            <Field label="Quantity" htmlFor="pu-qty">
              <input
                id="pu-qty"
                type="number"
                min={0}
                step="any"
                value={purchase.quantity}
                onChange={(e) => setPurchase({ ...purchase, quantity: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Note" htmlFor="pu-note">
            <input
              id="pu-note"
              value={purchase.note}
              onChange={(e) => setPurchase({ ...purchase, note: e.target.value })}
            />
          </Field>
          {purchase.quantity !== '' && (
            <label className="row-check">
              <input
                type="checkbox"
                checked={purchase.addToStock}
                onChange={(e) => setPurchase({ ...purchase, addToStock: e.target.checked })}
              />
              Add {purchase.quantity} to stock
            </label>
          )}
          <Button type="submit">Log purchase</Button>
        </form>
        <ul className="purchase-list">
          {purchases.map((p) => (
            <li key={p.id} className="purchase-row">
              <span>
                {p.purchased_date}
                {p.purchased_time && ` ${p.purchased_time}`}
                {p.place && ` · ${p.place}`}
                {p.location && ` · ${p.location}`}
                {p.price != null && ` · ${p.currency} ${p.price}`}
                {p.quantity != null && ` · qty ${p.quantity}`}
                {p.note && ` · ${p.note}`}
              </span>
              {confirmDelPurchase === p.id ? (
                <span className="row">
                  <Button
                    variant="danger"
                    onClick={() =>
                      void save((r) => r.deletePurchase(p.id)).then(() =>
                        setConfirmDelPurchase(null),
                      )
                    }
                  >
                    Confirm
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmDelPurchase(null)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button variant="ghost" onClick={() => setConfirmDelPurchase(p.id)}>
                  Delete
                </Button>
              )}
            </li>
          ))}
          {purchases.length === 0 && <li className="hint">No purchases logged yet.</li>}
        </ul>
      </Card>

      {editing && (
        <MedForm
          med={med}
          today={today}
          onSave={async (m) => {
            await run((r) => r.saveMedication(m));
          }}
          onClose={() => setEditing(false)}
        />
      )}
      {doseEdit && (
        <DoseEditor
          med={med}
          date={doseEdit.date}
          slot={doseEdit.slot}
          log={cellFor(doseEdit.date, doseEdit.slot)}
          today={today}
          onClose={() => setDoseEdit(null)}
        />
      )}
    </div>
  );
}
