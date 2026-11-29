import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createSupabaseRepo } from './supabaseRepo';
import type { Repo } from './repo';
import type { AppData } from './types';

interface DataState {
  data: AppData | null;
  loading: boolean;
  error: boolean;
  reload: () => Promise<void>;
  repo: Repo;
  /** Run a repo mutation then reload all data. */
  run: (fn: (repo: Repo) => Promise<unknown>) => Promise<void>;
}

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const repo = useMemo<Repo>(() => createSupabaseRepo(), []);
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setData(await repo.loadAll());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (fn: (repo: Repo) => Promise<unknown>) => {
      await fn(repo);
      await reload();
    },
    [repo, reload],
  );

  const value = useMemo(
    () => ({ data, loading, error, reload, repo, run }),
    [data, loading, error, reload, repo, run],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
