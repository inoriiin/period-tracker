// send-reminders — scheduled by pg_cron every ~15 min.
// Computes due reminders, dedupes via reminder_log, and sends one digest
// email via Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD) or Resend (fallback). Only runs in Deno (Supabase Edge Functions); the
// frontend tsconfig/eslint exclude this directory.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { localDateTime } from '../_shared/dates.ts';
import {
  buildDigestEmail,
  computeDueReminders,
  type DueReminder,
  type SettingsRow,
} from '../_shared/reminders.ts';

const DAILY_CAP = 90; // stay under Resend free tier (100/day)

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (!cronSecret) {
    console.error('send-reminders: CRON_SECRET not set');
    return json({ error: 'server misconfigured' }, 500);
  }
  if (req.headers.get('x-cron-secret') !== cronSecret) {
    return json({ error: 'unauthorized' }, 401);
  }
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    console.error('send-reminders: missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    return json({ error: 'server misconfigured' }, 500);
  }

  // Provider selection BEFORE any reminder_log work: claiming rows with no
  // way to send would silently drop the reminders.
  const gmailUser = Deno.env.get('GMAIL_USER')?.trim();
  const gmailPass = Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s/g, '');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  type Provider = 'gmail' | 'resend';
  const provider: Provider | null =
    gmailUser && gmailPass ? 'gmail' : resendKey ? 'resend' : null;
  if (!provider) {
    console.error(
      'send-reminders: no email provider configured (set GMAIL_USER + GMAIL_APP_PASSWORD, or RESEND_API_KEY)',
    );
    return json({ error: 'no email provider' }, 500);
  }
  const from =
    Deno.env.get('EMAIL_FROM') ??
    (provider === 'gmail'
      ? `Ylya's Tracker <${gmailUser}>`
      : (Deno.env.get('RESEND_FROM') ?? "Ylya's Tracker <onboarding@resend.dev>"));
  const sb = createClient(url, serviceKey);

  let testMode = false;
  try {
    const body = await req.json();
    testMode = body?.test === true;
  } catch {
    // empty body — normal scheduled run
  }

  // --- load data (never activity_logs) ---
  const [settingsRes, medsRes, logsRes, periodRes] = await Promise.all([
    sb.from('settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('medications').select('*').eq('archived', false),
    sb
      .from('med_logs')
      .select('med_id,date,scheduled_time,status')
      .gte('date', new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)),
    sb.from('period_days').select('date'),
  ]);
  for (const [name, res] of Object.entries({
    settings: settingsRes,
    medications: medsRes,
    med_logs: logsRes,
    period_days: periodRes,
  })) {
    if (res.error) {
      console.error(`send-reminders: failed to load ${name}`, res.error.message);
      return json({ error: `load ${name}` }, 500);
    }
  }

  const settings = settingsRes.data as SettingsRow | null;
  if (!settings) {
    console.error('send-reminders: no settings row');
    return json({ error: 'no settings' }, 500);
  }

  // --- recipients ---
  const recipients =
    settings.recipient_emails?.length
      ? settings.recipient_emails
      : (Deno.env.get('REMINDER_TO') ?? '')
          .split(',')
          .map((e: string) => e.trim())
          .filter(Boolean);
  if (recipients.length === 0) {
    console.log('send-reminders: no recipients configured');
    return json({ sent: 0 });
  }

  // --- test mode ---
  if (testMode) {
    const ok = await sendEmail(provider, gmailUser, gmailPass, resendKey, {
      from,
      to: recipients,
      subject: "Test reminder from Ylya's Tracker",
      text: "If you see this, reminder email is working. — Ylya's Tracker",
      html: '<p>If you see this, reminder email is working. — <b>Ylya\'s Tracker</b></p>',
    });
    return ok
      ? json({ sent: true, provider })
      : json({ error: 'send failed', provider }, 502);
  }

  // --- compute due reminders ---
  const meds = (medsRes.data ?? []).map((m: Record<string, unknown>) => ({
    ...m,
    times_of_day: ((m.times_of_day as string[]) ?? []).map((t) => t.slice(0, 5)),
    stock_qty: Number(m.stock_qty),
    doses_per_intake: Number(m.doses_per_intake),
  }));
  const medLogs = (logsRes.data ?? []).map((l: Record<string, unknown>) => ({
    ...l,
    scheduled_time: (l.scheduled_time as string).slice(0, 5),
  }));
  const periodDates = (periodRes.data ?? []).map((p: { date: string }) => p.date);

  const due = computeDueReminders({
    now: new Date(),
    settings,
    meds,
    medLogs,
    periodDates,
  });
  if (due.length === 0) return json({ sent: 0 });

  // --- daily digest cap ---
  const todayLocal = localDateTime(new Date(), settings.timezone).date;
  const { count, error: countErr } = await sb
    .from('reminder_log')
    .select('id', { count: 'exact', head: true })
    .eq('type', 'digest')
    .eq('date', todayLocal);
  if (countErr) {
    console.error('send-reminders: reminder_log count failed', countErr.message);
    return json({ error: 'count' }, 500);
  }
  if ((count ?? 0) >= DAILY_CAP) {
    console.log(`send-reminders: daily cap reached (${count}/${DAILY_CAP})`);
    return json({ sent: 0, capped: true });
  }

  // --- claim rows to dedupe ---
  const { data: claimed, error: claimErr } = await sb
    .from('reminder_log')
    .upsert(
      due.map((r: DueReminder) => ({ type: r.type, ref_id: r.ref_id, date: r.date })),
      { onConflict: 'type,ref_id,date', ignoreDuplicates: true },
    )
    .select();
  if (claimErr) {
    console.error('send-reminders: dedupe insert failed', claimErr.message);
    return json({ error: 'dedupe' }, 500);
  }
  const fresh = claimed ?? [];
  if (fresh.length === 0) return json({ sent: 0 }); // all already sent

  const refByKey = new Map(due.map((r) => [`${r.type}|${r.ref_id}|${r.date}`, r]));
  const toSend = fresh
    .map((row: { type: string; ref_id: string; date: string }) =>
      refByKey.get(`${row.type}|${row.ref_id}|${row.date}`),
    )
    .filter((r: DueReminder | undefined): r is DueReminder => r !== undefined);
  if (toSend.length === 0) return json({ sent: 0 });


  const email = buildDigestEmail(toSend, settings.display_name);
  const ok = await sendEmail(provider, gmailUser, gmailPass, resendKey, {
    from,
    to: recipients,
    ...email,
  });
  if (!ok) {
    // send failed — release the claimed rows so they retry next run
    await sb
      .from('reminder_log')
      .delete()
      .in(
        'id',
        fresh.map((r: { id: string }) => r.id),
      );
    return json({ error: 'send failed', provider }, 502);
  }

  await sb.from('reminder_log').insert({
    type: 'digest',
    ref_id: new Date().toISOString(),
    date: todayLocal,
  });
  return json({ sent: toSend.length, provider });
});

interface Email {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}

async function sendEmail(
  provider: 'gmail' | 'resend',
  gmailUser: string | undefined,
  gmailPass: string | undefined,
  resendKey: string | undefined,
  email: Email,
): Promise<boolean> {
  if (provider === 'gmail') {
    const smtp = new SMTPClient({
      connection: {
        hostname: 'smtp.gmail.com',
        port: 465,
        tls: true,
        auth: { username: gmailUser!, password: gmailPass! },
      },
    });
    try {
      await smtp.send({
        from: email.from,
        to: email.to,
        subject: email.subject,
        content: email.text,
        html: email.html,
      });
      return true;
    } catch (e) {
      console.error('send-reminders: gmail send failed', e);
      console.error(
        'send-reminders: Use a Gmail App Password (Google Account → Security → 2-Step Verification → App passwords), not the normal password.',
      );
      return false;
    } finally {
      try {
        await smtp.close();
      } catch {
        // already closed
      }
    }
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(email),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error('send-reminders: resend send failed', res.status, body);
      if (res.status === 403 || res.status === 422) {
        console.error(
          "send-reminders: On Resend's free tier without a verified domain, mail can only go to the Resend account's own email address.",
        );
      }
      return false;
    }
    return true;
  } catch (e) {
    console.error('send-reminders: resend send failed', e);
    return false;
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
