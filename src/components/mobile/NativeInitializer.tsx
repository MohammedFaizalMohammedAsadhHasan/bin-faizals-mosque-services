'use client';

import { useEffect } from 'react';
import { initNativeShell } from '@/lib/mobile/nativeBridge';

export const NativeInitializer: React.FC = () => {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    initNativeShell().then((fn) => {
      cleanup = fn;
    });
    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  return null;
};
