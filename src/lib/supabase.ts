import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, configured } from './config';

let client: SupabaseClient | null = null;

/** Lazily created Supabase client (long-lived session, no sign-ups). */
export function supabase(): SupabaseClient {
  if (!configured) {
    throw new Error('Supabase is not configured');
  }
  client ??= createClient(config.supabaseUrl, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'ylya-auth',
    },
  });
  return client;
}
