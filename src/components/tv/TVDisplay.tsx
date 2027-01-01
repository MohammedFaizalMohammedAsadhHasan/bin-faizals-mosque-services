'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  resolvePrayerState,
  resolvePrayerTimesAsync,
  formatTo12Hour,
  getSafeClockParts,
  getIqamahInfo,
  parseTimeToMinutes,
  PrayerTimes,
  PrayerState,
  IqamahPrayerKey,
} from '@/lib/prayer/prayerEngine';
import { getFormattedHijriDate } from '@/lib/prayer/hijriEngine';
import { AdhanModal } from './AdhanModal';
import { IqamahModal } from './IqamahModal';
import { BackgroundMedia } from './BackgroundMedia';
import { AmbientBubbles } from '@/components/ui/AmbientBubbles';
import { SpecialPrayerBanner } from './SpecialPrayerBanner';
import {
  getTVSettings,
  saveTVSettings,
  subscribeToSettingsChange,
  TVSettings,
  DEFAULT_SETTINGS,
  SRI_LANKA_ZONES,
} from '@/lib/settings/settingsManager';
import {
  playAzanAudio,
  playIqamahAudio,
  stopAzanAudio,
  isAudioUnlocked,
  unlockAudioContext,
  hasPrayerAlertTriggered,
  markPrayerAlertTriggered,
  clearOldPrayerAlerts,
} from '@/lib/audio/azanAudioEngine';
import { fetchLiveWeather, WeatherData } from '@/lib/weather/weatherEngine';
import {
  getTranslation,
  formatLocalizedDate,
  formatWithNumeralSystem,
  LanguageCode,
} from '@/lib/i18n/i18n';

export interface FontTheme {
  id: string;
  name: string;
  previewColor: string;
  accentText: string;
  brandTitle: string;
  countdownGlow: string;
  prayerActiveTime: string;
  badgeBorder: string;
  cardActiveBorder: string;
  cardActiveGlow: string;
}

export const FONT_THEMES: FontTheme[] = [
  {
    id: 'sapphire',
    name: 'Royal Sapphire',
    previewColor: '#38bdf8',
    accentText: 'text-sky-300',
    brandTitle: 'from-sky-100 via-sky-300 to-blue-200',
    countdownGlow: 'text-sky-300 drop-shadow-[0_0_30px_rgba(56,189,248,0.8)]',
    prayerActiveTime: 'text-sky-200 drop-shadow-[0_0_18px_rgba(56,189,248,0.75)]',
    badgeBorder: 'border-sky-400/50 bg-blue-950/80 text-sky-200',
    cardActiveBorder: 'border-sky-400 shadow-sky-500/40',
    cardActiveGlow: 'bg-gradient-to-r from-blue-600 to-sky-400',
  },
  {
    id: 'gold',
    name: 'Imperial Gold',
    previewColor: '#fde047',
    accentText: 'text-amber-300',
    brandTitle: 'from-amber-100 via-yellow-200 to-amber-300',
    countdownGlow: 'text-yellow-300 drop-shadow-[0_0_30px_rgba(253,224,71,0.8)]',
    prayerActiveTime: 'text-yellow-200 drop-shadow-[0_0_18px_rgba(253,224,71,0.75)]',
    badgeBorder: 'border-amber-400/50 bg-amber-950/80 text-amber-200',
    cardActiveBorder: 'border-amber-400 shadow-amber-500/40',
    cardActiveGlow: 'bg-gradient-to-r from-amber-600 to-yellow-400',
  },
  {
    id: 'emerald',
    name: 'Sacred Emerald',
    previewColor: '#34d399',
    accentText: 'text-emerald-300',
    brandTitle: 'from-emerald-100 via-teal-200 to-cyan-200',
    countdownGlow: 'text-emerald-300 drop-shadow-[0_0_30px_rgba(52,211,153,0.8)]',
    prayerActiveTime: 'text-emerald-200 drop-shadow-[0_0_18px_rgba(52,211,153,0.75)]',
    badgeBorder: 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200',
    cardActiveBorder: 'border-emerald-400 shadow-emerald-500/40',
    cardActiveGlow: 'bg-gradient-to-r from-emerald-600 to-teal-400',
  },
  {
    id: 'diamond',
    name: 'Diamond Ice',
    previewColor: '#e0f2fe',
    accentText: 'text-cyan-200',
    brandTitle: 'from-white via-cyan-100 to-sky-200',
    countdownGlow: 'text-cyan-100 drop-shadow-[0_0_30px_rgba(224,242,254,0.85)]',
    prayerActiveTime: 'text-white drop-shadow-[0_0_18px_rgba(224,242,254,0.75)]',
    badgeBorder: 'border-cyan-300/50 bg-slate-900/90 text-cyan-200',
    cardActiveBorder: 'border-cyan-300 shadow-cyan-400/40',
    cardActiveGlow: 'bg-gradient-to-r from-sky-500 to-cyan-300',
  },
  {
    id: 'lavender',
    name: 'Royal Twilight',
    previewColor: '#c084fc',
    accentText: 'text-purple-300',
    brandTitle: 'from-purple-100 via-pink-200 to-indigo-200',
    countdownGlow: 'text-purple-300 drop-shadow-[0_0_30px_rgba(192,132,252,0.8)]',
    prayerActiveTime: 'text-purple-200 drop-shadow-[0_0_18px_rgba(192,132,252,0.75)]',
    badgeBorder: 'border-purple-400/50 bg-purple-950/80 text-purple-200',
    cardActiveBorder: 'border-purple-400 shadow-purple-500/40',
    cardActiveGlow: 'bg-gradient-to-r from-purple-600 to-pink-400',
  },
];

const MAX_SIZE_LEVEL = 9; // 10 levels total: 1/10 … 10/10

const CLOCK_FONT_SIZES = [
  'clamp(1.75rem, 3.2vw, 3.25rem)',
  'clamp(2rem, 3.8vw, 4rem)',
  'clamp(2.25rem, 4.4vw, 4.75rem)',
  'clamp(2.5rem, 5vw, 5.5rem)',
  'clamp(2.75rem, 5.6vw, 6.25rem)',
  'clamp(3rem, 6.4vw, 7.25rem)',
  'clamp(3.25rem, 7.2vw, 8.25rem)',
  'clamp(3.5rem, 8vw, 9.5rem)',
  'clamp(3.75rem, 9vw, 11rem)',
  'clamp(4rem, 10vw, 12.5rem)',
];

const COUNTDOWN_FONT_SIZES = [
  'clamp(2rem, 3.2vw, 3.25rem)',
  'clamp(2.35rem, 3.8vw, 4rem)',
  'clamp(2.7rem, 4.4vw, 4.75rem)',
  'clamp(3rem, 5vw, 5.5rem)',
  'clamp(3.25rem, 5.6vw, 6.25rem)',
  'clamp(3.5rem, 6.4vw, 7.25rem)',
  'clamp(3.75rem, 7.2vw, 8.25rem)',
  'clamp(4rem, 8vw, 9.25rem)',
  'clamp(4.25rem, 8.8vw, 10.5rem)',
  'clamp(4.5rem, 9.6vw, 11.75rem)',
];

const PRAYER_AZAN_FONT_SIZES = [
  'clamp(1.5rem, 2.2vw, 2.25rem)',
  'clamp(1.7rem, 2.6vw, 2.6rem)',
  'clamp(1.9rem, 3vw, 3rem)',
  'clamp(2.1rem, 3.4vw, 3.4rem)',
  'clamp(2.3rem, 3.8vw, 3.85rem)',
  'clamp(2.5rem, 4.2vw, 4.35rem)',
  'clamp(2.7rem, 4.7vw, 4.9rem)',
  'clamp(2.9rem, 5.2vw, 5.5rem)',
  'clamp(3.15rem, 5.8vw, 6.2rem)',
  'clamp(3.4rem, 6.4vw, 7rem)',
];

const PRAYER_IQAMAH_FONT_SIZES = [
  'clamp(1.1rem, 1.5vw, 1.6rem)',
  'clamp(1.25rem, 1.8vw, 1.9rem)',
  'clamp(1.4rem, 2.1vw, 2.2rem)',
  'clamp(1.55rem, 2.4vw, 2.5rem)',
  'clamp(1.7rem, 2.7vw, 2.85rem)',
  'clamp(1.85rem, 3vw, 3.2rem)',
  'clamp(2rem, 3.4vw, 3.6rem)',
  'clamp(2.2rem, 3.8vw, 4.1rem)',
  'clamp(2.4rem, 4.2vw, 4.6rem)',
  'clamp(2.6rem, 4.7vw, 5.2rem)',
];

const SUMMARY_FONT_SIZES = [
  'clamp(1.1rem, 1.4vw, 1.4rem)',
  'clamp(1.25rem, 1.7vw, 1.75rem)',
  'clamp(1.4rem, 2vw, 2.1rem)',
  'clamp(1.55rem, 2.3vw, 2.45rem)',
  'clamp(1.75rem, 2.7vw, 2.85rem)',
  'clamp(1.95rem, 3.1vw, 3.25rem)',
  'clamp(2.15rem, 3.5vw, 3.7rem)',
  'clamp(2.35rem, 3.9vw, 4.15rem)',
  'clamp(2.6rem, 4.4vw, 4.7rem)',
  'clamp(2.85rem, 4.9vw, 5.25rem)',
];

function parseClampedSize(raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(MAX_SIZE_LEVEL, parsed));
}

export const TVDisplay: React.FC = () => {
  const [settings, setSettings] = useState<TVSettings>(DEFAULT_SETTINGS);
  const [mounted, setMounted] = useState(false);

  const [now, setNow] = useState<Date | null>(null);
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimes | null>(null);
  const [prayerState, setPrayerState] = useState<PrayerState | null>(null);
  const [hijriDateStr, setHijriDateStr] = useState<string>('');

  const [dismissedAzanKey, setDismissedAzanKey] = useState<string | null>(null);
  const [activeIqamahAlertPrayer, setActiveIqamahAlertPrayer] = useState<string | null>(null);
  const [dismissedSilent, setDismissedSilent] = useState(false);

  const [slideIndex, setSlideIndex] = useState(0);
  const [fontThemeIndex, setFontThemeIndex] = useState(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [clockSize, setClockSize] = useState<number>(4);
  const [countdownSize, setCountdownSize] = useState<number>(4);
  const [prayerSize, setPrayerSize] = useState<number>(3);
  const [iqamahSize, setIqamahSize] = useState<number>(2);

  const lang = String(settings.language || 'en').toLowerCase() as LanguageCode;
  const numeralSystem = settings.numeralSystem || (settings.arabicNumerals ? 'eastern_arabic' : 'western');
  const isArabic = lang === 'ar';
  const useEasternDigits = numeralSystem === 'eastern_arabic';
  const activeFontTheme = FONT_THEMES[fontThemeIndex % FONT_THEMES.length];
  const activeZone = useMemo(
    () => SRI_LANKA_ZONES.find((z) => z.id === settings.selectedZoneId) || SRI_LANKA_ZONES[0],
    [settings.selectedZoneId]
  );

  const t = useCallback((key: string) => getTranslation(lang, key), [lang]);

  const formatDigits = useCallback(
    (val: string | number) => formatWithNumeralSystem(val, numeralSystem, isArabic, useEasternDigits),
    [numeralSystem, isArabic, useEasternDigits]
  );

  const persistSettings = useCallback((updater: (prev: TVSettings) => TVSettings) => {
    setSettings((prev) => {
      const updated = updater(prev);
      saveTVSettings(updated);
      return updated;
    });
  }, []);

  // Client hydration & live settings subscription
  useEffect(() => {
    setClockSize(parseClampedSize(localStorage.getItem('tv_clockSize'), 4));
    setCountdownSize(parseClampedSize(localStorage.getItem('tv_countdownSize'), 4));
    setPrayerSize(parseClampedSize(localStorage.getItem('tv_prayerSize'), 3));
    setIqamahSize(parseClampedSize(localStorage.getItem('tv_iqamahSize'), 2));
    setSettings(getTVSettings());
    setNow(new Date());
    setAudioReady(isAudioUnlocked());
    setMounted(true);

    const unsubscribe = subscribeToSettingsChange(() => {
      setSettings(getTVSettings());
    });
    return () => unsubscribe();
  }, []);

  // Update size preferences safely (10 levels: 0..9)
  const setSizeValue = (key: 'clock' | 'countdown' | 'prayer' | 'iqamah', rawVal: number) => {
    const next = Math.max(0, Math.min(MAX_SIZE_LEVEL, rawVal));
    if (key === 'clock') {
      setClockSize(next);
      localStorage.setItem('tv_clockSize', String(next));
    } else if (key === 'countdown') {
      setCountdownSize(next);
      localStorage.setItem('tv_countdownSize', String(next));
    } else if (key === 'prayer') {
      setPrayerSize(next);
      localStorage.setItem('tv_prayerSize', String(next));
    } else {
      setIqamahSize(next);
      localStorage.setItem('tv_iqamahSize', String(next));
    }
  };

  const changeSize = (key: 'clock' | 'countdown' | 'prayer' | 'iqamah', delta: number) => {
    const current =
      key === 'clock' ? clockSize : key === 'countdown' ? countdownSize : key === 'prayer' ? prayerSize : iqamahSize;
    setSizeValue(key, current + delta);
  };

  // Monitor audio unlock status
  useEffect(() => {
    if (!mounted) return;
    const id = setInterval(() => setAudioReady(isAudioUnlocked()), 2000);
    return () => clearInterval(id);
  }, [mounted]);

  // Smooth clock ticker (updates precisely on second change)
  useEffect(() => {
    if (!mounted) return;
    let lastSec = Math.floor(Date.now() / 1000);
    const id = setInterval(() => {
      const current = new Date();
      const curSec = Math.floor(current.getTime() / 1000);
      if (curSec !== lastSec) {
        lastSec = curSec;
        setNow(current);
      }
    }, 200);
    return () => clearInterval(id);
  }, [mounted]);

  // Prayer schedule evaluation + accurate single-play Azan & Iqamah voice alerts
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    let cachedDateKey = '';
    let cachedTimes: PrayerTimes | null = null;

    const evaluate = async () => {
      const current = new Date();
      const dateKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;

      if (!cachedTimes || cachedDateKey !== dateKey) {
        const resolved = await resolvePrayerTimesAsync(current, settings);
        if (cancelled) return;
        cachedTimes = resolved;
        cachedDateKey = dateKey;
      }

      setPrayerTimes(cachedTimes);
      const state = resolvePrayerState(cachedTimes, current, settings);
      setPrayerState(state);
      setHijriDateStr(
        getFormattedHijriDate(current, settings.hijriDayOffset ?? 0, lang, useEasternDigits)
      );

      if (!state.isIqamahActive) {
        setDismissedSilent(false);
      }

      // Single-play audio trigger window (first 20s of exact Azan/Iqamah minute)
      clearOldPrayerAlerts(dateKey);
      const currentMins = current.getHours() * 60 + current.getMinutes();
      const currentSecs = current.getSeconds();
      const dailyKeys: IqamahPrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

      for (const key of dailyKeys) {
        const azan24 = cachedTimes[key];
        const azanMins = parseTimeToMinutes(azan24);
        if (azanMins !== null && currentMins === azanMins && currentSecs < 20) {
          const eventId = `${key}-azan-${dateKey}`;
          if (!hasPrayerAlertTriggered(eventId)) {
            markPrayerAlertTriggered(eventId);
            setDismissedAzanKey(null);
            if (settings.azanAudio.enabled && settings.azanAudio.azanAlertEnabled !== false) {
              const targetAudio =
                key === 'fajr'
                  ? settings.azanAudio.fajrAudio || '/audio/azan-madina.mp3'
                  : settings.azanAudio.dhuhrAudio || settings.azanAudio.fajrAudio || '/audio/azan-madina.mp3';
              playAzanAudio(targetAudio, settings.azanAudio.volume);
            }
          }
        }

        const iq = getIqamahInfo(key, azan24, settings);
        const iqMins = parseTimeToMinutes(iq.time24);
        if (iqMins !== null && currentMins === iqMins && currentSecs < 20) {
          const eventId = `${key}-iqamah-${dateKey}`;
          if (!hasPrayerAlertTriggered(eventId)) {
            markPrayerAlertTriggered(eventId);
            setActiveIqamahAlertPrayer(t(key));
            if (settings.azanAudio.enabled && settings.azanAudio.iqamahAlertEnabled !== false) {
              playIqamahAudio(settings.azanAudio.iqamahAudio || '/audio/iqamah-alert.mp3', settings.azanAudio.volume);
            }
          }
        }
      }
    };

    evaluate();
    const id = setInterval(evaluate, 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [mounted, settings, lang, useEasternDigits, t]);

  // Live weather fetcher (every 30 mins)
  useEffect(() => {
    if (!mounted) return;
    let active = true;
    const loadWeather = async () => {
      const data = await fetchLiveWeather(
        settings.weather.latitude,
        settings.weather.longitude,
        settings.weather.city
      );
      if (active && data) setWeatherData(data);
    };
    loadWeather();
    const id = setInterval(loadWeather, 1800000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [mounted, settings.weather]);

  // Font color cycle
  useEffect(() => {
    const cycleSeconds = settings.fontColorCycleSeconds ?? 8;
    if (cycleSeconds <= 0) return;
    const id = setInterval(() => {
      setFontThemeIndex((prev) => (prev + 1) % FONT_THEMES.length);
    }, cycleSeconds * 1000);
    return () => clearInterval(id);
  }, [settings.fontColorCycleSeconds]);

  // Auto-cycle languages every 15s when enabled
  useEffect(() => {
    if (!settings.autoCycleLanguages) return;
    const order: LanguageCode[] = ['en', 'ar', 'ta', 'si'];
    const id = setInterval(() => {
      persistSettings((prev) => {
        const idx = order.indexOf(String(prev.language || 'en').toLowerCase() as LanguageCode);
        return { ...prev, language: order[(idx + 1) % order.length] };
      });
    }, 15000);
    return () => clearInterval(id);
  }, [settings.autoCycleLanguages, persistSettings]);

  // Islamic inspiration rotator
  const slidesList = settings.islamicContent?.length ? settings.islamicContent : DEFAULT_SETTINGS.islamicContent;
  useEffect(() => {
    const id = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slidesList.length);
    }, 12000);
    return () => clearInterval(id);
  }, [slidesList.length]);

  // Fullscreen sync
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      } else {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      }
    } catch {
      // Browser declined fullscreen
    }
  }, []);

  // TV Remote / Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === '0') setShowSettingsModal((p) => !p);
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
      else if (e.key === 'm' || e.key === 'M') {
        persistSettings((prev) => ({
          ...prev,
          azanAudio: { ...prev.azanAudio, enabled: !prev.azanAudio.enabled },
        }));
      } else if (e.key === 'l' || e.key === 'L') setShowLangModal((p) => !p);
      else if (e.key === 'Escape' || e.key === 'GoBack' || e.keyCode === 10009 || e.keyCode === 461) {
        setShowSettingsModal(false);
        setShowLangModal(false);
        setDismissedSilent(true);
        setActiveIqamahAlertPrayer(null);
        if (prayerState?.activeAzanPrayer) setDismissedAzanKey(prayerState.activeAzanPrayer);
        stopAzanAudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFullscreen, persistSettings, prayerState?.activeAzanPrayer]);

  const formatCountdown = (sec: number) => {
    const safeSec = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    const h = Math.floor(safeSec / 3600);
    const m = Math.floor((safeSec % 3600) / 60);
    const s = safeSec % 60;
    return formatDigits(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
  };

  const formatDisplayTime = (timeStr?: string) => {
    if (!timeStr) return '--:--';
    return formatDigits(settings.time24Format ? timeStr : formatTo12Hour(timeStr));
  };

  const clock = getSafeClockParts(mounted ? now : null, settings.time24Format);

  const prayersList: { key: keyof PrayerTimes; label: string; azan24: string; iqamahKey?: IqamahPrayerKey }[] = prayerTimes
    ? [
        { key: 'fajr', label: t('fajr'), azan24: prayerTimes.fajr, iqamahKey: 'fajr' },
        ...(settings.showSunrise !== false
          ? [{ key: 'sunrise' as const, label: t('sunrise'), azan24: prayerTimes.sunrise }]
          : []),
        { key: 'dhuhr', label: t('dhuhr'), azan24: prayerTimes.dhuhr, iqamahKey: 'dhuhr' },
        { key: 'asr', label: t('asr'), azan24: prayerTimes.asr, iqamahKey: 'asr' },
        { key: 'maghrib', label: t('maghrib'), azan24: prayerTimes.maghrib, iqamahKey: 'maghrib' },
        { key: 'isha', label: t('isha'), azan24: prayerTimes.isha, iqamahKey: 'isha' },
      ]
    : [];

  const showAzanModal = Boolean(
    mounted &&
      prayerState?.isAzanActive &&
      prayerState.activeAzanPrayer &&
      dismissedAzanKey !== prayerState.activeAzanPrayer
  );

  const showSilentOverlay = Boolean(
    mounted &&
      settings.phoneSilentAlertEnabled !== false &&
      prayerState?.isIqamahActive &&
      !dismissedSilent &&
      !activeIqamahAlertPrayer &&
      !showAzanModal
  );

  const currentSlide = slidesList[slideIndex] || slidesList[0];
  const announcementsStr = (settings.announcements?.length ? settings.announcements : DEFAULT_SETTINGS.announcements)
    .map((msg) => msg.replace(/^📢\s*/, ''))
    .join('          •          ');

  const handleAudioButtonClick = () => {
    if (!audioReady) {
      unlockAudioContext().then(() => {
        setAudioReady(true);
        if (!settings.azanAudio.enabled) {
          persistSettings((prev) => ({
            ...prev,
            azanAudio: { ...prev.azanAudio, enabled: true },
          }));
        }
      });
    } else {
      persistSettings((prev) => ({
        ...prev,
        azanAudio: { ...prev.azanAudio, enabled: !prev.azanAudio.enabled },
      }));
    }
  };

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="tv-container flex flex-col min-h-[100dvh] lg:h-screen lg:max-h-screen w-full max-w-[100vw] p-2 sm:p-3 lg:p-4 tv-overscan-safe select-none justify-between relative bg-[#020617] text-slate-100 overflow-x-hidden overflow-y-auto lg:overflow-hidden"
    >
      <BackgroundMedia settings={settings.background} />
      <AmbientBubbles />

      {/* Azan Modal (audio already triggered cleanly by TVDisplay ticker) */}
      <AdhanModal
        prayerName={prayerState?.activeAzanPrayer ? t(prayerState.activeAzanPrayer) : ''}
        isOpen={showAzanModal}
        skipAutoPlay
        onClose={() => {
          if (prayerState?.activeAzanPrayer) setDismissedAzanKey(prayerState.activeAzanPrayer);
          stopAzanAudio();
        }}
        audioSettings={settings.azanAudio}
      />

      {/* Iqamah Modal */}
      <IqamahModal
        prayerName={activeIqamahAlertPrayer || ''}
        isOpen={activeIqamahAlertPrayer !== null}
        skipAutoPlay
        onClose={() => {
          setActiveIqamahAlertPrayer(null);
          stopAzanAudio();
        }}
        audioSettings={settings.azanAudio}
      />

      {/* TOP BAR */}
      <header className="glass-panel flex flex-wrap lg:flex-nowrap justify-between items-center px-3 sm:px-5 py-2.5 sm:py-3 rounded-2xl shrink-0 border-2 border-sky-400/40 shadow-2xl relative z-30 gap-2 sm:gap-4">
        {/* Mosque Name & Zone */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 lg:flex-initial">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-blue-500 via-sky-500 to-indigo-600 flex items-center justify-center text-xl sm:text-2xl shadow-lg border border-sky-200/80 shrink-0">
            🕌
          </div>
          <div className="min-w-0">
            <h1 className={`text-base sm:text-xl lg:text-2xl xl:text-3xl font-black tracking-wide text-white uppercase leading-tight truncate drop-shadow`}>
              {settings.mosqueName}
            </h1>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black tracking-wider uppercase bg-blue-950 px-2.5 py-0.5 rounded-md border border-sky-400/50 text-sky-200 whitespace-nowrap leading-none">
                {activeZone.name}
              </span>
              {weatherData && (
                <span className="hidden sm:inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-white">
                  <span>{weatherData.icon}</span>
                  <span>{weatherData.tempC}°C</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Simple One-Click Toolbar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/"
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-white transition-all text-lg leading-none"
            title="Go to Home Page"
            aria-label="Home"
          >
            🏠
          </Link>
          <button
            type="button"
            onClick={toggleFullscreen}
            className={`p-2.5 rounded-xl border text-lg leading-none transition-all ${
              isFullscreen
                ? 'bg-blue-600 border-sky-300 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-sky-400/40 text-white'
            }`}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? '🗗' : '⛶'}
          </button>
          <button
            type="button"
            onClick={handleAudioButtonClick}
            className={`p-2.5 rounded-xl border text-lg leading-none transition-all ${
              settings.azanAudio.enabled
                ? audioReady
                  ? 'bg-emerald-950 border-emerald-400/70 text-emerald-200'
                  : 'bg-amber-950 border-amber-400 text-amber-100 animate-pulse'
                : 'bg-slate-900 border-slate-600 text-slate-300'
            }`}
            title={
              !audioReady
                ? 'Click to enable Azan & Iqamah sound'
                : settings.azanAudio.enabled
                  ? 'Sound Alerts ON (M to mute)'
                  : 'Sound Alerts MUTED (M to enable)'
            }
            aria-label="Toggle Sound Alerts"
          >
            {settings.azanAudio.enabled ? (audioReady ? '🔊' : '🔔') : '🔇'}
          </button>
          <button
            type="button"
            onClick={() => setShowLangModal(true)}
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-white transition-all text-lg leading-none"
            title="Language & Number Format (L)"
            aria-label="Language options"
          >
            🌐
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-white transition-all text-lg leading-none"
            title="Quick Settings (0)"
            aria-label="Quick Settings"
          >
            ⚙️
          </button>
        </div>

        {/* Live Clock & Dates — Extra Large & High Contrast for Elders */}
        <div className="w-full lg:w-auto flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 lg:gap-5 pt-2 lg:pt-0 border-t border-white/15 lg:border-t-0 shrink-0">
          <div
            style={{ fontSize: CLOCK_FONT_SIZES[clockSize] ?? CLOCK_FONT_SIZES[4] }}
            className="font-black font-mono tracking-tight leading-none text-white bg-slate-950/90 border-2 border-sky-400/50 rounded-2xl px-3.5 sm:px-5 py-2 shadow-xl"
          >
            <span className="inline-flex items-baseline tabular-nums whitespace-nowrap">
              <span>{formatDigits(clock.hh)}</span>
              <span className="colon-main mx-0.5 text-yellow-300">:</span>
              <span>{formatDigits(clock.mm)}</span>
              <span className="colon-sec text-[0.52em] ml-1 text-yellow-300">:</span>
              <span className="text-[0.52em] text-sky-200">{formatDigits(clock.ss)}</span>
              {!settings.time24Format && (
                <span className="text-[0.42em] ml-2 font-sans font-black tracking-wider uppercase text-yellow-300">
                  {clock.ampm || '--'}
                </span>
              )}
            </span>
          </div>

          <div className="h-12 sm:h-14 w-px bg-white/25 hidden sm:block" />

          <div className="text-right flex flex-col items-end gap-1 min-w-0">
            <div className="text-xs sm:text-sm xl:text-lg font-extrabold text-white uppercase tracking-wide truncate max-w-full">
              {mounted && now ? formatLocalizedDate(now, lang, numeralSystem) : '---'}
            </div>
            <div className={`text-sm sm:text-base xl:text-xl font-arabic font-black truncate max-w-full ${activeFontTheme.accentText}`}>
              {mounted && hijriDateStr ? hijriDateStr : '---'}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 min-h-0 flex flex-col my-2 overflow-y-auto lg:overflow-hidden relative z-10 gap-2">
        <SpecialPrayerBanner specialPrayers={settings.specialPrayers} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 xl:gap-4 flex-1 min-h-0 items-stretch">
          {/* Prayer Cards Grid */}
          <div
            className={`col-span-1 lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 ${
              prayersList.length > 5 ? 'lg:grid-cols-3 lg:grid-rows-2' : 'lg:grid-cols-5 lg:grid-rows-1'
            } gap-2 sm:gap-3 h-auto lg:h-full min-h-0`}
          >
            {prayersList.map((item) => {
              const isSunrise = item.key === 'sunrise';
              const isNext = mounted && prayerState?.nextPrayer === item.key;
              const isCurrent = mounted && prayerState?.currentPrayer === item.key && !isSunrise;
              const iq = mounted && !isSunrise && item.iqamahKey ? getIqamahInfo(item.iqamahKey, item.azan24, settings) : null;

              return (
                <div
                  key={item.key}
                  className={`h-full min-h-0 flex flex-col justify-between p-3 sm:p-4 rounded-2xl transition-all duration-500 shadow-xl relative overflow-hidden ${
                    isNext
                      ? `glass-card-active pulse-royal border-2 ${activeFontTheme.cardActiveBorder}`
                      : isCurrent
                        ? 'glass-card-emerald border border-emerald-400/50'
                        : 'glass-card-inactive border border-white/10'
                  }`}
                >
                  <div className="flex justify-between items-center gap-1.5 shrink-0">
                    <span
                      className={`text-lg sm:text-xl lg:text-2xl xl:text-3xl font-black uppercase tracking-wide leading-tight truncate ${
                        isArabic ? 'font-arabic' : ''
                      } ${isNext ? 'text-yellow-300' : 'text-white'}`}
                    >
                      {item.label}
                    </span>
                    {isNext && (
                      <span className={`px-2.5 py-0.5 text-white text-xs font-black rounded-full uppercase shadow shrink-0 ${activeFontTheme.cardActiveGlow}`}>
                        {t('next')}
                      </span>
                    )}
                    {!isNext && isCurrent && (
                      <span className="px-2.5 py-0.5 bg-emerald-600 text-white text-xs font-black rounded-full uppercase shadow shrink-0">
                        {t('now')}
                      </span>
                    )}
                  </div>

                  {isSunrise ? (
                    <div className="flex-1 flex flex-col items-center justify-center my-2">
                      <div
                        style={{ fontSize: PRAYER_AZAN_FONT_SIZES[prayerSize] ?? PRAYER_AZAN_FONT_SIZES[3] }}
                        className="font-black font-mono tracking-tight leading-none text-white whitespace-nowrap"
                      >
                        {mounted ? formatDisplayTime(item.azan24) : '--:--'}
                      </div>
                    </div>
                  ) : (
                    <div className="my-2">
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-sky-200 block mb-1">
                        {t('azan')}
                      </span>
                      <div
                        style={{ fontSize: PRAYER_AZAN_FONT_SIZES[prayerSize] ?? PRAYER_AZAN_FONT_SIZES[3] }}
                        className={`font-black font-mono tracking-tight leading-none whitespace-nowrap ${
                          isNext ? 'text-yellow-200 drop-shadow-[0_0_16px_rgba(253,224,71,0.55)]' : 'text-white'
                        }`}
                      >
                        {mounted ? formatDisplayTime(item.azan24) : '--:--'}
                      </div>
                    </div>
                  )}

                  {isSunrise ? (
                    <div className="bg-amber-950/75 border border-amber-400/50 rounded-xl px-2.5 py-2 text-center shrink-0">
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-200">
                        🌅 Duha / Ishraq
                      </span>
                    </div>
                  ) : (
                    <div className="bg-slate-950/95 border border-white/20 rounded-xl px-3 py-2 flex justify-between items-center gap-2 shrink-0">
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-100 shrink-0">
                        {t('iqamah')}
                      </span>
                      <div className="text-right min-w-0">
                        <span
                          style={{ fontSize: PRAYER_IQAMAH_FONT_SIZES[prayerSize] ?? PRAYER_IQAMAH_FONT_SIZES[3] }}
                          className={`font-mono font-black block leading-none whitespace-nowrap ${isNext ? 'text-yellow-300' : 'text-sky-200'}`}
                        >
                          {iq ? formatDisplayTime(iq.time24) : '--:--'}
                        </span>
                        {iq && (
                          <span className="text-xs font-mono font-bold text-emerald-300 block mt-0.5">
                            {iq.isCustom ? 'Custom' : formatDigits(`+${iq.offsetMinutes}m`)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Column: Hero Countdown + Next Prayer Info + Hadith */}
          <div className="col-span-1 lg:col-span-4 h-auto lg:h-full min-h-0 flex flex-col gap-2.5 sm:gap-3 justify-between">
            {/* Hero Countdown */}
            <div className="glass-card-hero p-4 sm:p-5 rounded-2xl flex flex-col items-center justify-center text-center relative overflow-hidden border-2 border-sky-400/60 shadow-2xl flex-[1.25] min-h-0">
              <div className={`absolute top-0 left-0 w-full h-1.5 ${activeFontTheme.cardActiveGlow}`} />
              <span className="text-xs sm:text-sm font-black tracking-widest uppercase px-4 py-1 rounded-full border-2 border-sky-300/60 bg-slate-950/90 text-white mb-2">
                {mounted && prayerState
                  ? `${t('countdownTo')} ${t(prayerState.nextPrayer).toUpperCase()}`
                  : `${t('countdownTo')} ---`}
              </span>
              <div
                style={{ fontSize: COUNTDOWN_FONT_SIZES[countdownSize] ?? COUNTDOWN_FONT_SIZES[4] }}
                className={`font-black font-mono tracking-tight leading-none tabular-nums whitespace-nowrap ${activeFontTheme.countdownGlow}`}
              >
                {mounted && prayerState ? formatCountdown(prayerState.timeRemainingSeconds) : '00:00:00'}
              </div>
              <div className="w-full bg-slate-950/90 rounded-full h-3 mt-3 overflow-hidden border border-white/20 p-0.5">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${activeFontTheme.cardActiveGlow}`}
                  style={{ width: `${mounted && prayerState ? Math.max(3, prayerState.progressPercent) : 3}%` }}
                />
              </div>
            </div>

            {/* Next Prayer & Audio Status */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-950/92 border border-white/20 flex flex-col justify-between gap-2 flex-[0.85] min-h-0 shadow-xl">
              <div className="flex justify-between items-center text-xs sm:text-sm font-black uppercase tracking-wider text-white border-b border-white/15 pb-1.5 gap-2">
                <span className="truncate">🕒 Next Call</span>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-black shrink-0 ${
                    settings.azanAudio.enabled
                      ? 'bg-emerald-600/35 text-emerald-200 border border-emerald-400/60'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {settings.azanAudio.enabled ? 'SOUND ON' : 'MUTED'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-slate-900 p-2.5 rounded-xl border border-white/15 min-w-0">
                  <span className="text-xs uppercase font-black text-sky-200 block">Azan</span>
                  <span
                    style={{ fontSize: SUMMARY_FONT_SIZES[iqamahSize] ?? SUMMARY_FONT_SIZES[2] }}
                    className="font-black font-mono text-white leading-tight whitespace-nowrap block truncate"
                  >
                    {mounted && prayerTimes && prayerState ? formatDisplayTime(prayerTimes[prayerState.nextPrayer]) : '--:--'}
                  </span>
                </div>
                <div className="bg-slate-900 p-2.5 rounded-xl border border-white/15 min-w-0">
                  <span className="text-xs uppercase font-black text-emerald-200 block">Iqamah</span>
                  <span
                    style={{ fontSize: SUMMARY_FONT_SIZES[iqamahSize] ?? SUMMARY_FONT_SIZES[2] }}
                    className="font-black font-mono text-yellow-300 leading-tight whitespace-nowrap block truncate"
                  >
                    {mounted && prayerTimes && prayerState
                      ? prayerState.nextPrayer !== 'sunrise'
                        ? formatDisplayTime(
                            getIqamahInfo(prayerState.nextPrayer as IqamahPrayerKey, prayerTimes[prayerState.nextPrayer], settings).time24
                          )
                        : 'No Iqamah'
                      : '--:--'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs">
                <span className="text-slate-200 font-semibold truncate">0 Settings • F Fullscreen • M Mute</span>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    playAzanAudio(settings.azanAudio.fajrAudio || '/audio/azan-madina.mp3', settings.azanAudio.volume);
                  }}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase shrink-0"
                >
                  Test 🔊
                </button>
              </div>
            </div>

            {/* Hadith / Inspiration Slide */}
            <div className="glass-panel p-3.5 sm:p-4 rounded-2xl flex flex-col justify-between flex-[0.85] min-h-0 border border-white/20 shadow-xl overflow-hidden">
              <div className="flex justify-between items-center text-xs sm:text-sm font-black tracking-wider uppercase mb-1 text-yellow-300">
                <span className="flex items-center gap-1.5 truncate">
                  <span>{currentSlide.icon}</span>
                  <span className="truncate">{currentSlide.type}</span>
                </span>
                <span className="text-xs text-slate-200 font-mono shrink-0">
                  {slideIndex + 1}/{slidesList.length}
                </span>
              </div>
              <p className="text-white text-sm sm:text-base font-semibold leading-snug italic line-clamp-3">
                {currentSlide.content}
              </p>
              <div className="text-xs sm:text-sm font-bold mt-1 border-t border-white/15 pt-1 truncate text-sky-200">
                {currentSlide.reference}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Ticker */}
      <footer className="glass-panel px-3 sm:px-5 py-2 sm:py-2.5 rounded-2xl flex items-center shrink-0 border-2 border-white/15 relative z-10 shadow-2xl">
        <div className={`px-3.5 py-1.5 text-white text-xs sm:text-sm font-black rounded-xl mr-3 shrink-0 shadow flex items-center gap-1.5 ${activeFontTheme.cardActiveGlow}`}>
          <span>📢</span>
          <span className="text-xs sm:text-sm uppercase tracking-wider hidden sm:inline">{t('announcements')}</span>
        </div>
        <div className="overflow-hidden whitespace-nowrap flex-1 relative">
          <div className="inline-block animate-marquee text-sm sm:text-lg lg:text-xl font-black text-white tracking-wide">
            <span>{announcementsStr}</span>
            <span className="mx-16" />
            <span>{announcementsStr}</span>
          </div>
        </div>
      </footer>

      {/* Silent Phone Alert Overlay during Congregational Prayer */}
      {showSilentOverlay && (
        <div className="fixed inset-0 z-50 bg-black/92 backdrop-blur-2xl flex flex-col items-center justify-center text-center p-8">
          <div className="w-24 h-24 rounded-full bg-red-500/20 border-4 border-red-500/60 flex items-center justify-center text-5xl mb-5 animate-pulse">
            📵
          </div>
          <h2 className="text-2xl md:text-4xl font-black text-white uppercase tracking-wider mb-3 max-w-3xl">
            {t('silentPhoneAlert')}
          </h2>
          <p className="text-base md:text-xl text-sky-200 max-w-xl mb-6">
            {t('silentPhoneSub')}
          </p>
          <button
            type="button"
            onClick={() => setDismissedSilent(true)}
            className="px-7 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold border border-slate-600"
          >
            Dismiss (Esc)
          </button>
        </div>
      )}

      {/* Clean Centered Language Modal (Never Clips on Any Device) */}
      {showLangModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setShowLangModal(false)}>
          <div
            className="bg-slate-950 border-2 border-sky-400/70 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-black uppercase tracking-wider text-sky-300">🌐 Language &amp; Numerals</h3>
              <button
                type="button"
                onClick={() => setShowLangModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {[
              { key: 'en', flag: '🇬🇧', title: 'English', sub: 'Standard 0-9 numbers', active: lang === 'en', onSelect: () => persistSettings((p) => ({ ...p, language: 'en' })) },
              { key: 'ar-w', flag: '🇸🇦', title: 'عربي (0-9)', sub: 'نصوص عربية + أرقام عادية', active: lang === 'ar' && numeralSystem === 'western', onSelect: () => persistSettings((p) => ({ ...p, language: 'ar', numeralSystem: 'western', arabicNumerals: false })) },
              { key: 'ar-e', flag: '✨', title: 'عربي كامل (٠-٩)', sub: 'أرقام ونصوص عربية كاملة', active: lang === 'ar' && numeralSystem === 'eastern_arabic', onSelect: () => persistSettings((p) => ({ ...p, language: 'ar', numeralSystem: 'eastern_arabic', arabicNumerals: true })) },
              { key: 'ta', flag: '🇱🇰', title: 'தமிழ் (Tamil)', sub: 'தமிழ் மொழி', active: lang === 'ta', onSelect: () => persistSettings((p) => ({ ...p, language: 'ta' })) },
              { key: 'si', flag: '🇱🇰', title: 'සිංහල (Sinhala)', sub: 'සිංහල භාෂාව', active: lang === 'si', onSelect: () => persistSettings((p) => ({ ...p, language: 'si' })) },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  opt.onSelect();
                  setShowLangModal(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between transition-all ${
                  opt.active
                    ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">{opt.flag}</span>
                  <div>
                    <div className="text-sm font-bold">{opt.title}</div>
                    <div className="text-[11px] opacity-80">{opt.sub}</div>
                  </div>
                </div>
                {opt.active && <span className="font-black">✓</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TV Quick Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-lg flex items-center justify-center p-4" onClick={() => setShowSettingsModal(false)}>
          <div
            className="bg-slate-950 border border-slate-700 rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-black text-white uppercase">⚙️ Quick TV Settings</h3>
                <p className="text-xs text-sky-400">Changes save automatically to this screen</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {/* Zone & Clock Format */}
            <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Sri Lanka Prayer Zone</label>
                <select
                  value={settings.selectedZoneId}
                  onChange={(e) => persistSettings((p) => ({ ...p, selectedZoneId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sky-300 text-xs font-bold"
                >
                  {SRI_LANKA_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>{z.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-slate-200">Clock Format</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => persistSettings((p) => ({ ...p, time24Format: false }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${!settings.time24Format ? 'bg-blue-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-700'}`}
                  >
                    12H AM/PM
                  </button>
                  <button
                    type="button"
                    onClick={() => persistSettings((p) => ({ ...p, time24Format: true }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${settings.time24Format ? 'bg-blue-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-700'}`}
                  >
                    24H
                  </button>
                </div>
              </div>
            </div>

            {/* Sound Volume + Test */}
            <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sky-300 uppercase">🔊 Azan &amp; Iqamah Alerts</span>
                <button
                  type="button"
                  onClick={() => persistSettings((p) => ({ ...p, azanAudio: { ...p.azanAudio, enabled: !p.azanAudio.enabled } }))}
                  className={`px-3 py-1 rounded-full text-xs font-bold ${settings.azanAudio.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'}`}
                >
                  {settings.azanAudio.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-400 font-bold">Vol</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.azanAudio.volume ?? 1}
                  onChange={(e) => persistSettings((p) => ({ ...p, azanAudio: { ...p.azanAudio, volume: parseFloat(e.target.value) } }))}
                  className="flex-1 accent-sky-400"
                />
                <span className="w-10 text-right font-mono text-sky-300 font-bold">{Math.round((settings.azanAudio.volume ?? 1) * 100)}%</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    playAzanAudio(settings.azanAudio.fajrAudio || '/audio/azan-madina.mp3', settings.azanAudio.volume);
                  }}
                  className="py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                >
                  ▶ Test Azan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    playIqamahAudio(settings.azanAudio.iqamahAudio || '/audio/iqamah-alert.mp3', settings.azanAudio.volume);
                  }}
                  className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  ▶ Test Iqamah
                </button>
              </div>
            </div>

            {/* Number Sizes — 10 Levels (1/10 … 10/10) with Sliders & Buttons */}
            <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-sky-300 uppercase">🔢 Number Sizes (Extra Large)</span>
                <button
                  type="button"
                  onClick={() => {
                    setSizeValue('clock', MAX_SIZE_LEVEL);
                    setSizeValue('countdown', MAX_SIZE_LEVEL);
                    setSizeValue('prayer', MAX_SIZE_LEVEL);
                    setSizeValue('iqamah', MAX_SIZE_LEVEL);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-yellow-400/20 hover:bg-yellow-400/30 border border-yellow-300/50 text-yellow-200 text-[10px] font-black uppercase"
                >
                  MAX ALL
                </button>
              </div>
              {(
                [
                  { label: '🕐 Live Clock', key: 'clock', value: clockSize },
                  { label: '⏱️ Countdown Timer', key: 'countdown', value: countdownSize },
                  { label: '🕌 Prayer Card Times', key: 'prayer', value: prayerSize },
                  { label: '📋 Next Call Box', key: 'iqamah', value: iqamahSize },
                ] as { label: string; key: 'clock' | 'countdown' | 'prayer' | 'iqamah'; value: number }[]
              ).map(({ label, key, value }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-white">{label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => changeSize(key, -1)}
                        disabled={value === 0}
                        className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-base font-black"
                      >
                        −
                      </button>
                      <span className="w-11 text-center font-mono text-yellow-300 font-black">{value + 1}/10</span>
                      <button
                        type="button"
                        onClick={() => changeSize(key, 1)}
                        disabled={value === MAX_SIZE_LEVEL}
                        className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white text-base font-black"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={MAX_SIZE_LEVEL}
                    step="1"
                    value={value}
                    onChange={(e) => setSizeValue(key, parseInt(e.target.value, 10))}
                    className="w-full accent-yellow-300 cursor-pointer"
                    aria-label={`${label} size`}
                  />
                </div>
              ))}
            </div>

            {/* Color Theme */}
            <div className="grid grid-cols-5 gap-2">
              {FONT_THEMES.map((theme, idx) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setFontThemeIndex(idx)}
                  className={`p-2 rounded-xl border text-center transition-all ${
                    fontThemeIndex % FONT_THEMES.length === idx ? 'border-white bg-slate-800' : 'border-slate-800 bg-slate-900'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full mx-auto mb-1" style={{ backgroundColor: theme.previewColor }} />
                  <div className="text-[9px] font-bold text-slate-300 truncate">{theme.name.split(' ')[1]}</div>
                </button>
              ))}
            </div>

            {/* Navigation */}
            <div className="flex gap-2.5 pt-2">
              <Link
                href="/admin"
                className="flex-1 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white font-black text-center rounded-xl text-xs uppercase"
              >
                Open Full Admin
              </Link>
              <Link
                href="/"
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs uppercase"
              >
                Home
              </Link>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs uppercase"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
