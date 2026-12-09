import React from 'react';
import NepaliDate from 'nepali-date-converter';
import { useAppSettings } from '../context/SettingsContext';
import { getBSMonthList, localizeDigits } from '../utils/format';

/**
 * Renders a standard AD <input type="date"> in AD mode,
 * or a BS Year/Month/Day picker in BS mode while always emitting ISO AD YYYY-MM-DD.
 */
export default function DateInput({ id, value, onChange, required = false }) {
  const { language, calendarType, useNepaliDigits } = useAppSettings();

  if (calendarType !== 'BS') {
    return (
      <input
        id={id}
        type="date"
        className="form-control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
    );
  }

  // Convert current ISO YYYY-MM-DD to BS year/month/day
  let bsObj;
  try {
    const adDate = value ? new Date(`${value}T12:00:00`) : new Date();
    bsObj = new NepaliDate(Number.isNaN(adDate.getTime()) ? new Date() : adDate);
  } catch {
    bsObj = new NepaliDate();
  }

  const bsYear = bsObj.getYear();
  const bsMonth = bsObj.getMonth(); // 0-11
  const bsDay = bsObj.getDate(); // 1-32

  const months = getBSMonthList(language);
  const years = Array.from({ length: 21 }, (_, idx) => 2075 + idx); // 2075..2095 BS
  const days = Array.from({ length: 32 }, (_, idx) => idx + 1);

  const emitBSChange = (nextY, nextM, nextD) => {
    let day = nextD;
    // Clamp day if selected month has fewer days (e.g., 29/30/31)
    while (day >= 28) {
      try {
        const converted = new NepaliDate(nextY, nextM, day).toJsDate();
        const yyyy = converted.getFullYear();
        const mm = String(converted.getMonth() + 1).padStart(2, '0');
        const dd = String(converted.getDate()).padStart(2, '0');
        onChange(`${yyyy}-${mm}-${dd}`);
        return;
      } catch {
        day -= 1;
      }
    }
  };

  return (
    <div id={id} style={{ display: 'grid', gridTemplateColumns: '1.1fr 1.3fr 0.85fr', gap: 6 }}>
      <select
        className="form-control num"
        style={{ padding: '8px 6px', fontSize: '0.84rem' }}
        value={bsYear}
        onChange={(e) => emitBSChange(Number(e.target.value), bsMonth, bsDay)}
        aria-label="BS Year"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {localizeDigits(y, useNepaliDigits)}
          </option>
        ))}
      </select>

      <select
        className="form-control"
        style={{ padding: '8px 6px', fontSize: '0.84rem' }}
        value={bsMonth}
        onChange={(e) => emitBSChange(bsYear, Number(e.target.value), bsDay)}
        aria-label="BS Month"
      >
        {months.map((m, idx) => (
          <option key={m} value={idx}>
            {m}
          </option>
        ))}
      </select>

      <select
        className="form-control num"
        style={{ padding: '8px 6px', fontSize: '0.84rem' }}
        value={bsDay}
        onChange={(e) => emitBSChange(bsYear, bsMonth, Number(e.target.value))}
        aria-label="BS Day"
      >
        {days.map((d) => (
          <option key={d} value={d}>
            {localizeDigits(d, useNepaliDigits)}
          </option>
        ))}
      </select>
    </div>
  );
}
