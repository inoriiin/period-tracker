import { useEffect, useState } from 'react';
import { todayInTz } from '@shared/dates.ts';
import { useData } from '../data/DataProvider';

/** 'YYYY-MM-DD' in the configured timezone, refreshed on a timer and on
 * visibilitychange so an open app crosses midnight correctly. */
export function useToday(): string {
  const { data } = useData();
  const tz = data?.settings?.timezone ?? 'Asia/Manila';
  const [today, setToday] = useState(() => todayInTz(tz));

  useEffect(() => {
    setToday(todayInTz(tz));
    const check = () => setToday(todayInTz(tz));
    const t = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [tz]);

  return today;
}
