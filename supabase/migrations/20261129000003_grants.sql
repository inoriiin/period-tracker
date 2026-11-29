-- This project does not auto-grant table privileges to the API roles, so
-- grant them explicitly. RLS still limits `authenticated`; `anon` gets nothing.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  settings, period_days, activity_logs, day_notes,
  medications, med_logs, med_purchases, reminder_log
to authenticated, service_role;

grant select on cycles to authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
