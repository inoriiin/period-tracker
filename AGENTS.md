# Ylya's Tracker — project notes

## Commands (Windows: use `npm.cmd` / `npx.cmd`; `npm.ps1` is blocked)
- Dev: `npm.cmd run dev` (needs `.env` with VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_LOGIN_EMAIL)
- Gate: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
- Supabase CLI v3 via `npx.cmd supabase@latest` — targets LOCAL by default, always pass `--remote`; hosted mutations need `--yes`
  - `db push --remote`, `db query --remote "<sql>"`, `functions deploy send-reminders --use-api --remote`, `logs --remote --service functions --output-format text`

## Live project
- Supabase project "Ylyza", ref `resncyospngtgaznhcau`; linked in this folder
- This project does NOT auto-grant table privileges — every new table needs explicit GRANTs to `authenticated` + `service_role` (see migration 0003). "permission denied for table" = missing GRANT, not RLS
- Email: Gmail SMTP (secrets GMAIL_USER, GMAIL_APP_PASSWORD, REMINDER_TO, CRON_SECRET); Resend only as fallback (no verified domain)
- Cron secret copy: `supabase/cron_secret.local.txt` (gitignored); Vault secrets `project_url`, `cron_secret`
- `SYSTEM_SPEC.md` holds private credentials — never commit (gitignored)

## Code layout
- Pure logic shared by app + Edge Function: `supabase/functions/_shared/*.ts` (explicit `.ts` imports, no deps), imported in the app via `@shared`
- Vite `base` is `/period-tracker/` (must match GitHub repo name); HashRouter
