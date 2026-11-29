import { useCallback, useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const KEY = 'ylya-theme';
const BG: Record<ResolvedTheme, string> = { light: '#fbf6ec', dark: '#1e1916' };

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function systemDark(): boolean {
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

function apply(resolved: ResolvedTheme) {
  document.documentElement.dataset.theme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', BG[resolved]);
}

export function useTheme() {
  const [theme, setThemePref] = useState<ThemePref>(readPref);
  const [systemIsDark, setSystemIsDark] = useState(systemDark);
  const resolved: ResolvedTheme =
    theme === 'system' ? (systemIsDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemIsDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => apply(resolved), [resolved]);

  const setTheme = useCallback((t: ThemePref) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* storage unavailable — keep the in-memory choice */
    }
    setThemePref(t);
  }, []);

  return { theme, setTheme, resolved };
}
