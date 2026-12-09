import React, { useEffect, useState } from 'react';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR } from '../utils/format';

export default function AnimatedNumber({ value, showPlus = false, duration = 260 }) {
  const { language, useNepaliDigits } = useAppSettings();
  const target = Number(value || 0);
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplay(target);
      return undefined;
    }

    let rafId;
    const startVal = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (target - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return (
    <>
      {formatNPR(Math.round(display), {
        showPlus,
        lang: language,
        useNepaliDigits,
      })}
    </>
  );
}
