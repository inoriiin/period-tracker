-- Flo/Pillo-style features: cycle configuration, per-day category logging,
-- weight, medication pause + ordering, UI preferences.

-- ---------------------------------------------------------------- settings
alter table settings drop constraint if exists settings_default_cycle_len_check;
alter table settings drop constraint if exists settings_default_period_len_check;
alter table settings
  add constraint settings_default_cycle_len_check check (default_cycle_len between 21 and 100),
  add constraint settings_default_period_len_check check (default_period_len between 1 and 12);

alter table settings
  add column if not exists luteal_len int check (luteal_len between 8 and 17),
  add column if not exists hide_ovulation boolean not null default false,
  add column if not exists show_cycle_day boolean not null default true,
  add column if not exists ui_prefs jsonb not null default '{}';

-- ---------------------------------------------------------------- day_logs
-- One row per date. tags = { "<category id>": ["<tag id>", ...] }.
create table if not exists day_logs (
  date date primary key,
  tags jsonb not null default '{}',
  weight_kg numeric check (weight_kg is null or (weight_kg > 0 and weight_kg < 500)),
  updated_at timestamptz not null default now()
);

alter table day_logs enable row level security;
drop policy if exists "authenticated all" on day_logs;
create policy "authenticated all" on day_logs
  for all to authenticated using (true) with check (true);
revoke all on day_logs from anon;
grant select, insert, update, delete on day_logs to authenticated, service_role;

-- ------------------------------------------------------------- medications
alter table medications
  add column if not exists paused_from date,
  add column if not exists paused_until date,
  add column if not exists sort_order int;

alter table medications drop constraint if exists medications_pause_range_check;
alter table medications
  add constraint medications_pause_range_check
  check (paused_until is null or (paused_from is not null and paused_until >= paused_from));
