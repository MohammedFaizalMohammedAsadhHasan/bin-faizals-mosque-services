'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  getTVSettings,
  saveTVSettings,
  resetTVSettings,
  exportTVSettingsJSON,
  importTVSettingsJSON,
  TVSettings,
  DEFAULT_SETTINGS,
  SRI_LANKA_ZONES,
  NumeralSystem,
} from '@/lib/settings/settingsManager';
import {
  getTodayPrayerTimes,
  getIqamahInfo,
  formatTo12Hour,
  IqamahPrayerKey,
} from '@/lib/prayer/prayerEngine';
import { getFormattedHijriDate } from '@/lib/prayer/hijriEngine';
import { playAzanAudio, playIqamahAudio, stopAzanAudio } from '@/lib/audio/azanAudioEngine';
import { fetchLiveWeather, WeatherData } from '@/lib/weather/weatherEngine';
import { TimetableUploader } from '@/components/admin/TimetableUploader';
import { LanguageCode } from '@/lib/i18n/i18n';

type TabId = 'general' | 'prayer' | 'audio' | 'display' | 'special';

const PRESET_AUDIO = [
  { label: 'Madinah Azan', path: '/audio/azan-madina.mp3' },
  { label: 'Makkah Azan', path: '/audio/azan-makkah.mp3' },
  { label: 'Short Azan', path: '/audio/azan-shorts.mp3' },
];

const PRESET_BACKGROUNDS = [
  { label: 'Royal Mosque 1', path: '/images/royal-mosque-1.jpg' },
  { label: 'Royal Mosque 2', path: '/images/royal-mosque-2.jpg' },
  { label: 'Royal Mosque 3', path: '/images/royal-mosque-3.jpg' },
];

function AdminConsoleInner() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as TabId | null) || 'general';
  const validTabs: TabId[] = ['general', 'prayer', 'audio', 'display', 'special'];

  const [settings, setSettings] = useState<TVSettings>(DEFAULT_SETTINGS);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabId>(validTabs.includes(initialTab) ? initialTab : 'general');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [testWeather, setTestWeather] = useState<WeatherData | null>(null);
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [newSlideUrl, setNewSlideUrl] = useState('');
  const [mounted, setMounted] = useState(false);
  const fileImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loaded = getTVSettings();
    setSettings(loaded);
    setSavedSnapshot(JSON.stringify(loaded));
    setMounted(true);
  }, []);

  const hasUnsavedChanges = useMemo(
    () => mounted && savedSnapshot !== '' && JSON.stringify(settings) !== savedSnapshot,
    [mounted, settings, savedSnapshot]
  );

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3200);
  };

  const handleSave = () => {
    saveTVSettings(settings);
    setSavedSnapshot(JSON.stringify(getTVSettings()));
    showToast('ok', 'Saved & synced live to Smart TV and Home!');
  };

  const handleReset = () => {
    if (!window.confirm('Reset all mosque settings back to defaults?')) return;
    const defaults = resetTVSettings();
    setSettings(defaults);
    setSavedSnapshot(JSON.stringify(defaults));
    showToast('ok', 'Restored default settings.');
  };

  const handleExport = () => {
    const blob = new Blob([exportTVSettingsJSON(settings)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mosque-settings-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ok', 'Downloaded settings backup file.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const merged = importTVSettingsJSON(text);
      setSettings(merged);
      setSavedSnapshot(JSON.stringify(merged));
      showToast('ok', 'Backup restored & saved live!');
    } catch {
      showToast('err', 'Invalid backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const previewTimes = useMemo(() => getTodayPrayerTimes(new Date(), settings), [settings]);
  const previewHijri = useMemo(
    () =>
      mounted
        ? getFormattedHijriDate(
            new Date(),
            settings.hijriDayOffset ?? 0,
            settings.language,
            settings.numeralSystem === 'eastern_arabic'
          )
        : '---',
    [mounted, settings.hijriDayOffset, settings.language, settings.numeralSystem]
  );

  const activeZone = SRI_LANKA_ZONES.find((z) => z.id === settings.selectedZoneId) || SRI_LANKA_ZONES[0];

  const formatPreviewTime = (time24: string) =>
    settings.time24Format ? time24 : formatTo12Hour(time24);

  const addAnnouncement = () => {
    if (!newAnnouncement.trim()) return;
    setSettings((prev) => ({
      ...prev,
      announcements: [...prev.announcements, newAnnouncement.trim()],
    }));
    setNewAnnouncement('');
  };

  const addSlideUrl = () => {
    if (!newSlideUrl.trim()) return;
    setSettings((prev) => ({
      ...prev,
      background: {
        ...prev.background,
        slides: [...prev.background.slides, newSlideUrl.trim()],
      },
    }));
    setNewSlideUrl('');
  };

  return (
    <main className="min-h-screen bg-[#020617] text-slate-100 p-3 sm:p-6 lg:p-8 max-w-6xl mx-auto font-sans pb-28">
      {/* Sticky Top Header */}
      <header className="glass-panel p-4 sm:p-5 rounded-3xl border border-blue-500/30 shadow-2xl mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-sky-500 flex items-center justify-center text-2xl shrink-0">
            🛠️
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-wide">
              Mosque Admin Setup
            </h1>
            <p className="text-xs text-sky-400 font-semibold">
              Easy setup for {settings.mosqueName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Link
            href="/"
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 min-h-[42px] flex items-center gap-1.5"
          >
            ← Home
          </Link>
          <Link
            href="/tv"
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold border border-sky-500/30 min-h-[42px] flex items-center gap-1.5"
          >
            📺 Open TV
          </Link>
          <button
            type="button"
            onClick={handleSave}
            className={`px-5 py-2.5 rounded-xl text-white font-black text-xs uppercase tracking-wider min-h-[42px] shadow-lg transition-all ${
              hasUnsavedChanges
                ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 animate-pulse'
                : 'bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400'
            }`}
          >
            {hasUnsavedChanges ? '💾 Save Changes*' : '💾 Saved'}
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`mb-4 px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold border shadow-lg ${
            toast.type === 'ok'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : 'bg-red-950/90 border-red-500/50 text-red-200'
          }`}
        >
          {toast.type === 'ok' ? '✓ ' : '⚠️ '}
          {toast.text}
        </div>
      )}

      {/* Simple 5-Tab Navigation */}
      <nav className="flex items-center gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'general', label: 'Mosque Setup', icon: '🕌' },
            { id: 'prayer', label: 'Prayer Times', icon: '🕒' },
            { id: 'audio', label: 'Sound Alerts', icon: '🔊' },
            { id: 'display', label: 'Display & Ticker', icon: '🖼️' },
            { id: 'special', label: 'Special Prayers', icon: '🌙' },
          ] as { id: TabId; label: string; icon: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wide whitespace-nowrap shrink-0 flex items-center gap-2 min-h-[42px] transition-all ${
              activeTab === tab.id
                ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Main Content Card */}
      <section className="bg-slate-900/70 backdrop-blur-xl border border-slate-800 rounded-3xl p-4 sm:p-6 lg:p-8 shadow-2xl space-y-6">
        {/* TAB 1: MOSQUE SETUP */}
        {activeTab === 'general' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-black text-sky-300">🕌 Mosque Identity &amp; Language</h2>
              <p className="text-xs text-slate-400">Set your mosque name, display language, and backup preferences.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Mosque Name</label>
                <input
                  type="text"
                  value={settings.mosqueName}
                  onChange={(e) => setSettings({ ...settings, mosqueName: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">TV Subtitle / Tagline</label>
                <input
                  type="text"
                  value={settings.displayName}
                  onChange={(e) => setSettings({ ...settings, displayName: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Default Language</label>
                <select
                  value={String(settings.language || 'en').toLowerCase()}
                  onChange={(e) => setSettings({ ...settings, language: e.target.value as LanguageCode })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sky-300 text-sm font-bold focus:border-sky-400 focus:outline-none"
                >
                  <option value="en">🇬🇧 English</option>
                  <option value="ar">🇸🇦 العربية (Arabic)</option>
                  <option value="ta">🇱🇰 தமிழ் (Tamil)</option>
                  <option value="si">🇱🇰 සිංහල (Sinhala)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">Number Style</label>
                <select
                  value={settings.numeralSystem || 'western'}
                  onChange={(e) => {
                    const val = e.target.value as NumeralSystem;
                    setSettings({
                      ...settings,
                      numeralSystem: val,
                      arabicNumerals: val === 'eastern_arabic',
                    });
                  }}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-bold focus:border-sky-400 focus:outline-none"
                >
                  <option value="western">Standard Numbers (0-9)</option>
                  <option value="eastern_arabic">Eastern Arabic Numbers (٠-٩)</option>
                  <option value="roman">Roman Numerals (I, II, III)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoCycleLanguages ?? false}
                  onChange={(e) => setSettings({ ...settings, autoCycleLanguages: e.target.checked })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span className="text-xs font-bold text-slate-200">🔄 Auto-rotate languages every 15s on TV</span>
              </label>

              <label className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.phoneSilentAlertEnabled ?? true}
                  onChange={(e) => setSettings({ ...settings, phoneSilentAlertEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span className="text-xs font-bold text-slate-200">📵 Show &ldquo;Silence Phones&rdquo; screen at Iqamah</span>
              </label>
            </div>

            {/* Contact Info */}
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <h3 className="text-sm font-black text-slate-200 uppercase">📞 Contact Details (Optional)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Phone number"
                  value={settings.contact.phone}
                  onChange={(e) => setSettings({ ...settings, contact: { ...settings.contact, phone: e.target.value } })}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="WhatsApp number"
                  value={settings.contact.whatsapp}
                  onChange={(e) => setSettings({ ...settings, contact: { ...settings.contact, whatsapp: e.target.value } })}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
                <input
                  type="email"
                  placeholder="Email address"
                  value={settings.contact.email}
                  onChange={(e) => setSettings({ ...settings, contact: { ...settings.contact, email: e.target.value } })}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Website URL"
                  value={settings.contact.website}
                  onChange={(e) => setSettings({ ...settings, contact: { ...settings.contact, website: e.target.value } })}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            {/* Backup & Reset */}
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-sky-300"
              >
                ⬇️ Export Backup JSON
              </button>
              <button
                type="button"
                onClick={() => fileImportRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-emerald-300"
              >
                ⬆️ Import Backup JSON
              </button>
              <input ref={fileImportRef} type="file" accept=".json,application/json" onChange={handleImport} className="hidden" />
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2.5 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-xs font-bold text-red-300 sm:ml-auto"
              >
                ↺ Reset All Defaults
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: PRAYER TIMES WITH LIVE PREVIEW */}
        {activeTab === 'prayer' && (
          <div className="space-y-6">
            {/* Instant Live Preview Card */}
            <div className="bg-gradient-to-br from-blue-950/70 to-slate-950 p-4 sm:p-5 rounded-2xl border border-sky-400/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-sky-300 uppercase">👁️ Live Preview — Today&apos;s TV Times</h2>
                  <p className="text-[11px] text-slate-300">
                    {activeZone.name} • Hijri: <span className="text-sky-300 font-bold">{previewHijri}</span>
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Updates live as you edit
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((k) => {
                  const iq = k !== 'sunrise' ? getIqamahInfo(k, previewTimes[k], settings) : null;
                  return (
                    <div key={k} className="bg-slate-950/85 p-2.5 rounded-xl border border-white/10 text-center">
                      <div className="text-[10px] font-black uppercase text-sky-400">{k}</div>
                      <div className="text-sm font-mono font-black text-white mt-0.5">{formatPreviewTime(previewTimes[k])}</div>
                      {iq ? (
                        <div className="text-[10px] font-mono text-emerald-300 mt-0.5">
                          Iq: {formatPreviewTime(iq.time24)}
                        </div>
                      ) : (
                        <div className="text-[10px] text-amber-300/80 mt-0.5">No Iqamah</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Zone, Clock Format, Hijri Moon Offset */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">🇱🇰 Sri Lanka Prayer Zone</label>
                <select
                  value={settings.selectedZoneId}
                  onChange={(e) => setSettings({ ...settings, selectedZoneId: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sky-300 font-bold text-sm"
                >
                  {SRI_LANKA_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>{z.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1.5">🌙 Hijri Moon Offset (Days)</label>
                <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, hijriDayOffset: Math.max(-3, (settings.hijriDayOffset ?? 0) - 1) })}
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 font-black"
                  >
                    −
                  </button>
                  <span className="flex-1 text-center font-mono font-bold text-sky-300">
                    {(settings.hijriDayOffset ?? 0) > 0 ? `+${settings.hijriDayOffset}` : settings.hijriDayOffset ?? 0} days
                  </span>
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, hijriDayOffset: Math.min(3, (settings.hijriDayOffset ?? 0) + 1) })}
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 font-black"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.time24Format}
                  onChange={(e) => setSettings({ ...settings, time24Format: e.target.checked })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>24-Hour Clock Format</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.showSunrise !== false}
                  onChange={(e) => setSettings({ ...settings, showSunrise: e.target.checked })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>Show Sunrise Card</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.tarawihEnabled ?? false}
                  onChange={(e) => setSettings({ ...settings, tarawihEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>Ramadan / Tarawih Mode</span>
              </label>
            </div>

            {/* Per-Prayer Adjustments + Iqamah Pickers */}
            <div className="space-y-3">
              <h3 className="text-sm font-black text-white uppercase">⏱️ Fine-Tune Azan &amp; Iqamah Times</h3>
              <p className="text-xs text-slate-400">
                Leave custom time boxes blank to calculate automatically from your zone &amp; delay minutes.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as IqamahPrayerKey[]).map((key) => (
                  <div key={key} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black uppercase text-sky-300">{key}</span>
                      <span className="text-xs font-mono text-slate-400">
                        Now: {formatPreviewTime(previewTimes[key])}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Azan ± Min</label>
                        <input
                          type="number"
                          value={settings.timeAdjustmentMinutes[key]}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              timeAdjustmentMinutes: {
                                ...settings.timeAdjustmentMinutes,
                                [key]: parseInt(e.target.value, 10) || 0,
                              },
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Iqamah Delay (m)</label>
                        <input
                          type="number"
                          min="0"
                          value={settings.iqamahOffsets[key]}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              iqamahOffsets: {
                                ...settings.iqamahOffsets,
                                [key]: Math.max(0, parseInt(e.target.value, 10) || 0),
                              },
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fixed Azan</label>
                        <input
                          type="time"
                          value={settings.customPrayerTimes?.[key] || ''}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              customPrayerTimes: { ...settings.customPrayerTimes, [key]: e.target.value },
                            })
                          }
                          className="w-full px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fixed Iqamah</label>
                        <input
                          type="time"
                          value={settings.customIqamahTimes?.[key] || ''}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              customIqamahTimes: { ...settings.customIqamahTimes, [key]: e.target.value },
                            })
                          }
                          className="w-full px-2 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CSV Importer */}
            <TimetableUploader />
          </div>
        )}

        {/* TAB 3: SOUND ALERTS */}
        {activeTab === 'audio' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-black text-sky-300">🔊 Azan &amp; Iqamah Sound Alerts</h2>
              <p className="text-xs text-slate-400">Choose built-in mosque audio or enter a custom MP3 link.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.azanAudio.enabled}
                  onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, enabled: e.target.checked } })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>Master Sound ON</span>
              </label>
              <label className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.azanAudio.azanAlertEnabled !== false}
                  onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, azanAlertEnabled: e.target.checked } })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>Play Azan Alert</span>
              </label>
              <label className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-bold">
                <input
                  type="checkbox"
                  checked={settings.azanAudio.iqamahAlertEnabled !== false}
                  onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, iqamahAlertEnabled: e.target.checked } })}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>Play Iqamah Alert</span>
              </label>
            </div>

            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
              <div className="flex justify-between text-xs font-bold">
                <span>Speaker Volume</span>
                <span className="font-mono text-sky-400">{Math.round((settings.azanAudio.volume ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.azanAudio.volume ?? 1}
                onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, volume: parseFloat(e.target.value) } })}
                className="w-full accent-sky-400"
              />
            </div>

            {/* Fajr Audio */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
              <label className="block text-xs font-bold uppercase text-sky-300">Subah / Fajr Azan Audio</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_AUDIO.map((p) => (
                  <button
                    key={p.path}
                    type="button"
                    onClick={() => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, fajrAudio: p.path } })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                      settings.azanAudio.fajrAudio === p.path ? 'bg-blue-600 border-sky-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={settings.azanAudio.fajrAudio}
                  onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, fajrAudio: e.target.value } })}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => playAzanAudio(settings.azanAudio.fajrAudio, settings.azanAudio.volume)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
                >
                  ▶ Test
                </button>
                <button
                  type="button"
                  onClick={stopAzanAudio}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                >
                  ⏹ Stop
                </button>
              </div>
            </div>

            {/* Other Daily Azans */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
              <label className="block text-xs font-bold uppercase text-sky-300">Daily Azan (Luhar, Asr, Maghrib, Isha)</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_AUDIO.map((p) => (
                  <button
                    key={p.path}
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        azanAudio: {
                          ...settings.azanAudio,
                          dhuhrAudio: p.path,
                          asrAudio: p.path,
                          maghribAudio: p.path,
                          ishaAudio: p.path,
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                      settings.azanAudio.dhuhrAudio === p.path ? 'bg-blue-600 border-sky-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={settings.azanAudio.dhuhrAudio}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      azanAudio: {
                        ...settings.azanAudio,
                        dhuhrAudio: e.target.value,
                        asrAudio: e.target.value,
                        maghribAudio: e.target.value,
                        ishaAudio: e.target.value,
                      },
                    })
                  }
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => playAzanAudio(settings.azanAudio.dhuhrAudio, settings.azanAudio.volume)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
                >
                  ▶ Test
                </button>
                <button
                  type="button"
                  onClick={stopAzanAudio}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                >
                  ⏹ Stop
                </button>
              </div>
            </div>

            {/* Iqamah Audio */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
              <label className="block text-xs font-bold uppercase text-emerald-300">Iqamah Alert Sound</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={settings.azanAudio.iqamahAudio || '/audio/iqamah-alert.mp3'}
                  onChange={(e) => setSettings({ ...settings, azanAudio: { ...settings.azanAudio, iqamahAudio: e.target.value } })}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => playIqamahAudio(settings.azanAudio.iqamahAudio || '/audio/iqamah-alert.mp3', settings.azanAudio.volume)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                >
                  ▶ Test
                </button>
                <button
                  type="button"
                  onClick={stopAzanAudio}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                >
                  ⏹ Stop
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DISPLAY, WEATHER & TICKER */}
        {activeTab === 'display' && (
          <div className="space-y-6">
            {/* Announcements Ticker */}
            <div className="space-y-3">
              <h2 className="text-lg font-black text-sky-300">📢 Scrolling Announcements</h2>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Type a message and press Enter…"
                  value={newAnnouncement}
                  onChange={(e) => setNewAnnouncement(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addAnnouncement()}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={addAnnouncement}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase"
                >
                  + Add Message
                </button>
              </div>
              <div className="space-y-2">
                {settings.announcements.map((msg, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-xs sm:text-sm text-slate-200">{msg}</span>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, announcements: settings.announcements.filter((_, i) => i !== idx) })}
                      className="px-2.5 py-1 rounded-lg bg-red-950/70 text-red-300 text-xs font-bold hover:bg-red-900 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Background Slideshow */}
            <div className="pt-5 border-t border-slate-800 space-y-4">
              <h2 className="text-lg font-black text-sky-300">🖼️ TV Background</h2>
              <div className="flex flex-wrap gap-2">
                {PRESET_BACKGROUNDS.map((bg) => {
                  const included = settings.background.slides.includes(bg.path);
                  return (
                    <button
                      key={bg.path}
                      type="button"
                      onClick={() => {
                        setSettings({
                          ...settings,
                          background: {
                            ...settings.background,
                            type: 'slideshow',
                            slides: included
                              ? settings.background.slides.filter((s) => s !== bg.path)
                              : [...settings.background.slides, bg.path],
                          },
                        });
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                        included ? 'bg-blue-600/30 border-sky-400 text-sky-200' : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {included ? '✓ ' : '+ '}
                      {bg.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="Paste custom image URL (https://...)"
                  value={newSlideUrl}
                  onChange={(e) => setNewSlideUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addSlideUrl()}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={addSlideUrl}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white"
                >
                  + Add Image URL
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Background Darkness ({settings.background.overlayOpacity}%)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    value={settings.background.overlayOpacity}
                    onChange={(e) => setSettings({ ...settings, background: { ...settings.background, overlayOpacity: parseInt(e.target.value, 10) } })}
                    className="w-full accent-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Slide Change Every ({settings.background.slideIntervalSeconds}s)
                  </label>
                  <input
                    type="number"
                    min="4"
                    max="120"
                    value={settings.background.slideIntervalSeconds}
                    onChange={(e) => setSettings({ ...settings, background: { ...settings.background, slideIntervalSeconds: parseInt(e.target.value, 10) || 12 } })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            {/* Weather Location */}
            <div className="pt-5 border-t border-slate-800 space-y-3">
              <h2 className="text-lg font-black text-sky-300">🌤️ Weather &amp; Qibla Default Location</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="City name"
                  value={settings.weather.city}
                  onChange={(e) => setSettings({ ...settings, weather: { ...settings.weather, city: e.target.value } })}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Latitude"
                  value={settings.weather.latitude}
                  onChange={(e) => setSettings({ ...settings, weather: { ...settings.weather, latitude: parseFloat(e.target.value) || 0 } })}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono text-white"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Longitude"
                  value={settings.weather.longitude}
                  onChange={(e) => setSettings({ ...settings, weather: { ...settings.weather, longitude: parseFloat(e.target.value) || 0 } })}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono text-white"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetchLiveWeather(settings.weather.latitude, settings.weather.longitude, settings.weather.city);
                  setTestWeather(res);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-sky-300"
              >
                🔄 Test Weather Now
              </button>
              {testWeather && (
                <div className="p-3 rounded-xl bg-slate-950 border border-sky-500/30 text-xs font-mono text-sky-200">
                  {testWeather.icon} {testWeather.city}: {testWeather.tempC}°C • {testWeather.condition} • Humidity {testWeather.humidity}%
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: SPECIAL PRAYERS */}
        {activeTab === 'special' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-black text-sky-300">🌙 Special Prayers</h2>
              <p className="text-xs text-slate-400">Turn on a banner whenever you want Jumu&apos;ah, Taraweeh, or Eid shown on TV &amp; Home.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.entries(settings.specialPrayers).map(([key, item]) => (
                <div key={key} className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-sky-300 uppercase">{item.title}</span>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <span className={item.enabled ? 'text-emerald-300' : 'text-slate-500'}>
                        {item.enabled ? 'Shown' : 'Hidden'}
                      </span>
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            specialPrayers: {
                              ...settings.specialPrayers,
                              [key]: { ...item, enabled: e.target.checked },
                            },
                          })
                        }
                        className="w-4 h-4 accent-emerald-400"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Khutbah / Start</label>
                      <input
                        type="text"
                        value={item.khutbahTime}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            specialPrayers: { ...settings.specialPrayers, [key]: { ...item, khutbahTime: e.target.value } },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Iqamah</label>
                      <input
                        type="text"
                        value={item.iqamahTime}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            specialPrayers: { ...settings.specialPrayers, [key]: { ...item, iqamahTime: e.target.value } },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-emerald-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Short Note</label>
                    <input
                      type="text"
                      value={item.notes}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          specialPrayers: { ...settings.specialPrayers, [key]: { ...item, notes: e.target.value } },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Sticky Bottom Save Bar when there are unsaved changes */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-lg bg-slate-950/95 border border-emerald-400/60 backdrop-blur-xl rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-emerald-200">You have unsaved changes</span>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 text-white text-xs font-black uppercase shadow"
          >
            Save &amp; Sync TV
          </button>
        </div>
      )}
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#020617] text-slate-300 flex items-center justify-center text-sm font-bold">Loading Admin Setup…</div>}>
      <AdminConsoleInner />
    </Suspense>
  );
}
