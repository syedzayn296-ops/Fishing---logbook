import React, { useRef, useState } from 'react';
import { CatchLogEntry } from '../types';
import { Download, Upload, ShieldCheck, FileSpreadsheet } from 'lucide-react';

const FORMAT = 'tidecast-catch-backup';
const VERSION = 1;
const MAX_FILE_BYTES = 100 * 1024 * 1024;

interface BackupFile {
  format: typeof FORMAT;
  version: number;
  app: string;
  exportedAt: string;
  recordCount: number;
  catches: CatchLogEntry[];
}

interface Props {
  entries: CatchLogEntry[];
  onRestore: (entries: CatchLogEntry[]) => void;
}

function isCatchEntry(value: unknown): value is CatchLogEntry {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.speciesName === 'string' &&
    typeof item.location === 'string' &&
    typeof item.baitOrLure === 'string' &&
    typeof item.tideState === 'string' &&
    typeof item.timestamp === 'string' && !Number.isNaN(Date.parse(item.timestamp)) &&
    (item.lengthCm === undefined || (typeof item.lengthCm === 'number' && Number.isFinite(item.lengthCm))) &&
    (item.measurementType === undefined || ['fork_length', 'total_length', 'disc_width', 'standard_length'].includes(String(item.measurementType))) &&
    (item.weightKg === undefined || (typeof item.weightKg === 'number' && Number.isFinite(item.weightKg))) &&
    (item.notes === undefined || typeof item.notes === 'string') &&
    (item.photoUrl === undefined || typeof item.photoUrl === 'string') &&
    (item.isLegal === undefined || typeof item.isLegal === 'boolean');
}

function downloadFile(contents: string, filename: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

export const CatchBackupRestore: React.FC<Props> = ({ entries, onRestore }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const exportJson = () => {
    try {
      const backup: BackupFile = {
        format: FORMAT,
        version: VERSION,
        app: 'TideCast South Africa',
        exportedAt: new Date().toISOString(),
        recordCount: entries.length,
        // Keep the complete record, including original photo data URLs.
        catches: entries,
      };
      downloadFile(JSON.stringify(backup, null, 2), `tidecast-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
      setMessage(`JSON backup prepared with ${entries.length} catch record(s), including attached photos.`);
    } catch {
      setMessage('Backup could not be created. Check available device memory and try again.');
    }
  };

  const exportCsv = () => {
    try {
      const columns = ['id', 'speciesName', 'lengthCm', 'measurementType', 'weightKg', 'location', 'baitOrLure', 'tideState', 'timestamp', 'notes', 'photoAttached', 'isLegal'];
      const rows = [columns, ...entries.map((entry) => columns.map((key) => key === 'photoAttached' ? Boolean(entry.photoUrl) : (entry as unknown as Record<string, unknown>)[key]))];
      const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
      downloadFile('\uFEFF' + csv, `tidecast-catches-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
      setMessage(`CSV export prepared with ${entries.length} row(s). Use JSON for full photo-preserving restoration.`);
    } catch {
      setMessage('CSV export could not be created. Check available device memory and try again.');
    }
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('This backup is larger than the 100 MB import limit.');
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object') throw new Error('The selected file is not a valid TideCast backup.');
      const backup = parsed as Partial<BackupFile>;
      if (backup.format !== FORMAT || backup.version !== VERSION || !Array.isArray(backup.catches)) {
        throw new Error('Unsupported backup format or version. No records were changed.');
      }
      if (backup.recordCount !== backup.catches.length || !backup.catches.every(isCatchEntry)) {
        throw new Error('Backup validation failed: record count or one or more catch records are invalid. No records were changed.');
      }
      const imported = backup.catches;
      const importedIds = new Set<string>();
      const deduplicatedImport = imported.filter((entry) => {
        if (importedIds.has(entry.id)) return false;
        importedIds.add(entry.id);
        return true;
      });
      const existingIds = new Set(entries.map((entry) => entry.id));
      const uniqueImported = deduplicatedImport.filter((entry) => !existingIds.has(entry.id));
      const duplicates = imported.length - uniqueImported.length;
      const mode = window.prompt(
        `Validated ${imported.length} records (including any photos).\n\nType MERGE to add records without duplicate IDs, or REPLACE to replace the current diary.\n\nREPLACE first downloads a safety backup of the current diary.`,
        'MERGE'
      );
      if (mode === null) return;
      if (mode.trim().toUpperCase() === 'MERGE') {
        onRestore([...uniqueImported, ...entries]);
        setMessage(`Restore complete: added ${uniqueImported.length} record(s); skipped ${duplicates} duplicate ID(s).`);
      } else if (mode.trim().toUpperCase() === 'REPLACE') {
        if (!window.confirm(`Replace all ${entries.length} current record(s) with ${imported.length} backup record(s)? A JSON safety backup of the current diary will be downloaded first.`)) return;
        const safetyBackup: BackupFile = {
          format: FORMAT, version: VERSION, app: 'TideCast South Africa',
          exportedAt: new Date().toISOString(), recordCount: entries.length, catches: entries,
        };
        downloadFile(JSON.stringify(safetyBackup, null, 2), `tidecast-pre-restore-safety-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, 'application/json');
        const backupSaved = window.confirm('TideCast has started the safety-backup download. Before replacing your diary, confirm that the backup file is visible in your browser downloads and has been saved. Choose Cancel if the download did not appear.');
        if (!backupSaved) {
          setMessage('Restore cancelled. Your existing diary has not been replaced.');
          return;
        }
        onRestore(deduplicatedImport);
        setMessage(`Diary replaced with ${deduplicatedImport.length} validated record(s). You confirmed the safety backup was saved.`);
      } else {
        setMessage('No changes made. Enter MERGE or REPLACE exactly to continue.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed. No records were changed.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <section className="rounded-xl border border-cyan-500/20 bg-slate-900/70 p-4 space-y-3" aria-label="Catch diary backup and restore">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-cyan-400" />
        <h3 className="text-sm font-bold text-white">Protect your catch diary</h3>
      </div>
      <p className="text-xs text-slate-400">Your catches are currently stored in this browser on this device. Create a JSON backup before changing devices or clearing browser data. JSON preserves catch photos; CSV is for spreadsheets.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={exportJson} className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400">
          <Download className="h-3.5 w-3.5" /> Backup diary (JSON)
        </button>
        <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500">
          <FileSpreadsheet className="h-3.5 w-3.5" /> Export CSV
        </button>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500 disabled:opacity-50">
          <Upload className="h-3.5 w-3.5" /> {busy ? 'Validating…' : 'Restore JSON backup'}
        </button>
        <input ref={inputRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void importBackup(event.target.files?.[0])} />
      </div>
      {message && <p role="status" className="text-xs text-cyan-200">{message}</p>}
    </section>
  );
};
