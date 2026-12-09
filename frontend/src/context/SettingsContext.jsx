import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from './AuthContext';
import { loadAndSetLanguage, detectInitialLanguage } from '../i18n';

const SettingsContext = createContext(null);

const DIGITS_OVERRIDE_KEY = 'hisab_nepali_digits';
const CALENDAR_KEY = 'hisab_calendar';
const REDUCE_MOTION_KEY = 'hisab_reduce_motion';
const HAPTICS_KEY = 'hisab_haptics';

function detectLowEndDevice() {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency;
  const mem = navigator.deviceMemory;
  return (typeof cores === 'number' && cores <= 4) || (typeof mem === 'number' && mem <= 2);
}

function getSystemReducedMotion() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SettingsProvider({ children }) {
  const { user, updateSettings: syncUserSettings } = useAuth();
  const { i18n } = useTranslation();

  const [language, setLanguageState] = useState(() => detectInitialLanguage());
  const [digitsOverride, setDigitsOverride] = useState(() => {
    const saved = localStorage.getItem(DIGITS_OVERRIDE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    return null;
  });
  const [calendarType, setCalendarState] = useState(() => {
    const saved = localStorage.getItem(CALENDAR_KEY);
    return saved === 'BS' ? 'BS' : 'AD';
  });

  const [reduceMotionPref, setReduceMotionPref] = useState(() => {
    const saved = localStorage.getItem(REDUCE_MOTION_KEY);
    return saved === 'true' ? true : saved === 'false' ? false : null;
  });
  const [systemReducedMotion, setSystemReducedMotion] = useState(getSystemReducedMotion);
  const [hapticsEnabled, setHapticsEnabledState] = useState(() => {
    const saved = localStorage.getItem(HAPTICS_KEY);
    return saved === 'false' ? false : true;
  });

  const isLowEndDevice = detectLowEndDevice();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e) => setSystemReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const reducedMotion =
    reduceMotionPref !== null ? reduceMotionPref : systemReducedMotion || isLowEndDevice;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-motion', reducedMotion ? 'reduced' : 'full');
    }
  }, [reducedMotion]);

  // Hydrate preferences from authenticated user profile when available
  useEffect(() => {
    if (!user) return;
    if (user.language === 'en' || user.language === 'ne') {
      setLanguageState(user.language);
      loadAndSetLanguage(user.language);
    }
    if (user.useNepaliDigits === true || user.useNepaliDigits === false || user.useNepaliDigits === null) {
      setDigitsOverride(user.useNepaliDigits);
      if (user.useNepaliDigits === null) {
        localStorage.removeItem(DIGITS_OVERRIDE_KEY);
      } else {
        localStorage.setItem(DIGITS_OVERRIDE_KEY, String(user.useNepaliDigits));
      }
    }
    if (user.calendarType === 'AD' || user.calendarType === 'BS') {
      setCalendarState(user.calendarType);
      localStorage.setItem(CALENDAR_KEY, user.calendarType);
    }
  }, [user?.id]);

  const effectiveLang = i18n.language === 'ne' ? 'ne' : i18n.language === 'pseudo' ? 'pseudo' : 'en';
  const useNepaliDigits = digitsOverride !== null ? digitsOverride : effectiveLang === 'ne';

  const setLanguage = useCallback(
    async (lng) => {
      setLanguageState(lng);
      await loadAndSetLanguage(lng);
      if (user && (lng === 'en' || lng === 'ne')) {
        try {
          await syncUserSettings({ language: lng });
        } catch {
          // Local preference remains applied even if offline
        }
      }
    },
    [user, syncUserSettings]
  );

  const setNepaliDigits = useCallback(
    async (val) => {
      setDigitsOverride(val);
      if (val === null) {
        localStorage.removeItem(DIGITS_OVERRIDE_KEY);
      } else {
        localStorage.setItem(DIGITS_OVERRIDE_KEY, String(val));
      }
      if (user) {
        try {
          await syncUserSettings({ useNepaliDigits: val });
        } catch {
          // ignore
        }
      }
    },
    [user, syncUserSettings]
  );

  const setCalendarType = useCallback(
    async (cal) => {
      const next = cal === 'BS' ? 'BS' : 'AD';
      setCalendarState(next);
      localStorage.setItem(CALENDAR_KEY, next);
      if (user) {
        try {
          await syncUserSettings({ calendarType: next });
        } catch {
          // ignore
        }
      }
    },
    [user, syncUserSettings]
  );

  const setReduceAnimations = useCallback((val) => {
    setReduceMotionPref(val);
    if (val === null) {
      localStorage.removeItem(REDUCE_MOTION_KEY);
    } else {
      localStorage.setItem(REDUCE_MOTION_KEY, String(val));
    }
  }, []);

  const setHapticsEnabled = useCallback((val) => {
    const next = Boolean(val);
    setHapticsEnabledState(next);
    localStorage.setItem(HAPTICS_KEY, String(next));
  }, []);

  const triggerHaptic = useCallback(
    (ms = 10) => {
      if (!hapticsEnabled || reducedMotion) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    },
    [hapticsEnabled, reducedMotion]
  );

  return (
    <SettingsContext.Provider
      value={{
        language: effectiveLang,
        rawLanguage: language,
        useNepaliDigits,
        digitsOverride,
        calendarType,
        reducedMotion,
        reduceMotionPref,
        isLowEndDevice,
        hapticsEnabled,
        setLanguage,
        setNepaliDigits,
        setCalendarType,
        setReduceAnimations,
        setHapticsEnabled,
        triggerHaptic,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useAppSettings must be used inside SettingsProvider');
  return ctx;
}
