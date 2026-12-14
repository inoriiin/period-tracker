import { useMemo } from 'react';
import { addDays } from '@shared/dates.ts';
import { futureCycles, predict, type FutureCycle, type Prediction } from '@shared/prediction.ts';
import { useData } from '../data/DataProvider';
import { useToday } from './useToday';

export interface PredictionState {
  today: string;
  prediction: Prediction;
  /** Predicted cycles from nextPeriodStart through ~6 months ahead. */
  cycles: FutureCycle[];
  periodDates: string[];
}

export function usePrediction(): PredictionState {
  const { data } = useData();
  const today = useToday();
  return useMemo(() => {
    const periodDates = (data?.periodDays ?? []).map((d) => d.date);
    const prediction = predict(
      periodDates,
      {
        defaultCycleLen: data?.settings?.default_cycle_len ?? 28,
        defaultPeriodLen: data?.settings?.default_period_len ?? 5,
        lutealLen: data?.settings?.luteal_len ?? 14,
      },
      today,
    );
    const cycles = futureCycles(prediction, addDays(today, 186), today);
    return { today, prediction, cycles, periodDates };
  }, [data, today]);
}
