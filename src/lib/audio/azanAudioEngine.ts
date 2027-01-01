'use client';

let currentAudioInstance: HTMLAudioElement | null = null;
let audioContextInstance: AudioContext | null = null;
let isAudioGloballyUnlocked = false;

const ALERT_STORAGE_KEY = 'bin_faizal_triggered_alerts_v1';

// Set to track events that have already triggered today (format: "prayerKey-eventType-YYYY-MM-DD")
const triggeredPrayerEvents = new Set<string>();
let alertsHydrated = false;

function hydrateTriggeredAlerts(): void {
  if (alertsHydrated || typeof window === 'undefined') return;
  alertsHydrated = true;
  try {
    const raw = localStorage.getItem(ALERT_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string') triggeredPrayerEvents.add(item);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistTriggeredAlerts(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(Array.from(triggeredPrayerEvents)));
  } catch {
    // ignore storage errors
  }
}

/**
 * Returns true if audio context has been successfully unlocked via user gesture
 */
export function isAudioUnlocked(): boolean {
  return isAudioGloballyUnlocked;
}

/**
 * Unlocks the Web Audio API context and warm-ups HTML5 audio so automated alerts can play seamlessly
 */
export async function unlockAudioContext(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      if (!audioContextInstance) {
        audioContextInstance = new AudioContextClass();
      }
      if (audioContextInstance.state === 'suspended') {
        await audioContextInstance.resume();
      }
    }
    isAudioGloballyUnlocked = true;
    return true;
  } catch (err) {
    console.warn('Audio unlock warning:', err);
    return false;
  }
}

// Auto-register window interaction listeners on client initialization
if (typeof window !== 'undefined') {
  const handleInteraction = () => {
    unlockAudioContext().then(() => {
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
    });
  };
  window.addEventListener('click', handleInteraction, { once: true });
  window.addEventListener('keydown', handleInteraction, { once: true });
  window.addEventListener('touchstart', handleInteraction, { once: true });
}

/**
 * Checks if a specific prayer voice alert has already been played today
 */
export function hasPrayerAlertTriggered(eventId: string): boolean {
  hydrateTriggeredAlerts();
  return triggeredPrayerEvents.has(eventId);
}

/**
 * Marks a prayer voice alert as played for today
 */
export function markPrayerAlertTriggered(eventId: string): void {
  hydrateTriggeredAlerts();
  triggeredPrayerEvents.add(eventId);
  persistTriggeredAlerts();
}

/**
 * Clears old triggers (called at midnight)
 */
export function clearOldPrayerAlerts(currentDateStr: string): void {
  hydrateTriggeredAlerts();
  let changed = false;
  for (const key of Array.from(triggeredPrayerEvents)) {
    if (!key.endsWith(currentDateStr)) {
      triggeredPrayerEvents.delete(key);
      changed = true;
    }
  }
  if (changed) persistTriggeredAlerts();
}

/**
 * Generates an audible Islamic tone chime fallback using Web Audio API if MP3 playback fails
 */
export function playChimeFallback(volume: number = 1.0): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = audioContextInstance || new AudioCtx();
    if (ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(Math.max(0.1, Math.min(1.0, volume)) * 0.4, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    gainNode.connect(ctx.destination);

    // Harmonic chord for prayer notification
    [523.25, 659.25, 783.99].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(gainNode);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  } catch (e) {
    console.warn('Fallback chime issue:', e);
  }
}

function playManagedAudio(
  audioUrl: string,
  fallbackUrl: string,
  volume: number = 1.0,
  label: string,
  onEnded?: () => void
): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;

  try {
    stopAzanAudio();

    const resolvedUrl = audioUrl && audioUrl.trim() !== '' ? audioUrl : fallbackUrl;
    const audio = new Audio(resolvedUrl);
    audio.volume = Math.max(0, Math.min(1, volume));

    audio.onended = () => {
      currentAudioInstance = null;
      if (onEnded) onEnded();
    };

    audio.onerror = (e) => {
      console.warn(`${label} audio playback issue, triggering tone chime:`, e);
      playChimeFallback(volume);
      currentAudioInstance = null;
      if (onEnded) onEnded();
    };

    audio
      .play()
      .then(() => {
        isAudioGloballyUnlocked = true;
      })
      .catch((err: unknown) => {
        const errName = (err as { name?: string })?.name;
        if (errName === 'NotAllowedError') {
          isAudioGloballyUnlocked = false;
          console.warn(`${label} autoplay blocked by browser policy — awaiting user gesture.`);
          if (onEnded) onEnded();
          return;
        }
        console.warn(`Network/decode error on ${label} audio:`, err);
        playChimeFallback(volume);
        if (onEnded) onEnded();
      });

    currentAudioInstance = audio;
    return audio;
  } catch (err) {
    console.error(`Failed to trigger ${label} audio:`, err);
    playChimeFallback(volume);
    return null;
  }
}

/**
 * Plays Azan voice alert audio
 */
export function playAzanAudio(
  audioUrl: string = '/audio/azan-madina.mp3',
  volume: number = 1.0,
  onEnded?: () => void
): HTMLAudioElement | null {
  return playManagedAudio(audioUrl, '/audio/azan-madina.mp3', volume, 'Azan', onEnded);
}

/**
 * Plays Iqamah voice alert audio
 */
export function playIqamahAudio(
  audioUrl: string = '/audio/iqamah-alert.mp3',
  volume: number = 1.0,
  onEnded?: () => void
): HTMLAudioElement | null {
  return playManagedAudio(audioUrl, '/audio/iqamah-alert.mp3', volume, 'Iqamah', onEnded);
}

/**
 * Stops any currently playing Azan or Iqamah audio
 */
export function stopAzanAudio(): void {
  if (currentAudioInstance) {
    currentAudioInstance.pause();
    currentAudioInstance.currentTime = 0;
    currentAudioInstance = null;
  }
}
