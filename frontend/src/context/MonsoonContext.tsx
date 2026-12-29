import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type WeatherMode = 'clear' | 'cloudy' | 'light_rain' | 'heavy_rain' | 'monsoon';

interface MonsoonContextValue {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  mode: WeatherMode;
  setMode: (mode: WeatherMode) => void;
  reducedMotion: boolean;
}

const STORAGE_MODE_KEY = 'jalsetu_weather_mode';
const STORAGE_ENABLED_KEY = 'jalsetu_rain_enabled';
const VALID_MODES: WeatherMode[] = ['clear', 'cloudy', 'light_rain', 'heavy_rain', 'monsoon'];

const MonsoonContext = createContext<MonsoonContextValue | null>(null);

export const MonsoonProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [mode, setModeState] = useState<WeatherMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MODE_KEY) as WeatherMode | null;
      if (saved && VALID_MODES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'monsoon';
  });

  const [enabled, setEnabledState] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    try {
      const saved = localStorage.getItem(STORAGE_ENABLED_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore
    }
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) setEnabledState(false);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const setMode = useCallback((next: WeatherMode) => {
    setModeState(next);
    try {
      localStorage.setItem(STORAGE_MODE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(next));
    } catch {
      // ignore
    }
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabled(!enabled);
  }, [enabled, setEnabled]);

  const value = useMemo<MonsoonContextValue>(
    () => ({ enabled, setEnabled, toggleEnabled, mode, setMode, reducedMotion }),
    [enabled, setEnabled, toggleEnabled, mode, setMode, reducedMotion],
  );

  return <MonsoonContext.Provider value={value}>{children}</MonsoonContext.Provider>;
};

export function useMonsoon(): MonsoonContextValue {
  const ctx = useContext(MonsoonContext);
  if (!ctx) throw new Error('useMonsoon must be used within MonsoonProvider');
  return ctx;
}
