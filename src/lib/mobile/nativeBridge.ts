'use client';

import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Geolocation } from '@capacitor/geolocation';
import { PrayerTimes, parseTimeToMinutes } from '@/lib/prayer/prayerEngine';

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Capacitor.isNativePlatform();
}

export function getPlatform(): 'ios' | 'android' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const p = Capacitor.getPlatform();
  if (p === 'ios' || p === 'android') return p;
  return 'web';
}

/**
 * Configures native StatusBar, hides SplashScreen, and wires Android back button.
 * Safe no-op on desktop/mobile web browsers.
 */
export async function initNativeShell(onBackPress?: () => boolean): Promise<() => void> {
  if (!isNativeApp()) return () => {};

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#020617' });
    }
  } catch {
    // StatusBar unavailable
  }

  try {
    await SplashScreen.hide();
  } catch {
    // SplashScreen unavailable
  }

  const listener = await App.addListener('backButton', ({ canGoBack }) => {
    if (onBackPress && onBackPress()) return;
    if (canGoBack) {
      window.history.back();
    } else {
      App.exitApp();
    }
  });

  return () => {
    listener.remove();
  };
}

export async function triggerLightHaptic(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // ignore on unsupported devices
  }
}

/**
 * Resolves GPS coordinates using native iOS/Android permissions when wrapped in Capacitor,
 * falling back to standard Web Geolocation API in browsers.
 */
export async function getCurrentCoords(): Promise<{ latitude: number; longitude: number }> {
  if (isNativeApp()) {
    const perms = await Geolocation.requestPermissions();
    if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
      throw new Error('Location permission denied');
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 8000,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    };
  }

  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    throw new Error('Geolocation not supported');
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

const PRAYER_NOTIF_IDS: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', number> = {
  fajr: 101,
  dhuhr: 102,
  asr: 103,
  maghrib: 104,
  isha: 105,
};

/**
 * Schedules daily offline local Azan reminders on iOS & Android via Capacitor LocalNotifications.
 * On web browsers, requests standard Notification permission if supported.
 */
export async function scheduleDailyPrayerNotifications(
  times: PrayerTimes,
  mosqueName: string,
  enabled: boolean
): Promise<{ granted: boolean; count: number; message: string }> {
  if (!isNativeApp()) {
    if (!enabled) {
      return { granted: true, count: 0, message: 'Prayer alerts disabled.' };
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const result = await Notification.requestPermission();
      return {
        granted: result === 'granted',
        count: result === 'granted' ? 5 : 0,
        message:
          result === 'granted'
            ? 'Browser alerts enabled for prayer times.'
            : 'Notification permission denied in browser.',
      };
    }
    return { granted: false, count: 0, message: 'Notifications are not supported here.' };
  }

  try {
    const existing = await LocalNotifications.getPending();
    if (existing.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: existing.notifications.map((n) => ({ id: n.id })),
      });
    }

    if (!enabled) {
      return { granted: true, count: 0, message: 'Daily Azan reminders paused.' };
    }

    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return { granted: false, count: 0, message: 'Please allow notifications in device settings.' };
    }

    const keys: { key: keyof typeof PRAYER_NOTIF_IDS; title: string }[] = [
      { key: 'fajr', title: 'Subah / Fajr Azan' },
      { key: 'dhuhr', title: 'Luhar / Dhuhr Azan' },
      { key: 'asr', title: 'Asr Azan' },
      { key: 'maghrib', title: 'Magrib / Maghrib Azan' },
      { key: 'isha', title: 'Isha Azan' },
    ];

    const notifications = keys
      .map(({ key, title }) => {
        const mins = parseTimeToMinutes(times[key]);
        if (mins === null) return null;
        return {
          id: PRAYER_NOTIF_IDS[key],
          title,
          body: `It is time for prayer at ${mosqueName}.`,
          schedule: {
            on: {
              hour: Math.floor(mins / 60),
              minute: mins % 60,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    await LocalNotifications.schedule({ notifications });
    return {
      granted: true,
      count: notifications.length,
      message: `Scheduled ${notifications.length} daily offline Azan reminders.`,
    };
  } catch (err) {
    console.warn('LocalNotifications scheduling failed:', err);
    return { granted: false, count: 0, message: 'Could not schedule notifications on this device.' };
  }
}
