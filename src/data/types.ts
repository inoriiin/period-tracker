import type { Medication } from '@shared/medSchedule.ts';

export type { Medication };

export interface Settings {
  id: number;
  display_name: string;
  default_cycle_len: number;
  default_period_len: number;
  timezone: string;
  run_low_days: number;
  recipient_emails: string[];
  reminder_toggles: ReminderToggles;
  hide_activity_icons: boolean;
  updated_at: string | null;
}

export interface ReminderToggles {
  dose_due: boolean;
  missed_dose: boolean;
  missed_delay_min: number;
  period_soon: boolean;
  period_soon_days: number;
  period_today: boolean;
  fertile_start: boolean;
  low_stock: boolean;
}

export type FlowLevel = 'spotting' | 'light' | 'medium' | 'heavy';

export interface PeriodDay {
  date: string;
  flow_level: FlowLevel | null;
  symptoms: string[];
  mood: string[];
  note: string | null;
  created_at?: string | null;
}

export type ActivityType = 'vaginal' | 'oral' | 'masturbation' | 'other';

export interface ActivityLog {
  id: string;
  date: string;
  /** 'HH:MM' or null */
  time: string | null;
  type: ActivityType;
  protection: 'protected' | 'unprotected' | null;
  withdrawal: boolean;
  emergency_contraception: boolean;
  condom_failure: boolean;
  note: string | null;
  created_at?: string | null;
}

export interface DayNote {
  date: string;
  note: string;
  mood: string[];
  updated_at?: string | null;
}

export type DoseStatus = 'taken' | 'skipped' | 'missed';

export interface MedLog {
  id: string;
  med_id: string;
  date: string;
  /** 'HH:MM' */
  scheduled_time: string;
  status: DoseStatus;
  taken_at: string | null;
  note: string | null;
  created_at?: string | null;
}

export interface MedPurchase {
  id: string;
  med_id: string;
  purchased_date: string;
  /** 'HH:MM' or null */
  purchased_time: string | null;
  place: string | null;
  location: string | null;
  price: number | null;
  currency: string;
  quantity: number | null;
  note: string | null;
  created_at?: string | null;
}

export interface AppData {
  settings: Settings | null;
  periodDays: PeriodDay[];
  activities: ActivityLog[];
  notes: DayNote[];
  meds: Medication[];
  medLogs: MedLog[];
  purchases: MedPurchase[];
}
