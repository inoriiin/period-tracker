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

export interface Repo {
  loadAll(): Promise<AppData>;

  upsertPeriodDay(row: PeriodDay): Promise<void>;
  deletePeriodDay(date: string): Promise<void>;
  /** Mark every day in [start, end] as a period day, keeping existing details. */
  setPeriodRange(start: string, end: string): Promise<void>;

  upsertDayNote(row: DayNote): Promise<void>;
  deleteDayNote(date: string): Promise<void>;

  saveActivity(row: Omit<ActivityLog, 'id'> & { id?: string }): Promise<ActivityLog>;
  deleteActivity(id: string): Promise<void>;

  saveMedication(med: Partial<Medication> & { id?: string; name: string }): Promise<Medication>;
  setMedArchived(id: string, archived: boolean): Promise<void>;

  upsertMedLog(row: {
    med_id: string;
    date: string;
    scheduled_time: string;
    status: MedLog['status'];
    taken_at?: string | null;
    note?: string | null;
  }): Promise<void>;
  deleteMedLog(id: string): Promise<void>;

  setStock(medId: string, qty: number): Promise<void>;

  addPurchase(
    row: Omit<MedPurchase, 'id' | 'created_at'>,
    addToStock: boolean,
  ): Promise<void>;
  deletePurchase(id: string): Promise<void>;

  updateSettings(partial: Partial<Settings>): Promise<void>;
}
