'use client';

import React, { useEffect, useState } from 'react';
import {
  saveTimetable,
  getAllCachedTimetables,
  clearCachedTimetables,
  OfflineTimetableEntry,
} from '@/lib/offline/db';

const MONTH_MAP: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

function to24Hour(raw: string, assumePM: boolean): string {
  const clean = raw.trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (!match) return clean;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === 'pm' && h < 12) h += 12;
  else if (meridiem === 'am' && h === 12) h = 0;
  else if (!meridiem && assumePM && h >= 1 && h <= 11) h += 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseCSVEntries(text: string): OfflineTimetableEntry[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV file is empty or missing data rows.');

  const entries: OfflineTimetableEntry[] = [];
  const currentYear = new Date().getFullYear();

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length >= 8 && MONTH_MAP[parts[0].toLowerCase()]) {
      // Mosque annual format: Month, Date_Range (e.g. "01 – 03"), Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
      const monthNum = MONTH_MAP[parts[0].toLowerCase()];
      const rangeNums = parts[1].match(/\d+/g);
      if (!rangeNums) continue;
      const startDay = parseInt(rangeNums[0], 10);
      const endDay = rangeNums.length > 1 ? parseInt(rangeNums[1], 10) : startDay;

      const fajr = to24Hour(parts[2], false);
      const sunrise = to24Hour(parts[3], false);
      const dhuhr = to24Hour(parts[4], parts[4].startsWith('12') ? false : true);
      const asr = to24Hour(parts[5], true);
      const maghrib = to24Hour(parts[6], true);
      const isha = to24Hour(parts[7], true);

      for (let day = startDay; day <= endDay; day++) {
        const dateKey = `${currentYear}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        entries.push({ date: dateKey, fajr, sunrise, dhuhr, asr, maghrib, isha });
      }
    } else if (parts.length >= 7) {
      // Standard format: YYYY-MM-DD (or MM-DD), Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
      const dateStr = parts[0];
      const dateKey = dateStr.length === 10 ? dateStr : `${currentYear}-${dateStr}`;
      entries.push({
        date: dateKey,
        fajr: to24Hour(parts[1], false),
        sunrise: to24Hour(parts[2], false),
        dhuhr: to24Hour(parts[3], false),
        asr: to24Hour(parts[4], true),
        maghrib: to24Hour(parts[5], true),
        isha: to24Hour(parts[6], true),
      });
    }
  }

  return entries;
}

export const TimetableUploader: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cachedCount, setCachedCount] = useState<number>(0);

  const refreshCount = async () => {
    try {
      const all = await getAllCachedTimetables();
      setCachedCount(all.length);
    } catch {
      setCachedCount(0);
    }
  };

  useEffect(() => {
    refreshCount();
  }, []);

  const handleUpload = async () => {
    if (!file) {
      setStatus({ type: 'err', text: 'Please select a CSV timetable file first.' });
      return;
    }

    setIsProcessing(true);
    setStatus({ type: 'info', text: 'Reading CSV and saving to offline storage…' });

    try {
      const text = await file.text();
      const entries = parseCSVEntries(text);
      if (entries.length === 0) {
        throw new Error('No valid prayer rows found in that CSV file.');
      }
      await saveTimetable(entries);
      await refreshCount();
      setStatus({
        type: 'ok',
        text: `Saved ${entries.length} daily prayer records! Your TV & phone now use this schedule offline.`,
      });
      setFile(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to parse CSV file.';
      setStatus({ type: 'err', text: msg });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClear = async () => {
    try {
      await clearCachedTimetables();
      await refreshCount();
      setStatus({ type: 'info', text: 'Cleared custom CSV cache. Reverted to built-in annual schedule.' });
    } catch {
      setStatus({ type: 'err', text: 'Could not clear offline cache.' });
    }
  };

  return (
    <div className="bg-slate-950 p-5 sm:p-6 rounded-2xl border border-slate-800 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white">📁 Upload Custom Annual CSV Timetable</h3>
          <p className="text-xs text-slate-400">
            Supports both <code className="text-sky-300">YYYY-MM-DD</code> and the mosque sample <code className="text-sky-300">Month,Date_Range</code> format.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-sky-300">
            {cachedCount} days cached
          </span>
          <a
            href="/sample-annual-timetable.csv"
            download
            className="px-3 py-1 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
          >
            📥 Sample CSV
          </a>
        </div>
      </div>

      <label
        htmlFor="timetable-file-input"
        className="block border-2 border-dashed border-sky-500/30 hover:border-sky-400 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-900/50"
      >
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="hidden"
          id="timetable-file-input"
        />
        <div className="text-3xl mb-1.5">📄</div>
        <div className="text-sm font-bold text-sky-300">
          {file ? `Selected: ${file.name}` : 'Click to choose a CSV timetable file'}
        </div>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleUpload}
          disabled={isProcessing || !file}
          className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-sm transition-all"
        >
          {isProcessing ? 'Importing…' : 'Import & Save Offline'}
        </button>
        {cachedCount > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-red-950 text-slate-300 hover:text-red-300 border border-slate-700 font-bold text-xs transition-all"
          >
            Reset to Built-in Schedule
          </button>
        )}
      </div>

      {status && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold border ${
            status.type === 'ok'
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
              : status.type === 'err'
                ? 'bg-red-950/80 border-red-500/40 text-red-200'
                : 'bg-blue-950/80 border-blue-500/40 text-sky-200'
          }`}
        >
          {status.text}
        </div>
      )}
    </div>
  );
};
