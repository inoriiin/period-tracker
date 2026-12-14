import { cycleHistory } from '@shared/prediction.ts';
import { useData } from '../data/DataProvider';
import { usePrediction } from '../hooks/usePrediction';
import {
  cycleHistoryCsv,
  medListCsv,
  medRecordsCsv,
  noteRecordsCsv,
  weightCsv,
} from '../lib/export';
import { Button, Modal } from './ui';

interface Report {
  id: string;
  title: string;
  icon: string;
  filename: string;
  count: number;
  build: () => string;
}

export default function ExportSheet({ onClose }: { onClose: () => void }) {
  const { data } = useData();
  const { today, periodDates } = usePrediction();
  const meds = data?.meds ?? [];
  const reports: Report[] = [
    {
      id: 'meds',
      title: 'Medication list',
      icon: '💊',
      filename: 'medications.csv',
      count: meds.length,
      build: () => medListCsv(meds),
    },
    {
      id: 'records',
      title: 'Medication records',
      icon: '📋',
      filename: 'medication-records.csv',
      count: (data?.medLogs ?? []).length,
      build: () => medRecordsCsv(meds, data?.medLogs ?? []),
    },
    {
      id: 'notes',
      title: 'Note records',
      icon: '✎',
      filename: 'notes.csv',
      count: (data?.notes ?? []).filter((n) => n.note).length,
      build: () => noteRecordsCsv(data?.notes ?? []),
    },
    {
      id: 'cycles',
      title: 'Cycle history',
      icon: '🩸',
      filename: 'cycle-history.csv',
      count: cycleHistory(periodDates, today).length,
      build: () => cycleHistoryCsv(cycleHistory(periodDates, today)),
    },
    {
      id: 'weight',
      title: 'Weight',
      icon: '⚖',
      filename: 'weight.csv',
      count: (data?.dayLogs ?? []).filter((l) => l.weight_kg !== null).length,
      build: () => weightCsv(data?.dayLogs ?? []),
    },
  ];

  const download = (r: Report) => {
    const blob = new Blob([r.build()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = r.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copy = async (r: Report) => {
    await navigator.clipboard.writeText(r.build());
  };

  const share = async (r: Report) => {
    const file = new File([r.build()], r.filename, { type: 'text/csv' });
    try {
      await navigator.share({ files: [file], title: r.title });
    } catch {
      /* user cancelled */
    }
  };

  const canShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (typeof navigator.canShare !== 'function' ||
      navigator.canShare({ files: [new File([''], 'x.csv')] }));

  return (
    <Modal title="Choose report to share" onClose={onClose}>
      <div className="export-grid">
        {reports.map((r) => (
          <div key={r.id} className="export-tile">
            <span className="export-icon" aria-hidden>
              {r.icon}
            </span>
            <b>{r.title}</b>
            <small className="hint">
              {r.count} row{r.count === 1 ? '' : 's'}
            </small>
            <div className="export-actions">
              <Button variant="ghost" onClick={() => download(r)}>
                Download CSV
              </Button>
              <Button variant="ghost" onClick={() => void copy(r)}>
                Copy
              </Button>
              {canShare && (
                <Button variant="ghost" onClick={() => void share(r)}>
                  Share
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="hint">Cycle dates use ISO format inside the CSV for easy sorting.</p>
    </Modal>
  );
}
