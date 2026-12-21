'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { calculateQiblaBearing } from '@/lib/prayer/prayerEngine';

interface QiblaCompassProps {
  defaultLat?: number;
  defaultLng?: number;
  defaultCity?: string;
}

export const QiblaCompass: React.FC<QiblaCompassProps> = ({
  defaultLat = 8.0333,
  defaultLng = 80.0167,
  defaultCity = 'Puttalam',
}) => {
  const [bearing, setBearing] = useState<number>(() => calculateQiblaBearing(defaultLat, defaultLng));
  const [cityLabel, setCityLabel] = useState<string>(defaultCity);
  const [userHeading, setUserHeading] = useState<number>(0);
  const [compassActive, setCompassActive] = useState<boolean>(false);
  const [locating, setLocating] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  useEffect(() => {
    setBearing(calculateQiblaBearing(defaultLat, defaultLng));
    setCityLabel(defaultCity);
  }, [defaultLat, defaultLng, defaultCity]);

  useEffect(() => {
    if (!compassActive || typeof window === 'undefined') return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const webkitHeading = (event as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setUserHeading(webkitHeading);
      } else if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        setUserHeading((360 - event.alpha) % 360);
      }
    };

    window.addEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleOrientation as EventListener, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleOrientation as EventListener, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [compassActive]);

  const handleUseMyLocation = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setStatusMsg('Location not supported on this browser.');
      return;
    }
    setLocating(true);
    setStatusMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextBearing = calculateQiblaBearing(pos.coords.latitude, pos.coords.longitude);
        setBearing(nextBearing);
        setCityLabel(`${pos.coords.latitude.toFixed(2)}°N, ${pos.coords.longitude.toFixed(2)}°E`);
        setLocating(false);
        setStatusMsg('Qibla updated for your current location.');
      },
      () => {
        setLocating(false);
        setStatusMsg('Location permission denied — showing mosque default.');
      },
      { timeout: 6000, enableHighAccuracy: true }
    );
  }, []);

  const handleEnableCompass = async () => {
    if (compassActive) {
      setCompassActive(false);
      setStatusMsg('');
      return;
    }
    try {
      const DOE = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DOE?.requestPermission === 'function') {
        const permission = await DOE.requestPermission();
        if (permission !== 'granted') {
          setStatusMsg('Compass sensor permission denied.');
          return;
        }
      }
      setCompassActive(true);
      setStatusMsg('Live compass enabled — turn your phone slowly.');
    } catch {
      setStatusMsg('Compass sensor unavailable on this device.');
    }
  };

  const qiblaRelativeAngle = (bearing - userHeading + 360) % 360;
  const isAligned = qiblaRelativeAngle < 8 || qiblaRelativeAngle > 352;

  return (
    <div className="glass-card-emerald p-5 sm:p-6 rounded-3xl text-center w-full flex flex-col items-center justify-between shadow-2xl border border-emerald-500/30">
      <div className="w-full flex items-start justify-between gap-2 mb-2">
        <div className="text-left">
          <h2 className="text-base sm:text-lg font-black text-emerald-200 tracking-wide uppercase">
            🧭 Qibla Direction
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-300/90">
            {cityLabel} • {bearing.toFixed(1)}° from North
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 border ${
            isAligned
              ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100'
              : 'bg-slate-900/80 border-slate-700 text-slate-300'
          }`}
        >
          {isAligned ? 'Aligned ✓' : `${Math.round(qiblaRelativeAngle)}°`}
        </span>
      </div>

      {/* Compass Dial */}
      <div
        className={`relative w-40 h-40 sm:w-48 sm:h-48 rounded-full border-4 flex items-center justify-center bg-slate-950/90 shadow-2xl my-3 shrink-0 transition-colors ${
          isAligned ? 'border-emerald-400 shadow-emerald-500/30' : 'border-sky-400/50'
        }`}
      >
        <div className="absolute inset-3 rounded-full border border-dashed border-slate-700/80 pointer-events-none" />
        <div className="absolute top-2 text-sky-300 font-black text-xs">N</div>
        <div className="absolute right-2.5 text-slate-400 font-bold text-xs">E</div>
        <div className="absolute bottom-2 text-slate-400 font-bold text-xs">S</div>
        <div className="absolute left-2.5 text-slate-400 font-bold text-xs">W</div>

        {/* Center dot */}
        <div className="w-3 h-3 rounded-full bg-white/90 shadow z-10" />

        {/* Qibla Needle */}
        <div
          className="w-full h-full absolute inset-0 flex items-center justify-center transition-transform duration-300 ease-out"
          style={{ transform: `rotate(${qiblaRelativeAngle}deg)` }}
        >
          <div className="flex flex-col items-center -translate-y-8 sm:-translate-y-10">
            <div
              className={`w-4 h-4 rotate-45 rounded-sm shadow-lg mb-1 transition-colors ${
                isAligned ? 'bg-emerald-400 shadow-emerald-400/80' : 'bg-sky-400 shadow-sky-400/80'
              }`}
            />
            <span className="text-[10px] text-white font-black tracking-widest bg-slate-950/95 px-2 py-0.5 rounded border border-sky-400/40">
              KAABA
            </span>
          </div>
        </div>
      </div>

      {/* Simple Controls */}
      <div className="w-full space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating}
            className="px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-bold text-xs transition-all min-h-[40px]"
          >
            {locating ? 'Locating…' : '📍 My Location'}
          </button>
          <button
            type="button"
            onClick={handleEnableCompass}
            className={`px-3 py-2 rounded-xl font-bold text-xs transition-all min-h-[40px] border ${
              compassActive
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-blue-600 hover:bg-blue-500 border-sky-400/40 text-white'
            }`}
          >
            {compassActive ? '✓ Live On' : '📱 Live Compass'}
          </button>
        </div>

        {/* Manual Rotation Slider for Desktop */}
        {!compassActive && (
          <div className="flex items-center gap-2 text-[10px] text-slate-300">
            <span className="shrink-0 font-bold">Rotate:</span>
            <input
              type="range"
              min="0"
              max="359"
              value={Math.round(userHeading)}
              onChange={(e) => setUserHeading(Number(e.target.value))}
              className="flex-1 accent-sky-400 cursor-pointer"
              aria-label="Simulate heading angle"
            />
            <span className="w-9 text-right font-mono font-bold text-sky-300">{Math.round(userHeading)}°</span>
          </div>
        )}

        {statusMsg && (
          <p className="text-[11px] text-emerald-200/90 font-medium leading-tight">{statusMsg}</p>
        )}
      </div>
    </div>
  );
};
