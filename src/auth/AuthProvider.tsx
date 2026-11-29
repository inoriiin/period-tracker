import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { config } from '../lib/config';
import { supabase } from '../lib/supabase';

export interface Session {
  email: string;
}

interface AuthState {
  session: Session | null;
  loading: boolean;
  signIn: (passphrase: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const client = supabase();
    client.auth.getSession().then(({ data }) => {
      setSession(data.session ? { email: data.session.user.email ?? '' } : null);
      setLoading(false);
    });
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => {
      setSession(s ? { email: s.user.email ?? '' } : null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (passphrase: string) => {
    try {
      const { error } = await supabase().auth.signInWithPassword({
        email: config.loginEmail,
        password: passphrase,
      });
      if (!error) return { error: null };
      const status = (error as { status?: number }).status;
      if (status === 429) {
        return { error: 'Too many attempts, try again in a bit' };
      }
      return { error: 'Wrong passphrase' };
    } catch {
      return { error: "Can't reach server, retry" };
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider value={{ session, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
