# Ylya's Tracker

A private period + medication tracker. One user, one passphrase, self-hosted on Supabase (free tier) and GitHub Pages. It tracks period days, predicts the next period / fertile window / ovulation, logs notes, moods, symptoms and intimacy (privately), tracks medications (daily and cyclic like 21-on/7-off) with doses, stock and purchases, and sends reminder emails via a Supabase Edge Function (Gmail SMTP, Resend fallback).

**Estimates only. This app is not medical advice and is not a reliable form of birth control. Talk to a doctor for health decisions.**

## Local development

Copy `.env.example` → `.env`, fill in the three `VITE_*` vars (from your Supabase project → Settings → API, plus the login email), then:

```sh
npm install
npm run dev
```

Sign in with the passphrase you set on the Auth user (see Supabase setup).

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm test` | Unit tests (vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run format` | Prettier write |
| `npm run format:check` | Prettier check |
| `npx supabase db push --remote` | Apply `supabase/migrations/` to the linked project (`--remote` needed on CLI v3+) |
| `npx supabase functions deploy send-reminders --use-api` | Deploy the reminder Edge Function (no Docker needed) |

Deploy to the site: push to `main` — the `deploy` GitHub Action builds and publishes to GitHub Pages.

## Environment variables

### Frontend (`VITE_*` — end up in the public JS bundle)

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key (safe to ship; RLS protects the data) |
| `VITE_LOGIN_EMAIL` | Email of the single Auth user. **It is public** — it's only the account identifier; the passphrase protects access, and RLS protects all data. |

Copy `.env.example` → `.env` for local dev. `.env` is gitignored.

### Supabase Edge Function secrets (set via `npx supabase secrets set`)

| Secret | Purpose |
| --- | --- |
| `CRON_SECRET` | **Required** — long random string shared with the pg_cron job; the function rejects calls without it (`verify_jwt = false`, so no service-key bearer is needed) |
| `GMAIL_USER` + `GMAIL_APP_PASSWORD` | Recommended — Gmail SMTP sender (App Password, not the normal password). Takes precedence when set. |
| `RESEND_API_KEY` | Optional fallback provider — Resend API key, used when Gmail secrets aren't set |
| `EMAIL_FROM` | Optional From header override (default: `Ylya's Tracker <GMAIL_USER>` or the Resend default below) |
| `REMINDER_TO` | Comma-separated recipients, used when `settings.recipient_emails` is empty |
| `RESEND_FROM` | Optional From address for the Resend path (default `onboarding@resend.dev`) |

### Vault secrets (for the pg_cron job, created in SQL — see setup)

`project_url` (e.g. `https://<ref>.supabase.co`) and `cron_secret` (same value as the `CRON_SECRET` function secret). **Never commit these.**

### GitHub Actions secrets

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_LOGIN_EMAIL` — used by the deploy and keepalive workflows.

## Supabase setup (one time)

1. Create a free project at supabase.com → get the project ref, URL and anon key (Settings → API). No global CLI install needed — use `npx supabase@latest`.
2. Link and push the schema:

   ```sh
   npx supabase@latest login
   npx supabase link --project-ref <ref>
   npx supabase db push --remote   # applies migrations (tables, RLS, views, triggers, cron)
                                 # --remote is required on CLI v3+ (default is local)
   ```

3. **Dashboard → Authentication → Sign In / Providers: disable new sign-ups** (the app is invite-only; the `config.toml` `[auth]` settings only affect local dev, so this must be done in the dashboard).
4. **Auth → Users → Add user**: the login email + the shared passphrase as the password, tick "Auto Confirm User".
5. Generate one long random string — it will be both the `CRON_SECRET` function secret and the `cron_secret` Vault entry. Set all function secrets:

   ```sh
   npx supabase secrets set CRON_SECRET=<long random string> \
     GMAIL_USER=<gmail address> \
     GMAIL_APP_PASSWORD=<app password> \
     REMINDER_TO=<her email>
   ```

   Recipients: `REMINDER_TO` is the fallback — for a permanent list either rely on it or set settings directly (SQL editor):

   ```sql
   update settings set recipient_emails = array['<her email>'] where id = 1;
   ```

6. Vault secrets for the cron job (SQL editor):

   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   select vault.create_secret('<the same long random string>', 'cron_secret');
   ```

7. Deploy the function:

   ```sh
   npx supabase functions deploy send-reminders --use-api   # no Docker needed
   ```

8. Test it (sends a test email immediately):

   ```sh
   curl -X POST https://<ref>.supabase.co/functions/v1/send-reminders \
     -H "x-cron-secret: <the same long random string>" \
     -H "Content-Type: application/json" -d '{"test":true}'
   ```

The function has `verify_jwt = false` and authenticates callers via `x-cron-secret` instead — new Supabase projects issue `sb_secret_*`/`sb_publishable_*` keys that aren't JWTs, so a bearer-token approach is fragile. The migration `20261129000002_cron.sql` schedules a pg_cron job that POSTs the secret to the function every 15 minutes; rerunning `npx supabase db push --remote` is safe (the schedule is idempotent).

## Verifying Row Level Security

Every table denies the anon key — check with curl (expect `[]` or a permission error for each):

```sh
for t in settings period_days day_notes activity_logs medications med_log purchases cycles; do
  echo "== $t"
  curl -s "https://<ref>.supabase.co/rest/v1/$t?select=*" \
    -H "apikey: <anon key>" -H "Authorization: Bearer <anon key>"
done
```

Only the authenticated user (the login email above) can read/write.

## Email setup — Gmail SMTP (recommended)

1. On the Gmail account that should send reminders, enable **2-Step Verification**, then create an **App Password** (Google Account → Security → 2-Step Verification → App passwords). It is not the normal Gmail password.
2. `supabase secrets set GMAIL_USER=<gmail address> GMAIL_APP_PASSWORD=<app password>` — mail is sent from the Gmail address via `smtp.gmail.com:465`.
3. Gmail sending limits (~500/day for regular accounts) are far above what the digest uses.
4. To email **two different people**, set `REMINDER_TO` (or `settings.recipient_emails`) to a comma-separated list.
5. **Optional fallback — Resend:** if `GMAIL_USER`/`GMAIL_APP_PASSWORD` are unset and `RESEND_API_KEY` is set, mail goes through Resend instead (free tier: 100/day, 3,000/month — but without a verified domain it only delivers to the Resend account's own address and must send from `onboarding@resend.dev`; `RESEND_FROM` and `EMAIL_FROM` override the From header).
6. The function batches all due reminders into **one digest email** per run, claims dedupe rows in `reminder_log` (no repeats), caps sends at 90/day, and on failure logs a clear message (function logs in the Supabase dashboard) and retries next run. The JSON response reports which `provider` sent the mail.

## Deploying to GitHub Pages

1. Repo → **Settings → Pages → Source: GitHub Actions**.
2. Repo → Settings → Secrets → Actions: add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_LOGIN_EMAIL`.
3. Push to `main` — `.github/workflows/deploy.yml` builds and publishes.
4. Live at `https://<your-github-username>.github.io/period-tracker/` — HashRouter means in-app routes look like `/#/calendar`, `/#/meds`.

## Using it in an App Inventor app (WebView wrapper)

- `WebViewer.HomeUrl = "https://<your-github-username>.github.io/period-tracker/"`, `FollowLinks = true`.
- Enable JavaScript on the WebViewer (`WebViewer1.UsesLocation` can stay off).
- `BackPressed`: `if WebViewer1.CanGoBack then WebViewer1.GoBack else close screen`.
- `ErrorOccurred`: show a "check your connection" screen with a retry button that reloads `HomeUrl`.
- Quirks found: HTML `date`/`time`/`number` inputs use the device's native pickers inside a WebView (good); auth/session persistence needs `localStorage`, which the App Inventor WebViewer supports; everything is in-page — no `window.open`, popups, `alert`/`confirm`/`prompt`, or external tabs, so nothing escapes the WebView.

## How prediction works (and the API findings behind it)

Before building, free public cycle-prediction APIs were surveyed: **APIVerve's Menstrual Cycle API** (third-party, needs an API key), **Cyclewise** (keyless REST/MCP, but implements the same textbook formula and sends health data to a third party), and **Flo/Clue** (no public API). Decision: a **local pure algorithm** in `supabase/functions/_shared/prediction.ts` — no health data leaves the app, it's unit-tested, and the interface is swappable if a trusted API ever appears.

Algorithm:

- Cycle lengths = gaps between consecutive logged period starts; the prediction uses the average of the **last ≤6 completed cycles**; falls back to the user's default (`28/5`) and flags `isDefault` when there isn't enough history.
- Next period = last start + avg cycle; predicted period lasts the average period length.
- Ovulation = next period start − 14 days; **fertile window = ovulation −5 … +1 (7 days inclusive)**.
- `irregular` when the cycle-length range > 7 days (the UI shows "estimate is rough").
- PMS estimate = the days just before the predicted start.

## Known constraints / free tiers

- **Supabase free tier** pauses projects after ~1 week of inactivity. Mitigations: `.github/workflows/keepalive.yml` pings the REST API every 3 days, and the reminder cron hits the project every 15 min once configured.
- **Email limits**: Gmail ~500/day (plenty); the Resend fallback's free tier is 100/day, 3,000/month and — without a verified domain — mail goes only to the account owner's address. Digest batching + the 90/day cap keep usage low.
- **Public repo**: code only — no secrets, `.env`, health data, or the spec. The passphrase/email live only in `.env`/Supabase/CI secrets.
- This is an estimation aid, not a medical device; the disclaimer above is shown in the app footer on every page.

## Data model

Postgres (all tables have RLS enabled, policies allow the authenticated user only, `anon` has no grants):

- `settings` — one row (id=1): name, timezone, defaults (cycle/period length, run-low days), `recipient_emails`, `reminder_toggles`, `hide_activity_icons`
- `period_days` — date + flow/symptoms/mood/note; `cycles` view derives cycles from contiguous ranges
- `day_notes` — one note + mood per date
- `activity_logs` — intimacy entries (kept out of reminder emails by design)
- `medications` — schedule (days_on/off, times_of_day, start/cycle_start/end dates), stock, doses_per_intake
- `med_log` — per-slot dose status (taken/skipped/missed) + `med_log_stock_sync` trigger updates `medications.stock` (restore-before-consume)
- `purchases` — refills, optionally adding to stock
- `reminder_log` — dedupe/claim rows for sent reminders (`type,ref_id,date` unique)

## Project structure

```
├── .github/workflows/    ci.yml, deploy.yml (Pages), keepalive.yml
├── index.html            Vite entry (VT323 font, retro title)
├── src/
│   ├── main.tsx, App.tsx           providers + HashRouter routes
│   ├── index.css                   theme: CSS vars, sticker cards, responsive layout
│   ├── auth/                       AuthProvider, LoginScreen (5-fail lockout)
│   ├── components/                 ui.tsx, Layout, Banners, MonthGrid, DaySheet,
│   │                               DayMedsSection, MedForm, DoseEditor, Loading, ServerError
│   ├── content/phases.ts           editable FR-5 phase self-care copy
│   ├── data/                       types, repo interface, supabaseRepo, DataProvider
│   ├── hooks/                      useToday, usePrediction
│   ├── lib/                        config, supabase client, calendarMarks (+test)
│   └── pages/                      Home, Calendar, Meds, MedDetail, Notes, Settings
├── supabase/
│   ├── config.toml                 verify_jwt = false (cron-secret auth), signup disabled
│   ├── migrations/                 init (schema/RLS/trigger), pg_cron schedule
│   └── functions/
│       ├── _shared/                dates, prediction, medSchedule, reminders
│       │                           (+ vitest tests, shared by app and function)
│       └── send-reminders/         Deno edge function (digest via Gmail SMTP/Resend)
├── shots/                  gitignored Playwright scripts + screenshots
└── .env.example            VITE_* template
```
