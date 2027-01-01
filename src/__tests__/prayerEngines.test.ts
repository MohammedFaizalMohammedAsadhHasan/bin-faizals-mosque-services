import { describe, it, expect } from 'vitest';
import { calculateAstronomicalPrayerTimes } from '@/lib/prayer/astronomicalEngine';
import {
  adjustTimeString,
  calculateQiblaBearing,
  formatTo12Hour,
  getIqamahInfo,
  parseTimeToMinutes,
  resolvePrayerState,
} from '@/lib/prayer/prayerEngine';
import { getHijriDate, getFormattedHijriDate } from '@/lib/prayer/hijriEngine';
import { formatWithNumeralSystem, getTranslation } from '@/lib/i18n/i18n';

describe('astronomicalEngine (2027 regression check)', () => {
  it('computes accurate Colombo prayer times on Jan 1, 2027 without EoT drift', () => {
    const jan1 = new Date(2027, 0, 1);
    const times = calculateAstronomicalPrayerTimes(jan1, {
      latitude: 6.9271,
      longitude: 79.8612,
      timeZoneOffsetHours: 5.5,
    });

    const fajr = parseTimeToMinutes(times.fajr)!;
    const sunrise = parseTimeToMinutes(times.sunrise)!;
    const dhuhr = parseTimeToMinutes(times.dhuhr)!;
    const asr = parseTimeToMinutes(times.asr)!;
    const maghrib = parseTimeToMinutes(times.maghrib)!;
    const isha = parseTimeToMinutes(times.isha)!;

    // Strictly ascending daily schedule
    expect(fajr).toBeLessThan(sunrise);
    expect(sunrise).toBeLessThan(dhuhr);
    expect(dhuhr).toBeLessThan(asr);
    expect(asr).toBeLessThan(maghrib);
    expect(maghrib).toBeLessThan(isha);

    // Expected Sri Lanka (Colombo) Jan 1 bounds within ±15 mins of official schedule
    expect(fajr).toBeGreaterThanOrEqual(4 * 60 + 50);
    expect(fajr).toBeLessThanOrEqual(5 * 60 + 25);
    expect(dhuhr).toBeGreaterThanOrEqual(12 * 60 + 5);
    expect(dhuhr).toBeLessThanOrEqual(12 * 60 + 30);
    expect(maghrib).toBeGreaterThanOrEqual(17 * 60 + 55);
    expect(maghrib).toBeLessThanOrEqual(18 * 60 + 20);
  });

  it('handles vernal equinox wrap cleanly (March 21, 2027)', () => {
    const equinox = new Date(2027, 2, 21);
    const times = calculateAstronomicalPrayerTimes(equinox, {
      latitude: 8.0333,
      longitude: 80.0167,
      timeZoneOffsetHours: 5.5,
    });
    const dhuhr = parseTimeToMinutes(times.dhuhr)!;
    expect(dhuhr).toBeGreaterThanOrEqual(12 * 60 + 5);
    expect(dhuhr).toBeLessThanOrEqual(12 * 60 + 35);
  });
});

describe('prayerEngine utilities', () => {
  it('parses, formats, and wraps 24h times safely', () => {
    expect(parseTimeToMinutes('05:04')).toBe(304);
    expect(parseTimeToMinutes('25:00')).toBeNull();
    expect(formatTo12Hour('19:21')).toBe('07:21 PM');
    expect(adjustTimeString('23:50', 20)).toBe('00:10');
    expect(adjustTimeString('00:05', -10)).toBe('23:55');
  });

  it('computes Qibla bearing for Puttalam, Sri Lanka (~293-294°)', () => {
    const bearing = calculateQiblaBearing(8.0333, 80.0167);
    expect(bearing).toBeGreaterThan(292);
    expect(bearing).toBeLessThan(295);
  });

  it('computes Iqamah offsets and handles overnight Isha->Fajr state', () => {
    const iq = getIqamahInfo('maghrib', '18:06', { iqamahOffsets: { fajr: 20, dhuhr: 15, asr: 15, maghrib: 10, isha: 15 } });
    expect(iq.time24).toBe('18:16');
    expect(iq.offsetMinutes).toBe(10);

    const lateNight = new Date(2027, 0, 1, 23, 50, 0);
    const state = resolvePrayerState(
      { fajr: '05:04', sunrise: '06:21', dhuhr: '12:16', asr: '15:36', maghrib: '18:06', isha: '19:21' },
      lateNight
    );
    expect(state.currentPrayer).toBe('isha');
    expect(state.nextPrayer).toBe('fajr');
    expect(state.timeRemainingSeconds).toBeGreaterThan(5 * 3600);
  });

  it('handles midnight wrap for post-Iqamah silent phone window', () => {
    const justAfterMidnight = new Date(2027, 0, 2, 0, 3, 0);
    const state = resolvePrayerState(
      { fajr: '05:04', sunrise: '06:21', dhuhr: '12:16', asr: '15:36', maghrib: '18:06', isha: '23:45' },
      justAfterMidnight,
      { iqamahOffsets: { fajr: 20, dhuhr: 15, asr: 15, maghrib: 10, isha: 15 } }
    );
    expect(state.isIqamahActive).toBe(true);
    expect(state.activeIqamahPrayer).toBe('isha');
  });
});

describe('hijriEngine & i18n', () => {
  it('converts Gregorian date to formatted Hijri strings', () => {
    const d = new Date(2027, 0, 1);
    const h = getHijriDate(d, 0);
    expect(h.year).toBe(1448);
    expect(getFormattedHijriDate(d, 0, 'en', false)).toContain('1448 AH');
    expect(getFormattedHijriDate(d, 0, 'ar', true)).toContain('هـ');
  });

  it('standardizes Iqamah spelling and numeral formatting', () => {
    expect(getTranslation('en', 'iqamah')).toBe('Iqamah');
    expect(formatWithNumeralSystem('12:30', 'eastern_arabic', true, true)).toBe('١٢:٣٠');
    expect(formatWithNumeralSystem('12:30', 'western', false, false)).toBe('12:30');
  });
});
