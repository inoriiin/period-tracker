import { eachDay } from '@shared/dates.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Repo } from './repo';
import type {
  ActivityLog,
  AppData,
  DayNote,
  MedLog,
  MedPurchase,
  Medication,
  PeriodDay,
  Settings,
} from './types';

/** Postgres time 'HH:MM:SS' -> 'HH:MM'; passes through everything else. */
const normTime = (t: string | null | undefined): string | null =>
  t == null ? null : t.slice(0, 5);

const num = (v: unknown): number => (v == null ? 0 : Number(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

function normalizeMed(row: Record<string, unknown>): Medication {
  return {
    ...(row as unknown as Medication),
    times_of_day: ((row.times_of_day as string[]) ?? []).map((t) => t.slice(0, 5)),
    stock_qty: num(row.stock_qty),
    doses_per_intake: num(row.doses_per_intake),
  };
}

function normalizeActivity(row: Record<string, unknown>): ActivityLog {
  return { ...(row as unknown as ActivityLog), time: normTime(row.time as string | null) };
}

function normalizeMedLog(row: Record<string, unknown>): MedLog {
  return {
    ...(row as unknown as MedLog),
    scheduled_time: (row.scheduled_time as string).slice(0, 5),
  };
}

function normalizePurchase(row: Record<string, unknown>): MedPurchase {
  return {
    ...(row as unknown as MedPurchase),
    purchased_time: normTime(row.purchased_time as string | null),
    price: numOrNull(row.price),
    quantity: numOrNull(row.quantity),
  };
}

export function createSupabaseRepo(client: SupabaseClient = supabase()): Repo {
  const fail = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };

  return {
    async loadAll(): Promise<AppData> {
      const [settings, periodDays, activities, notes, meds, medLogs, purchases] =
        await Promise.all([
          client.from('settings').select('*').eq('id', 1).maybeSingle(),
          client.from('period_days').select('*').order('date'),
          client.from('activity_logs').select('*').order('date'),
          client.from('day_notes').select('*').order('date'),
          client.from('medications').select('*').order('created_at'),
          client.from('med_logs').select('*').order('date'),
          client.from('med_purchases').select('*').order('purchased_date'),
        ]);
      for (const r of [
        settings,
        periodDays,
        activities,
        notes,
        meds,
        medLogs,
        purchases,
      ]) {
        fail(r.error);
      }
      return {
        settings: (settings.data as Settings) ?? null,
        periodDays: (periodDays.data ?? []) as PeriodDay[],
        activities: (activities.data ?? []).map(normalizeActivity),
        notes: (notes.data ?? []) as DayNote[],
        meds: (meds.data ?? []).map(normalizeMed),
        medLogs: (medLogs.data ?? []).map(normalizeMedLog),
        purchases: (purchases.data ?? []).map(normalizePurchase),
      };
    },

    async upsertPeriodDay(row) {
      fail(await client.from('period_days').upsert(row).then((r) => r.error));
    },

    async deletePeriodDay(date) {
      fail(await client.from('period_days').delete().eq('date', date).then((r) => r.error));
    },

    async setPeriodRange(start, end) {
      const rows = eachDay(start, end).map((date) => ({ date }));
      fail(
        await client
          .from('period_days')
          .upsert(rows, { onConflict: 'date', ignoreDuplicates: true })
          .then((r) => r.error),
      );
    },

    async upsertDayNote(row) {
      const { error } = await client
        .from('day_notes')
        .upsert({ ...row, updated_at: new Date().toISOString() });
      fail(error);
    },

    async deleteDayNote(date) {
      fail(await client.from('day_notes').delete().eq('date', date).then((r) => r.error));
    },

    async saveActivity(row) {
      const { id, ...rest } = row;
      const payload = { ...rest, time: rest.time ? `${rest.time}:00` : null };
      const query = id
        ? client.from('activity_logs').update(payload).eq('id', id).select().single()
        : client.from('activity_logs').insert(payload).select().single();
      const { data, error } = await query;
      fail(error);
      return normalizeActivity(data);
    },

    async deleteActivity(id) {
      fail(await client.from('activity_logs').delete().eq('id', id).then((r) => r.error));
    },

    async saveMedication(med) {
      const { id, ...rest } = med;
      const payload: Record<string, unknown> = { ...rest };
      if (payload.times_of_day) {
        payload.times_of_day = (payload.times_of_day as string[]).map((t) =>
          t.length === 5 ? `${t}:00` : t,
        );
      }
      const query = id
        ? client.from('medications').update(payload).eq('id', id).select().single()
        : client.from('medications').insert(payload).select().single();
      const { data, error } = await query;
      fail(error);
      return normalizeMed(data);
    },

    async setMedArchived(id, archived) {
      fail(
        await client.from('medications').update({ archived }).eq('id', id).then((r) => r.error),
      );
    },

    async upsertMedLog(row) {
      const { error } = await client.from('med_logs').upsert(row, {
        onConflict: 'med_id,date,scheduled_time',
      });
      fail(error);
    },

    async deleteMedLog(id) {
      fail(await client.from('med_logs').delete().eq('id', id).then((r) => r.error));
    },

    async setStock(medId, qty) {
      fail(
        await client
          .from('medications')
          .update({ stock_qty: qty })
          .eq('id', medId)
          .then((r) => r.error),
      );
    },

    async addPurchase(row, addToStock) {
      const payload = {
        ...row,
        purchased_time: row.purchased_time ? `${row.purchased_time}:00` : null,
      };
      const { error } = await client.from('med_purchases').insert(payload);
      fail(error);
      if (addToStock && row.quantity) {
        const { data, error: readErr } = await client
          .from('medications')
          .select('stock_qty')
          .eq('id', row.med_id)
          .single();
        fail(readErr);
        const { error: updErr } = await client
          .from('medications')
          .update({ stock_qty: num(data?.stock_qty) + row.quantity })
          .eq('id', row.med_id);
        fail(updErr);
      }
    },

    async deletePurchase(id) {
      fail(await client.from('med_purchases').delete().eq('id', id).then((r) => r.error));
    },

    async updateSettings(partial) {
      const { error } = await client
        .from('settings')
        .update({ ...partial, updated_at: new Date().toISOString() })
        .eq('id', 1);
      fail(error);
    },
  };
}
