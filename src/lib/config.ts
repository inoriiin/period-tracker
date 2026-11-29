export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  loginEmail: import.meta.env.VITE_LOGIN_EMAIL ?? '',
};

/** True when the app can talk to Supabase. */
export const configured =
  config.supabaseUrl !== '' && config.anonKey !== '' && config.loginEmail !== '';
