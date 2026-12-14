import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Field, Segmented } from '../components/ui';
import { useData } from '../data/DataProvider';
import { useTheme, type ThemePref } from '../hooks/useTheme';
import type { ReminderToggles } from '../data/types';

const TIMEZONES = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

export default function SettingsPage() {
  const { data, run } = useData();
  const { signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const s = data?.settings;
  const [cycleLen, setCycleLen] = useState<number | null>(null);
  const [periodLen, setPeriodLen] = useState<number | null>(null);
  const [runLow, setRunLow] = useState<number | null>(null);
  const [tz, setTz] = useState<string | null>(null);
  const [emails, setEmails] = useState<string | null>(null);
  const [toggles, setToggles] = useState<ReminderToggles | null>(null);
  const [luteal, setLuteal] = useState<number | null | undefined>(undefined);
  const [hideOvulation, setHideOvulation] = useState<boolean | null>(null);
  const [showCycleDay, setShowCycleDay] = useState<boolean | null>(null);
  const [hideIcons, setHideIcons] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!s) return <p>No settings row found.</p>;

  const t = toggles ?? s.reminder_toggles;

  async function save() {
    setErr(null);
    setSaved(false);
    try {
      await run((r) =>
        r.updateSettings({
          default_cycle_len: cycleLen ?? s!.default_cycle_len,
          default_period_len: periodLen ?? s!.default_period_len,
          run_low_days: runLow ?? s!.run_low_days,
          timezone: tz ?? s!.timezone,
          recipient_emails: (emails ?? s!.recipient_emails.join('\n'))
            .split(/[\n,]+/)
            .map((e) => e.trim())
            .filter(Boolean),
          reminder_toggles: t,
          luteal_len: luteal === undefined ? s!.luteal_len : luteal,
          hide_ovulation: hideOvulation ?? s!.hide_ovulation,
          show_cycle_day: showCycleDay ?? s!.show_cycle_day,
          hide_activity_icons: hideIcons ?? s!.hide_activity_icons,
        }),
      );
      setSaved(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save');
    }
  }

  const num = (v: string, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && v !== '' ? n : fallback;
  };

  return (
    <div className="settings-page">
      <h1 className="retro">Settings</h1>
      <Card title="Appearance">
        <Segmented<ThemePref>
          label="Theme (this device only)"
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
          value={theme}
          onChange={(v) => {
            if (v) setTheme(v);
          }}
        />
      </Card>
      <Card title="Cycle and ovulation">
        <div className="row">
          <Field label="Cycle length" htmlFor="s-cycle">
            <select
              id="s-cycle"
              value={cycleLen ?? s.default_cycle_len}
              onChange={(e) => setCycleLen(num(e.target.value, s.default_cycle_len))}
            >
              {Array.from({ length: 80 }, (_, i) => i + 21).map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </Field>
          <Field label="Period length" htmlFor="s-period">
            <select
              id="s-period"
              value={periodLen ?? s.default_period_len}
              onChange={(e) => setPeriodLen(num(e.target.value, s.default_period_len))}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Luteal phase" htmlFor="s-luteal">
            <select
              id="s-luteal"
              value={luteal === undefined ? (s.luteal_len ?? 'unset') : (luteal ?? 'unset')}
              onChange={(e) => setLuteal(e.target.value === 'unset' ? null : Number(e.target.value))}
            >
              <option value="unset">Not set (14)</option>
              {Array.from({ length: 10 }, (_, i) => i + 8).map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="hint">
          Predictions use these until you've logged a few periods — then your logged data takes
          over.
        </p>
        <p className="hint">
          Luteal phase: time between ovulation and the start of your period. If you know yours,
          it makes ovulation predictions more accurate.
        </p>
        <label className="row-check">
          <input
            type="checkbox"
            checked={hideOvulation ?? s.hide_ovulation}
            onChange={(e) => setHideOvulation(e.target.checked)}
          />
          Hide ovulation &amp; pregnancy chance
        </label>
        <p className="hint">
          Turn on if you're on hormonal birth control (e.g. the pill) — it stops ovulation, so
          these predictions don't apply.
        </p>
        <label className="row-check">
          <input
            type="checkbox"
            checked={showCycleDay ?? s.show_cycle_day}
            onChange={(e) => setShowCycleDay(e.target.checked)}
          />
          Display cycle day on calendar
        </label>
      </Card>
      <Card title="Meds">
        <Field label="Run-low threshold (days)" htmlFor="s-runlow">
          <input
            id="s-runlow"
            type="number"
            min={0}
            value={runLow ?? s.run_low_days}
            onChange={(e) => setRunLow(num(e.target.value, s.run_low_days))}
          />
        </Field>
      </Card>
      <Card title="Reminders">
        <Field label="Timezone" htmlFor="s-tz">
          <input
            id="s-tz"
            list="tz-list"
            value={tz ?? s.timezone}
            onChange={(e) => setTz(e.target.value)}
          />
          <datalist id="tz-list">
            {TIMEZONES.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </Field>
        <Field label="Reminder recipient emails (one per line)" htmlFor="s-emails">
          <textarea
            id="s-emails"
            rows={2}
            value={emails ?? s.recipient_emails.join('\n')}
            onChange={(e) => setEmails(e.target.value)}
          />
        </Field>
        <p className="hint">
          Reminder emails go here. On Resend free tier only the Resend account email
          receives mail.
        </p>
        {(
          [
            ['dose_due', 'Medication dose due'],
            ['missed_dose', 'Missed dose follow-up'],
            ['period_soon', 'Period expected soon'],
            ['period_today', 'Period expected today'],
            ...(!(hideOvulation ?? s.hide_ovulation)
              ? [['fertile_start', 'Fertile window starting'] as const]
              : []),
            ['low_stock', 'Med running low'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="row-check">
            <input
              type="checkbox"
              checked={t[key]}
              onChange={(e) => setToggles({ ...t, [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
        {t.missed_dose && (
          <Field label="Missed dose delay (minutes)" htmlFor="s-delay">
            <input
              id="s-delay"
              type="number"
              min={5}
              value={t.missed_delay_min}
              onChange={(e) =>
                setToggles({ ...t, missed_delay_min: num(e.target.value, t.missed_delay_min) })
              }
            />
          </Field>
        )}
        {t.period_soon && (
          <Field label="Days before period to remind" htmlFor="s-soon">
            <input
              id="s-soon"
              type="number"
              min={0}
              max={14}
              value={t.period_soon_days}
              onChange={(e) =>
                setToggles({ ...t, period_soon_days: num(e.target.value, t.period_soon_days) })
              }
            />
          </Field>
        )}
      </Card>
      <Card title="Privacy">
        <label className="row-check">
          <input
            type="checkbox"
            checked={hideIcons ?? s.hide_activity_icons}
            onChange={(e) => setHideIcons(e.target.checked)}
          />
          Hide activity icons (♥) on the calendar
        </label>
      </Card>
      {err && (
        <p className="inline-error" role="alert">
          {err}
        </p>
      )}
      <div className="row">
        <Button onClick={() => void save()}>Save settings</Button>
        {saved && <span role="status">Saved ✓</span>}
        <Button variant="ghost" onClick={() => void signOut()}>
          Lock / sign out
        </Button>
      </div>
    </div>
  );
}
