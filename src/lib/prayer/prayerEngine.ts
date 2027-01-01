/**
 * Core Unified Prayer Calculation & State Resolver Engine
 * 3-Tier Resolution System: IndexedDB -> Static Annual Schedule -> Astronomical Fallback
 * Applies Sri Lanka Zone offsets, per-prayer fine-tuning, and custom overrides consistently.
 * BIN FAIZAL'S Mosque Services
 */

import { getScheduleForDate } from './annualScheduleData';
import { calculateAstronomicalPrayerTimes } from './astronomicalEngine';
import { getTimetableForDate } from '@/lib/offline/db';
import { SRI_LANKA_ZONES, TVSettings } from '@/lib/settings/settingsManager';

export interface PrayerTimes {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export type IqamahPrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerState {
  currentPrayer: keyof PrayerTimes;
  nextPrayer: keyof PrayerTimes;
  timeRemainingSeconds: number;
  intervalTotalSeconds: number;
  progressPercent: number;
  isAzanActive: boolean;
  activeAzanPrayer: keyof PrayerTimes | null;
  isIqamahActive: boolean;
  activeIqamahPrayer: IqamahPrayerKey | null;
}

const VALID_HHMM = /^\d{1,2}:\d{2}$/;
const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

/**
 * Parses HH:mm string to total minutes from midnight (or null if invalid)
 */
export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr || timeStr === '-') return null;
  const trimmed = timeStr.trim();
  if (!VALID_HHMM.test(trimmed)) return null;
  const [hStr, mStr] = trimmed.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Converts 24-hour time string (HH:mm) to 12-hour format (hh:mm AM/PM)
 */
export function formatTo12Hour(timeStr: string, includeAmPm: boolean = true): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return '--:--';
  const rawH = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = rawH >= 12 ? 'PM' : 'AM';
  const h12 = rawH % 12 || 12;
  const formattedH = h12.toString().padStart(2, '0');
  const formattedM = m.toString().padStart(2, '0');
  return includeAmPm ? `${formattedH}:${formattedM} ${ampm}` : `${formattedH}:${formattedM}`;
}

/**
 * Returns safe clock parts for any Date (never NaN)
 */
export function getSafeClockParts(date: Date | null, time24Format: boolean = false): {
  hh: string;
  mm: string;
  ss: string;
  ampm: string;
  valid: boolean;
} {
  if (!date || Number.isNaN(date.getTime())) {
    return { hh: '--', mm: '--', ss: '--', ampm: '--', valid: false };
  }
  const rawH = date.getHours();
  const ampm = rawH >= 12 ? 'PM' : 'AM';
  const displayH = time24Format ? rawH : (rawH % 12 || 12);
  return {
    hh: displayH.toString().padStart(2, '0'),
    mm: date.getMinutes().toString().padStart(2, '0'),
    ss: date.getSeconds().toString().padStart(2, '0'),
    ampm: time24Format ? '' : ampm,
    valid: true,
  };
}

/**
 * Adjusts a 24-hour time string (HH:mm) by minutes (+ or -)
 */
export function adjustTimeString(timeStr: string, minutesToAdd: number): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  if (!minutesToAdd || !Number.isFinite(minutesToAdd)) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }
  let total = mins + Math.round(minutesToAdd);
  while (total < 0) total += 1440;
  total = total % 1440;
  const newH = Math.floor(total / 60);
  const newM = total % 60;
  return `${newH.toString().padStart(2, '0')}:${newM.toString().padStart(2, '0')}`;
}

/**
 * Applies Sri Lanka Zone offsets, per-prayer fine-tuning minutes, and custom overrides
 */
export function applyPrayerSettings(baseTimes: PrayerTimes, settings?: Partial<TVSettings>): PrayerTimes {
  if (!settings) return baseTimes;

  const zone = SRI_LANKA_ZONES.find((z) => z.id === settings.selectedZoneId);
  const zoneAdj = zone?.adjustmentMinutes || { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  const userAdj = settings.timeAdjustmentMinutes || { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  const custom = settings.customPrayerTimes || {};

  const resolveKey = (key: keyof PrayerTimes): string => {
    const override = custom[key];
    if (override && parseTimeToMinutes(override) !== null) {
      return adjustTimeString(override, 0);
    }
    const totalOffset = (Number(zoneAdj[key]) || 0) + (Number(userAdj[key]) || 0);
    return adjustTimeString(baseTimes[key], totalOffset);
  };

  return {
    fajr: resolveKey('fajr'),
    sunrise: resolveKey('sunrise'),
    dhuhr: resolveKey('dhuhr'),
    asr: resolveKey('asr'),
    maghrib: resolveKey('maghrib'),
    isha: resolveKey('isha'),
  };
}

/**
 * Computes Iqamah 24h time string and metadata for a given prayer
 */
export function getIqamahInfo(
  prayerKey: IqamahPrayerKey,
  azan24: string,
  settings?: Partial<TVSettings>
): { time24: string; offsetMinutes: number; isCustom: boolean } {
  const customTime = settings?.customIqamahTimes?.[prayerKey];
  if (customTime && parseTimeToMinutes(customTime) !== null) {
    return {
      time24: adjustTimeString(customTime, 0),
      offsetMinutes: 0,
      isCustom: true,
    };
  }
  const offsetRaw = Number(settings?.iqamahOffsets?.[prayerKey]);
  const offsetMinutes = Number.isFinite(offsetRaw) ? Math.max(0, Math.round(offsetRaw)) : 15;
  return {
    time24: adjustTimeString(azan24, offsetMinutes),
    offsetMinutes,
    isCustom: false,
  };
}

/**
 * Calculates time remaining in seconds until target time HH:mm
 */
export function getSecondsUntil(targetTimeStr: string, now: Date = new Date()): number {
  const mins = parseTimeToMinutes(targetTimeStr);
  if (mins === null) return 0;
  const hours = Math.floor(mins / 60);
  const minutes = mins % 60;
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);

  let diffMs = target.getTime() - now.getTime();
  if (diffMs < 0) {
    target.setDate(target.getDate() + 1);
    diffMs = target.getTime() - now.getTime();
  }

  const seconds = Math.floor(diffMs / 1000);
  return Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
}

/**
 * Sync synchronous prayer time lookup (Static Schedule + optional settings adjustments)
 */
export function getTodayPrayerTimes(now: Date = new Date(), settings?: Partial<TVSettings>): PrayerTimes {
  const base = getScheduleForDate(now);
  return applyPrayerSettings(base, settings);
}

/**
 * Async 3-Tier Prayer Schedule Resolution Engine:
 * 1. IndexedDB uploaded CSV timetable
 * 2. Static annual timetable dataset
 * 3. Astronomical math calculation engine
 * Always applies zone, fine-tuning, and custom overrides when settings are supplied.
 */
export async function resolvePrayerTimesAsync(
  now: Date = new Date(),
  settings?: Partial<TVSettings>
): Promise<PrayerTimes> {
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');
  const dateKey = `${year}-${month}-${day}`;

  let base: PrayerTimes | null = null;

  try {
    const cached = await getTimetableForDate(dateKey);
    if (cached && cached.fajr && cached.dhuhr) {
      base = {
        fajr: cached.fajr,
        sunrise: cached.sunrise,
        dhuhr: cached.dhuhr,
        asr: cached.asr,
        maghrib: cached.maghrib,
        isha: cached.isha,
      };
    }
  } catch {
    // IndexedDB unavailable, proceed to Tier 2
  }

  if (!base) {
    const staticTimes = getScheduleForDate(now);
    if (staticTimes && staticTimes.fajr) {
      base = staticTimes;
    }
  }

  if (!base) {
    const lat = Number(settings?.weather?.latitude);
    const lng = Number(settings?.weather?.longitude);
    const coords =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { latitude: lat, longitude: lng }
        : undefined;
    base = calculateAstronomicalPrayerTimes(now, coords);
  }

  return applyPrayerSettings(base, settings);
}

/**
 * Resolves current prayer, next prayer, true interval progress, and accurate Azan/Iqamah states
 */
export function resolvePrayerState(
  times?: PrayerTimes,
  now: Date = new Date(),
  settings?: Partial<TVSettings>
): PrayerState {
  const activeTimes = times || getTodayPrayerTimes(now, settings);

  const schedule: { name: keyof PrayerTimes; minutes: number; timeStr: string }[] = (
    [
      { name: 'fajr', minutes: parseTimeToMinutes(activeTimes.fajr), timeStr: activeTimes.fajr },
      { name: 'sunrise', minutes: parseTimeToMinutes(activeTimes.sunrise), timeStr: activeTimes.sunrise },
      { name: 'dhuhr', minutes: parseTimeToMinutes(activeTimes.dhuhr), timeStr: activeTimes.dhuhr },
      { name: 'asr', minutes: parseTimeToMinutes(activeTimes.asr), timeStr: activeTimes.asr },
      { name: 'maghrib', minutes: parseTimeToMinutes(activeTimes.maghrib), timeStr: activeTimes.maghrib },
      { name: 'isha', minutes: parseTimeToMinutes(activeTimes.isha), timeStr: activeTimes.isha },
    ] as { name: keyof PrayerTimes; minutes: number | null; timeStr: string }[]
  ).filter((entry): entry is { name: keyof PrayerTimes; minutes: number; timeStr: string } => entry.minutes !== null);

  if (schedule.length === 0) {
    return {
      currentPrayer: 'isha',
      nextPrayer: 'fajr',
      timeRemainingSeconds: 0,
      intervalTotalSeconds: 3600,
      progressPercent: 0,
      isAzanActive: false,
      activeAzanPrayer: null,
      isIqamahActive: false,
      activeIqamahPrayer: null,
    };
  }

  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  let currentIdx = schedule.length - 1;
  let nextIdx = 0;

  for (let i = 0; i < schedule.length; i++) {
    const entrySeconds = schedule[i].minutes * 60;
    if (nowSeconds < entrySeconds) {
      nextIdx = i;
      currentIdx = i === 0 ? schedule.length - 1 : i - 1;
      break;
    }
  }

  const currentPrayerEntry = schedule[currentIdx];
  const nextPrayerEntry = schedule[nextIdx];

  const prevSeconds = currentPrayerEntry.minutes * 60;
  let nextSeconds = nextPrayerEntry.minutes * 60;
  let adjustedNowSeconds = nowSeconds;

  // Handle overnight span (Isha -> Fajr)
  if (nextSeconds <= prevSeconds) {
    nextSeconds += 86400;
    if (adjustedNowSeconds < prevSeconds) {
      adjustedNowSeconds += 86400;
    }
  }

  const intervalTotalSeconds = Math.max(60, nextSeconds - prevSeconds);
  const timeRemainingSeconds = Math.max(0, nextSeconds - adjustedNowSeconds);
  const elapsedSeconds = Math.max(0, intervalTotalSeconds - timeRemainingSeconds);
  const progressPercent = Math.min(100, Math.max(0, (elapsedSeconds / intervalTotalSeconds) * 100));

  // Accurate Azan active window: 2 minutes (120s) right AFTER the prayer Azan begins (never before, never Sunrise)
  let activeAzanPrayer: keyof PrayerTimes | null = null;
  let isAzanActive = false;
  if (currentPrayerEntry.name !== 'sunrise' && elapsedSeconds >= 0 && elapsedSeconds <= 120) {
    isAzanActive = true;
    activeAzanPrayer = currentPrayerEntry.name;
  }

  // Accurate Iqamah active window: 10 minutes right after Iqamah time (for "Silence Mobile Phones" alert)
  let isIqamahActive = false;
  let activeIqamahPrayer: IqamahPrayerKey | null = null;
  const iqamahKeys: IqamahPrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const key of iqamahKeys) {
    const iqInfo = getIqamahInfo(key, activeTimes[key], settings);
    const iqMins = parseTimeToMinutes(iqInfo.time24);
    if (iqMins !== null) {
      const iqStartSec = iqMins * 60;
      let sinceIqamah = nowSeconds - iqStartSec;
      if (sinceIqamah < -43200) sinceIqamah += 86400;
      if (sinceIqamah >= 0 && sinceIqamah < 600) {
        isIqamahActive = true;
        activeIqamahPrayer = key;
        break;
      }
    }
  }

  return {
    currentPrayer: currentPrayerEntry.name,
    nextPrayer: nextPrayerEntry.name,
    timeRemainingSeconds,
    intervalTotalSeconds,
    progressPercent,
    isAzanActive,
    activeAzanPrayer,
    isIqamahActive,
    activeIqamahPrayer,
  };
}

/**
 * Computes great-circle Qibla bearing in degrees clockwise from True North
 */
export function calculateQiblaBearing(latitude: number, longitude: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(latitude);
  const lng1 = toRad(longitude);
  const lat2 = toRad(KAABA_LAT);
  const lng2 = toRad(KAABA_LNG);

  const dLng = lng2 - lng1;
  const y = Math.sin(dLng);
  const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLng);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return Number.isFinite(bearing) ? bearing : 292.5;
}
