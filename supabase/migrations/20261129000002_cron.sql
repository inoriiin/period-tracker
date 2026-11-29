-- pg_cron job: call the send-reminders Edge Function every 15 minutes.
-- Requires Vault secrets 'project_url' and 'cron_secret' created manually
-- (see README) — never commit their values. The function verifies
-- x-cron-secret itself (verify_jwt = false), so new-style sb_secret_*
-- keys are not needed here.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'send-reminders-every-15-min') then
    perform cron.unschedule('send-reminders-every-15-min');
  end if;
end $$;

select cron.schedule(
  'send-reminders-every-15-min',
  '*/15 * * * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
             || '/functions/v1/send-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb
    );
  $$
);
