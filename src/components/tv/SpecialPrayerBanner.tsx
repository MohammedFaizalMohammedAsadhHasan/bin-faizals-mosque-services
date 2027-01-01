'use client';

import React from 'react';
import { SpecialPrayerSchedule } from '@/lib/settings/settingsManager';

interface SpecialPrayerBannerProps {
  specialPrayers: SpecialPrayerSchedule;
}

export const SpecialPrayerBanner: React.FC<SpecialPrayerBannerProps> = ({ specialPrayers }) => {
  const activeItems = Object.entries(specialPrayers).filter(([_, item]) => item && item.enabled);

  if (activeItems.length === 0) return null;

  return (
    <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-3 items-stretch justify-between p-2 xl:p-3 rounded-2xl bg-slate-950/90 backdrop-blur-md border-2 border-sky-400/40 shadow-xl mb-0.5 text-white shrink-0">
      {activeItems.map(([key, item]) => (
        <div
          key={key}
          className="flex-1 min-w-0 w-full flex flex-col xs:flex-row items-start xs:items-center justify-between gap-2 sm:gap-3 px-3 py-1.5 xl:py-2 bg-gradient-to-r from-blue-950/80 via-slate-900/90 to-slate-900/80 rounded-xl border border-sky-400/40 overflow-hidden"
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 w-full flex-1">
            <span className="text-2xl shrink-0">🕌</span>
            <div className="min-w-0 flex-1">
              <span className="text-yellow-300 font-black text-sm sm:text-base tracking-wider uppercase block truncate">
                {item.title}
              </span>
              {item.notes && (
                <span className="text-xs sm:text-sm text-slate-100 font-medium block break-words leading-snug">
                  {item.notes}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono shrink-0">
            {item.khutbahTime && (
              <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-sky-400/40">
                <span className="text-sky-200 text-xs block uppercase font-sans font-bold">Khutbah</span>
                <span className="text-white font-black text-sm sm:text-base">{item.khutbahTime}</span>
              </div>
            )}
            {item.iqamahTime && (
              <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-emerald-400/50">
                <span className="text-emerald-200 text-xs block uppercase font-sans font-bold">Iqamah</span>
                <span className="text-yellow-300 font-black text-sm sm:text-base">{item.iqamahTime}</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
