'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Tv,
  Settings,
  Bell,
  BellOff,
  MapPin,
  Download,
  Pencil,
  BookOpen,
  Megaphone,
  Sunrise,
  Compass,
  Home,
} from 'lucide-react';
import { QiblaCompass } from '@/components/pwa/QiblaCompass';
import { AmbientBubbles } from '@/components/ui/AmbientBubbles';
import { SpecialPrayerBanner } from '@/components/tv/SpecialPrayerBanner';
import {
  resolvePrayerTimesAsync,
  resolvePrayerState,
  formatTo12Hour,
  getSafeClockParts,
  getIqamahInfo,
  PrayerTimes,
  PrayerState,
  IqamahPrayerKey,
} from '@/lib/prayer/prayerEngine';
import { getFormattedHijriDate } from '@/lib/prayer/hijriEngine';
import {
  getTVSettings,
  saveTVSettings,
  subscribeToSettingsChange,
  DEFAULT_SETTINGS,
  TVSettings,
  SRI_LANKA_ZONES,
} from '@/lib/settings/settingsManager';
import {
  LanguageCode,
  getTranslation,
  formatLocalizedDate,
  formatWithNumeralSystem,
  LANGUAGES,
} from '@/lib/i18n/i18n';
import { scheduleDailyPrayerNotifications, triggerLightHaptic } from '@/lib/mobile/nativeBridge';

export default function PublicHomePage() {
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<TVSettings>(DEFAULT_SETTINGS);
  const [now, setNow] = useState<Date | null>(null);
  const [times, setTimes] = useState<PrayerTimes | null>(null);
  const [prayerState, setPrayerState] = useState<PrayerState | null>(null);
  const [hijriDateStr, setHijriDateStr] = useState('');
  const [alertStatusMsg, setAlertStatusMsg] = useState('');

  // Initialize settings & live sync
  useEffect(() => {
    setMounted(true);
    setSettings(getTVSettings());
    setNow(new Date());

    const unsubscribe = subscribeToSettingsChange(() => {
      setSettings(getTVSettings());
    });
    return () => unsubscribe();
  }, []);

  const currentLang = (String(settings.language || 'en').toLowerCase() as LanguageCode);
  const numeralSystem = settings.numeralSystem || (settings.arabicNumerals ? 'eastern_arabic' : 'western');
  const isArabic = currentLang === 'ar';
  const useEasternDigits = numeralSystem === 'eastern_arabic';
  const activeZone = SRI_LANKA_ZONES.find((z) => z.id === settings.selectedZoneId) || SRI_LANKA_ZONES[0];

  // Smooth real-time clock + prayer state updater
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    let cachedTimes: PrayerTimes | null = null;
    let cachedDateKey = '';

    const tick = async () => {
      const current = new Date();
      const dateKey = `${current.getFullYear()}-${current.getMonth()}-${current.getDate()}`;
      if (!cachedTimes || cachedDateKey !== dateKey) {
        const resolved = await resolvePrayerTimesAsync(current, settings);
        if (cancelled) return;
        cachedTimes = resolved;
        cachedDateKey = dateKey;
      }

      setNow(current);
      setTimes(cachedTimes);
      setPrayerState(resolvePrayerState(cachedTimes, current, settings));
      setHijriDateStr(
        getFormattedHijriDate(current, settings.hijriDayOffset ?? 0, currentLang, useEasternDigits)
      );
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [mounted, settings, currentLang, useEasternDigits]);

  const updateSettings = (patch: Partial<TVSettings>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...patch };
      saveTVSettings(updated);
      return updated;
    });
  };

  const handleTogglePrayerAlerts = async () => {
    await triggerLightHaptic();
    const nextEnabled = !settings.mobileNotificationsEnabled;
    if (times) {
      const result = await scheduleDailyPrayerNotifications(times, settings.mosqueName, nextEnabled);
      setAlertStatusMsg(result.message);
      setTimeout(() => setAlertStatusMsg(''), 4000);
      if (result.granted || !nextEnabled) {
        updateSettings({ mobileNotificationsEnabled: nextEnabled });
      }
    } else {
      updateSettings({ mobileNotificationsEnabled: nextEnabled });
    }
  };

  const formatDigits = (val: string | number) =>
    formatWithNumeralSystem(val, numeralSystem, isArabic, useEasternDigits);

  const formatSeconds = (sec: number) => {
    const safeSec = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    const hrs = Math.floor(safeSec / 3600);
    const mins = Math.floor((safeSec % 3600) / 60);
    const secs = safeSec % 60;
    return formatDigits(
      `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    );
  };

  const formatPrayerTime = (timeStr?: string) => {
    if (!timeStr) return '--:--';
    const base = settings.time24Format ? timeStr : formatTo12Hour(timeStr);
    return formatDigits(base);
  };

  const clock = getSafeClockParts(mounted ? now : null, settings.time24Format);

  const prayerItems: { key: keyof PrayerTimes; name: string; azan24: string; iqamahKey?: IqamahPrayerKey }[] = times
    ? [
        { key: 'fajr', name: getTranslation(currentLang, 'fajr'), azan24: times.fajr, iqamahKey: 'fajr' },
        ...(settings.showSunrise !== false
          ? [{ key: 'sunrise' as const, name: getTranslation(currentLang, 'sunrise'), azan24: times.sunrise }]
          : []),
        { key: 'dhuhr', name: getTranslation(currentLang, 'dhuhr'), azan24: times.dhuhr, iqamahKey: 'dhuhr' },
        { key: 'asr', name: getTranslation(currentLang, 'asr'), azan24: times.asr, iqamahKey: 'asr' },
        { key: 'maghrib', name: getTranslation(currentLang, 'maghrib'), azan24: times.maghrib, iqamahKey: 'maghrib' },
        { key: 'isha', name: getTranslation(currentLang, 'isha'), azan24: times.isha, iqamahKey: 'isha' },
      ]
    : [];

  const slides = settings.islamicContent?.length ? settings.islamicContent : DEFAULT_SETTINGS.islamicContent;
  const featuredSlide = slides[0];

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#020617] text-slate-100 relative overflow-x-hidden pb-24 sm:pb-12 pt-[env(safe-area-inset-top,0px)]"
    >
      <AmbientBubbles disabled={settings.kioskPerformanceMode} />

      <main className="relative z-10 p-3 sm:p-5 lg:p-8 max-w-6xl xl:max-w-7xl mx-auto space-y-5 sm:space-y-6">
        {/* Clean, Easy Top Header */}
        <header className="glass-panel p-4 sm:p-5 rounded-3xl border border-blue-500/30 shadow-2xl flex flex-col gap-4 overflow-hidden">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 w-full min-w-0">
            {/* Brand */}
            <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-blue-500 via-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30 shrink-0">
                <Building2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-sky-100 via-sky-300 to-blue-200 tracking-wide uppercase truncate">
                  {settings.mosqueName}
                </h1>
                <p className="text-[11px] sm:text-xs text-sky-400 font-bold uppercase tracking-wider truncate">
                  {settings.brandTitle} • {getTranslation(currentLang, 'mosqueServices')}
                </p>
              </div>
            </div>

            {/* Primary Actions (Clear & Big) */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleTogglePrayerAlerts}
                className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center justify-center gap-1.5 min-h-[42px] transition-all ${
                  settings.mobileNotificationsEnabled
                    ? 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-400/50 text-emerald-200'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
                title="Enable or disable daily Azan prayer alerts"
              >
                {settings.mobileNotificationsEnabled ? (
                  <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <BellOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{settings.mobileNotificationsEnabled ? 'Alerts ON' : 'Alerts OFF'}</span>
              </button>
              <Link
                href="/tv"
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-xs sm:text-sm font-black shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 min-h-[42px] transition-all"
              >
                <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Smart TV</span>
              </Link>
              <Link
                href="/admin"
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-sky-200 text-xs sm:text-sm font-bold border border-blue-500/30 flex items-center justify-center gap-2 min-h-[42px] transition-all"
              >
                <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Admin</span>
              </Link>
            </div>
          </div>

          {alertStatusMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-sky-950/90 border border-sky-400/40 text-xs font-semibold text-sky-200">
              {alertStatusMsg}
            </div>
          )}

          {/* Easy Quick Controls Bar: Zone Picker + Language + 12h/24h */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 pt-3 border-t border-white/10 w-full min-w-0">
            <div className="flex items-center gap-2 min-w-0 w-full flex-1 overflow-hidden">
              <label htmlFor="home-zone-select" className="text-[11px] font-bold uppercase text-slate-400 shrink-0 inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Zone:</span>
              </label>
              <select
                id="home-zone-select"
                value={settings.selectedZoneId || 'ZONE4'}
                onChange={(e) => updateSettings({ selectedZoneId: e.target.value })}
                className="flex-1 min-w-0 w-full max-w-full md:max-w-sm px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-sky-300 text-xs font-bold focus:border-sky-400 focus:outline-none cursor-pointer truncate"
              >
                {SRI_LANKA_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 justify-between md:justify-end">
              {/* Language Pills */}
              <div className="flex items-center bg-slate-950/90 p-1 rounded-xl border border-slate-800">
                {LANGUAGES.map((item) => {
                  const active = currentLang === item.code.toLowerCase();
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => updateSettings({ language: item.code.toLowerCase() as LanguageCode })}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* 12h / 24h Toggle */}
              <button
                type="button"
                onClick={() => updateSettings({ time24Format: !settings.time24Format })}
                className="px-3 py-2 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-700 text-xs font-mono font-bold text-sky-300 transition-all"
                title="Switch between 12-hour (AM/PM) and 24-hour clock"
              >
                {settings.time24Format ? '24H' : '12H AM/PM'}
              </button>
            </div>
          </div>
        </header>

        {/* Special Prayer Banner (Jumu'ah / Taraweeh / Eid) */}
        <SpecialPrayerBanner specialPrayers={settings.specialPrayers} />

        {/* Hero Row: Live Clock + Next Prayer Countdown + Qibla */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
          <div className="lg:col-span-7 glass-card-hero p-5 sm:p-7 rounded-3xl border border-sky-400/40 shadow-2xl flex flex-col justify-between gap-5">
            {/* Live Current Clock — Always LTR for numeric order */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
              <div>
                <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-sky-200 block mb-1.5">
                  Current Time
                </span>
                <div
                  dir="ltr"
                  className="text-3xl sm:text-5xl xl:text-6xl font-black font-mono text-white tabular-nums tracking-tight flex items-baseline bg-slate-950/90 border-2 border-sky-400/50 rounded-2xl px-4 py-2 shadow-xl"
                >
                  <span>{formatDigits(clock.hh)}</span>
                  <span className="colon-main mx-0.5 text-yellow-300">:</span>
                  <span>{formatDigits(clock.mm)}</span>
                  <span className="colon-sec text-[0.55em] text-yellow-300 ml-1">:</span>
                  <span className="text-[0.55em] text-sky-200">{formatDigits(clock.ss)}</span>
                  {clock.ampm && (
                    <span className="text-[0.42em] ml-2 font-sans font-black text-yellow-300 uppercase">
                      {clock.ampm}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-sm sm:text-base font-extrabold text-white">
                  {mounted && now
                    ? formatLocalizedDate(now, currentLang, numeralSystem)
                    : '---'}
                </div>
                <div className="text-sm sm:text-lg font-arabic font-black text-yellow-300 mt-1">
                  {hijriDateStr || '---'}
                </div>
              </div>
            </div>

            {/* Next Prayer Countdown */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs sm:text-sm font-black text-white tracking-widest uppercase bg-blue-950 px-3.5 py-1.5 rounded-full border-2 border-sky-400/60">
                  {getTranslation(currentLang, 'next')}:{' '}
                  {prayerState ? getTranslation(currentLang, prayerState.nextPrayer) : '---'}
                </span>
                {times && prayerState && (
                  <span dir="ltr" className="text-base sm:text-lg font-mono font-black text-yellow-300">
                    {formatPrayerTime(times[prayerState.nextPrayer])}
                  </span>
                )}
              </div>

              <div
                dir="ltr"
                className="text-4xl sm:text-6xl xl:text-7xl font-black text-sky-200 font-mono tracking-tight tabular-nums leading-none my-2 drop-shadow-xl"
              >
                {prayerState ? formatSeconds(prayerState.timeRemainingSeconds) : '00:00:00'}
              </div>

              {/* Accurate Progress Bar */}
              <div className="w-full bg-slate-950/90 rounded-full h-3 mt-3 overflow-hidden border border-white/20 p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 via-sky-400 to-cyan-300 transition-all duration-1000"
                  style={{ width: `${prayerState ? Math.max(3, prayerState.progressPercent) : 3}%` }}
                />
              </div>

              <p className="text-sm text-white/95 font-semibold mt-3">
                {getTranslation(currentLang, 'iqamahNotice')}
              </p>
            </div>
          </div>

          {/* Real Interactive Qibla Compass */}
          <div id="qibla" className="lg:col-span-5 flex scroll-mt-6">
            <QiblaCompass
              defaultLat={settings.weather.latitude}
              defaultLng={settings.weather.longitude}
              defaultCity={settings.weather.city || activeZone.name}
            />
          </div>
        </div>

        {/* Today's Full Timetable (Real Calculated Azan + Iqamah Times) */}
        <section id="timetable" className="glass-panel p-4 sm:p-6 rounded-3xl border border-slate-800 shadow-2xl scroll-mt-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white uppercase tracking-wide">
                {getTranslation(currentLang, 'todaySchedule')}
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                {activeZone.label} • {settings.time24Format ? '24-Hour Format' : '12-Hour Format'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href="/sample-annual-timetable.csv"
                download
                className="px-3.5 py-2 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download CSV</span>
              </a>
              <Link
                href="/admin?tab=prayer"
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Times</span>
              </Link>
            </div>
          </div>

          <div className={`grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 ${prayerItems.length > 5 ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-3 sm:gap-4`}>
            {prayerItems.map((item) => {
              const isNext = prayerState?.nextPrayer === item.key;
              const isCurrent = prayerState?.currentPrayer === item.key && item.key !== 'sunrise';
              const iq = item.iqamahKey ? getIqamahInfo(item.iqamahKey, item.azan24, settings) : null;

              return (
                <div
                  key={item.key}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 min-w-0 ${
                    isNext
                      ? 'glass-card-active pulse-royal border-sky-400'
                      : isCurrent
                        ? 'glass-card-emerald border-emerald-500/50'
                        : 'glass-card-inactive border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-base sm:text-lg font-black uppercase truncate ${
                        isArabic ? 'font-arabic' : ''
                      } ${isNext ? 'text-yellow-300' : 'text-white'}`}
                    >
                      {item.name}
                    </span>
                    {isNext && (
                      <span className="px-2 py-0.5 text-[11px] font-black uppercase rounded-full bg-blue-600 text-white shrink-0">
                        {getTranslation(currentLang, 'next')}
                      </span>
                    )}
                    {!isNext && isCurrent && (
                      <span className="px-2 py-0.5 text-[11px] font-black uppercase rounded-full bg-emerald-600 text-white shrink-0">
                        {getTranslation(currentLang, 'now')}
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-xs font-black uppercase text-sky-200 block">
                      {item.key === 'sunrise' ? 'Time' : getTranslation(currentLang, 'azan')}
                    </span>
                    <div
                      dir="ltr"
                      className={`text-2xl font-black font-mono whitespace-nowrap ${isNext ? 'text-yellow-200' : 'text-white'}`}
                    >
                      {formatPrayerTime(item.azan24)}
                    </div>
                  </div>

                  {iq ? (
                    <div className="bg-slate-950/90 rounded-xl px-2.5 py-2 border border-white/20 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase text-slate-200 block leading-tight">
                          {getTranslation(currentLang, 'iqamah')}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-emerald-300 leading-tight block">
                          {iq.isCustom ? 'Custom' : `+${iq.offsetMinutes}m`}
                        </span>
                      </div>
                      <span
                        dir="ltr"
                        className={`text-sm font-mono font-black whitespace-nowrap shrink-0 ${isNext ? 'text-yellow-300' : 'text-sky-200'}`}
                      >
                        {formatPrayerTime(iq.time24)}
                      </span>
                    </div>
                  ) : (
                    <div className="bg-amber-950/75 border border-amber-400/50 rounded-xl px-2.5 py-2 text-center text-xs font-black text-amber-200 flex items-center justify-center gap-1.5">
                      <Sunrise className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      <span>Duha / Ishraq</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Daily Reminder + Announcements */}
        <section id="announcements" className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-slate-800 shadow-xl">
            <h3 className="text-xs sm:text-sm font-black text-sky-300 uppercase tracking-wider mb-3 inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{featuredSlide.type}</span>
            </h3>
            <blockquote className="text-sm sm:text-base text-slate-100 italic leading-relaxed">
              {featuredSlide.content}
              <footer className="text-xs text-sky-400 font-bold not-italic mt-2">
                {featuredSlide.reference}
              </footer>
            </blockquote>
          </div>

          <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-slate-800 shadow-xl">
            <h3 className="text-xs sm:text-sm font-black text-emerald-300 uppercase tracking-wider mb-3 inline-flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{getTranslation(currentLang, 'announcements')}</span>
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-200">
              {settings.announcements.map((msg, i) => (
                <li key={i} className="bg-slate-950/60 px-3.5 py-2.5 rounded-xl border border-white/5">
                  {msg}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation (iOS / Android Safe-Area Aware) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#030712]/95 backdrop-blur-xl border-t border-slate-800 px-4 pt-2 pb-[max(env(safe-area-inset-bottom,0px),0.65rem)] flex justify-around items-center text-[11px] font-bold shadow-2xl">
        <Link href="/" className="flex flex-col items-center gap-0.5 text-sky-400 min-h-[44px] justify-center">
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </Link>
        <a href="#qibla" className="flex flex-col items-center gap-0.5 text-slate-400 hover:text-emerald-300 min-h-[44px] justify-center">
          <Compass className="w-5 h-5" aria-hidden="true" />
          <span>Qibla</span>
        </a>
        <Link href="/tv" className="flex flex-col items-center gap-0.5 text-slate-400 hover:text-sky-300 min-h-[44px] justify-center">
          <Tv className="w-5 h-5" aria-hidden="true" />
          <span>TV View</span>
        </Link>
        <Link href="/admin" className="flex flex-col items-center gap-0.5 text-slate-400 hover:text-sky-300 min-h-[44px] justify-center">
          <Settings className="w-5 h-5" aria-hidden="true" />
          <span>Admin</span>
        </Link>
      </nav>
    </div>
  );
}
