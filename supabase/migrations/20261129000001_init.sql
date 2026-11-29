-- Initial schema for Ylya's Tracker.
-- Every table: RLS enabled, authenticated-only policy, anon revoked.

-- ---------------------------------------------------------------- settings
create table settings (
  id smallint primary key default 1 check (id = 1),
  display_name text not null default 'Ylya',
  default_cycle_len int not null default 28 check (default_cycle_len between 15 and 60),
  default_period_len int not null default 5 check (default_period_len between 1 and 15),
  timezone text not null default 'Asia/Manila',
  run_low_days int not null default 7,
  recipient_emails text[] not null default '{}',
  reminder_toggles jsonb not null default '{"dose_due":true,"missed_dose":false,"missed_delay_min":60,"period_soon":true,"period_soon_days":2,"period_today":true,"fertile_start":true,"low_stock":true}',
  hide_activity_icons boolean not null default false,
  updated_at timestamptz default now()
);

insert into settings default values on conflict do nothing;

alter table settings enable row level security;
create policy "authenticated all" on settings
  for all to authenticated using (true) with check (true);
revoke all on settings from anon;

-- ------------------------------------------------------------- period_days
create table period_days (
  date date primary key,
  flow_level text check (flow_level in ('spotting', 'light', 'medium', 'heavy')),
  symptoms text[] not null default '{}',
  mood text[] not null default '{}',
  note text,
  created_at timestamptz default now()
);

alter table period_days enable row level security;
create policy "authenticated all" on period_days
  for all to authenticated using (true) with check (true);
revoke all on period_days from anon;

-- ----------------------------------------------------------- activity_logs
create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time time,
  type text not null check (type in ('vaginal', 'oral', 'masturbation', 'other')),
  protection text check (protection in ('protected', 'unprotected')),
  withdrawal boolean not null default false,
  emergency_contraception boolean not null default false,
  condom_failure boolean not null default false,
  note text,
  created_at timestamptz default now()
);

create index activity_logs_date_idx on activity_logs (date);

alter table activity_logs enable row level security;
create policy "authenticated all" on activity_logs
  for all to authenticated using (true) with check (true);
revoke all on activity_logs from anon;

-- --------------------------------------------------------------- day_notes
create table day_notes (
  date date primary key,
  note text not null default '',
  mood text[] not null default '{}',
  updated_at timestamptz default now()
);

alter table day_notes enable row level security;
create policy "authenticated all" on day_notes
  for all to authenticated using (true) with check (true);
revoke all on day_notes from anon;

-- -------------------------------------------------------------- medications
create table medications (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  dose text not null default '',
  form text,
  color text,
  instructions text,
  notes text,
  start_date date not null default current_date,
  times_of_day time[] not null default '{08:00}',
  days_on int not null default 1 check (days_on >= 1),
  days_off int not null default 0 check (days_off >= 0),
  cycle_start date not null default current_date,
  end_date date,
  stock_qty numeric not null default 0,
  doses_per_intake numeric not null default 1 check (doses_per_intake > 0),
  archived boolean not null default false,
  created_at timestamptz default now()
);

alter table medications enable row level security;
create policy "authenticated all" on medications
  for all to authenticated using (true) with check (true);
revoke all on medications from anon;

-- ----------------------------------------------------------------- med_logs
create table med_logs (
  id uuid primary key default gen_random_uuid(),
  med_id uuid not null references medications on delete cascade,
  date date not null,
  scheduled_time time not null,
  status text not null check (status in ('taken', 'skipped', 'missed')),
  taken_at timestamptz,
  note text,
  unique (med_id, date, scheduled_time)
);

create index med_logs_date_idx on med_logs (date);

alter table med_logs enable row level security;
create policy "authenticated all" on med_logs
  for all to authenticated using (true) with check (true);
revoke all on med_logs from anon;

-- Stock accounting: restore the old row's consumption first, then apply the
-- new one, so a taken -> taken update is a no-op even at stock 0, and a
-- med_id change is handled as remove + add.
create or replace function med_log_stock_sync() returns trigger
language plpgsql security invoker as $$
begin
  if (tg_op = 'DELETE' or tg_op = 'UPDATE') and old.status = 'taken' then
    update medications
      set stock_qty = stock_qty + doses_per_intake
      where id = old.med_id;
  end if;
  if (tg_op = 'INSERT' or tg_op = 'UPDATE') and new.status = 'taken' then
    update medications
      set stock_qty = greatest(0, stock_qty - doses_per_intake)
      where id = new.med_id;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger med_logs_stock_sync
  after insert or update or delete on med_logs
  for each row execute function med_log_stock_sync();

-- ------------------------------------------------------------- med_purchases
create table med_purchases (
  id uuid primary key default gen_random_uuid(),
  med_id uuid not null references medications on delete cascade,
  purchased_date date not null,
  purchased_time time,
  place text,
  location text,
  price numeric,
  currency text not null default 'PHP',
  quantity numeric,
  note text,
  created_at timestamptz default now()
);

alter table med_purchases enable row level security;
create policy "authenticated all" on med_purchases
  for all to authenticated using (true) with check (true);
revoke all on med_purchases from anon;

-- -------------------------------------------------------------- reminder_log
create table reminder_log (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  ref_id text not null default '',
  date date not null,
  sent_at timestamptz not null default now(),
  unique (type, ref_id, date)
);

alter table reminder_log enable row level security;
create policy "authenticated all" on reminder_log
  for all to authenticated using (true) with check (true);
revoke all on reminder_log from anon;

-- ------------------------------------------------------------------- cycles
-- Derived view: logged days merge into one period when the gap between
-- consecutive logged days is <= 2 (same rule as groupPeriods in _shared).
create view cycles with (security_invoker = true) as
with days as (
  select
    date,
    case
      when lag(date) over (order by date) is null
        or date - lag(date) over (order by date) > 2
      then 1
      else 0
    end as new_period
  from period_days
),
grouped as (
  select date, sum(new_period) over (order by date) as grp
  from days
),
periods as (
  select
    min(date) as start_date,
    max(date) as end_date,
    max(date) - min(date) + 1 as period_length
  from grouped
  group by grp
)
select
  start_date,
  end_date,
  period_length,
  lead(start_date) over (order by start_date) - start_date as cycle_length
from periods
order by start_date;

revoke all on cycles from anon;
grant select on cycles to authenticated;
