// Pure reminder-computation module for the send-reminders Edge Function.
// Deliberately accepts NO activity data: sexual activity never goes into email.

import { localDateTime } from './dates.ts';
import {
  daysOfSupply,
  dosesForDate,
  runOutDate,
  supplyFrom,
  type MedLog,
  type Medication,
} from './medSchedule.ts';
import { predict } from './prediction.ts';

export type ReminderType =
  | 'dose_due'
  | 'missed_dose'
  | 'period_soon'
  | 'period_today'
  | 'fertile_start'
  | 'low_stock';

export interface DueReminder {
  type: ReminderType;
  ref_id: string;
  /** Local 'YYYY-MM-DD' the reminder belongs to (dedupe key part). */
  date: string;
  line: string;
}

export interface SettingsRow {
  display_name: string;
  default_cycle_len: number;
  default_period_len: number;
  timezone: string;
  run_low_days: number;
  /** Luteal phase length (null = 14). */
  luteal_len?: number | null;
  /** When true, ovulation/fertile predictions are hidden — no fertile reminders. */
  hide_ovulation?: boolean;
  reminder_toggles: {
    dose_due?: boolean;
    missed_dose?: boolean;
    missed_delay_min?: number;
    period_soon?: boolean;
    period_soon_days?: number;
    period_today?: boolean;
    fertile_start?: boolean;
    low_stock?: boolean;
  };
}

export interface ReminderInput {
  now: Date;
  settings: SettingsRow;
  meds: Medication[];
  medLogs: MedLog[];
  periodDates: string[];
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** computeDueReminders — returns all reminders due in this run. */
export function computeDueReminders(input: ReminderInput): DueReminder[] {
  const { now, settings, meds, medLogs, periodDates } = input;
  const t = settings.reminder_toggles ?? {};
  const tz = settings.timezone;
  const { date: today, minutes } = localDateTime(now, tz);
  const out: DueReminder[] = [];

  const hasLog = (medId: string, slot: string) =>
    medLogs.some(
      (l) => l.med_id === medId && l.date === today && l.scheduled_time === slot,
    );

  // --- dose reminders (checked every run) ---
  for (const med of meds) {
    if (med.archived) continue;
    for (const { scheduled_time: slot } of dosesForDate(med, today)) {
      const start = toMin(slot);
      const ref = `${med.id}@${slot}`;
      if (t.dose_due !== false && minutes >= start && minutes < start + 60 && !hasLog(med.id, slot)) {
        out.push({
          type: 'dose_due',
          ref_id: ref,
          date: today,
          line: `Time to take your ${slot} meds: ${med.name}`,
        });
      }
      const delay = t.missed_delay_min ?? 60;
      if (
        t.missed_dose === true &&
        minutes >= start + delay &&
        minutes < start + delay + 60 &&
        !hasLog(med.id, slot)
      ) {
        out.push({
          type: 'missed_dose',
          ref_id: ref,
          date: today,
          line: `Did you take your ${slot} ${med.name}? It isn't marked yet.`,
        });
      }
    }
  }

  // --- daytime-only types (08:00–21:59 local) ---
  const daytime = minutes >= 8 * 60 && minutes < 22 * 60;
  if (!daytime) return out;

  const name = settings.display_name || 'Ylya';
  const pred = predict(
    periodDates,
    {
      defaultCycleLen: settings.default_cycle_len,
      defaultPeriodLen: settings.default_period_len,
      lutealLen: settings.luteal_len ?? 14,
    },
    today,
  );

  if (t.period_today !== false && pred.daysUntilPeriod === 0) {
    out.push({
      type: 'period_today',
      ref_id: pred.nextPeriodStart,
      date: today,
      line: `${name}, your period may start today.`,
    });
  }
  const soonDays = t.period_soon_days ?? 2;
  if (t.period_soon !== false && pred.daysUntilPeriod === soonDays) {
    out.push({
      type: 'period_soon',
      ref_id: pred.nextPeriodStart,
      date: today,
      line: `Heads up ${name} — your period may start in about ${soonDays} day${
        soonDays === 1 ? '' : 's'
      } (~${pred.nextPeriodStart}).`,
    });
  }
  if (
    t.fertile_start !== false &&
    settings.hide_ovulation !== true &&
    today === pred.fertileStart
  ) {
    out.push({
      type: 'fertile_start',
      ref_id: pred.fertileStart,
      date: today,
      line: `${name}, your fertile window starts today (blue days on the calendar).`,
    });
  }

  if (t.low_stock !== false) {
    for (const med of meds) {
      if (med.archived || med.times_of_day.length === 0) continue;
      if (med.stock_qty <= 0) {
        out.push({
          type: 'low_stock',
          ref_id: med.id,
          date: today,
          line: `${med.name} is out of stock.`,
        });
        continue;
      }
      const from = supplyFrom(med, medLogs, today);
      const supply = daysOfSupply(med, from);
      if (supply > 0 && supply <= settings.run_low_days) {
        out.push({
          type: 'low_stock',
          ref_id: med.id,
          date: runOutDate(med, from) ?? today,
          line: `${med.name} is running low — about ${supply} day${
            supply === 1 ? '' : 's'
          } left (runs out ~${runOutDate(med, from)}).`,
        });
      }
    }
  }

  return out;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One digest email for the due reminders of this run. */
export function buildDigestEmail(
  reminders: DueReminder[],
  displayName: string,
): { subject: string; text: string; html: string } {
  const subject =
    reminders.length === 1
      ? reminders[0].line
      : `${displayName}, you have ${reminders.length} reminders`;
  const text = `Hi ${displayName},\n\n${reminders
    .map((r) => `- ${r.line}`)
    .join('\n')}\n\n— Ylya's Tracker`;
  const html = `<div style="font-family:system-ui,sans-serif;color:#2b2420;max-width:32rem">` +
    `<p>Hi ${esc(displayName)},</p>` +
    `<ul>${reminders
      .map(
        (r) =>
          `<li style="margin:.4rem 0;padding:.5rem .8rem;border:2px solid #2b2420;border-radius:8px;background:#fbf6ec">${esc(r.line)}</li>`,
      )
      .join('')}</ul>` +
    `<p style="font-size:.8rem;color:#7a6f66">— Ylya's Tracker</p></div>`;
  return { subject, text, html };
}
