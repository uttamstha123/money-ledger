import React, { useEffect, useState, useRef } from 'react';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR } from '../utils/format';

export default function AnimatedNumber({ value, showPlus = false, duration = 260 }) {
  const { language, useNepaliDigits, reducedMotion } = useAppSettings();
  const target = Number(value || 0);
  const [display, setDisplay] = useState(target);
  const prevTargetRef = useRef(null);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(target);
      prevTargetRef.current = target;
      return undefined;
    }

    // Only animate on initial mount or when value actually changes
    if (prevTargetRef.current === target) {
      return undefined;
    }

    const startVal = prevTargetRef.current === null ? 0 : prevTargetRef.current;
    prevTargetRef.current = target;

    let rafId;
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
  }, [target, duration, reducedMotion]);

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
