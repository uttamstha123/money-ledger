import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR, formatMonthLabel, localizeDigits } from '../utils/format';

export default function AnalyticsPage({ refreshKey }) {
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits, reducedMotion } = useAppSettings();
  const hasAnimatedRef = useRef(false);

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [personId, setPersonId] = useState('all');
  const [people, setPeople] = useState([]);

  const [chartData, setChartData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/people')
      .then(({ data }) => setPeople(data.people || []))
      .catch(() => {});
  }, [refreshKey]);

  const fetchCharts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/dashboard/monthly', {
        params: { year, personId },
      });
      setChartData(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year, personId]);

  useEffect(() => {
    fetchCharts();
  }, [fetchCharts, refreshKey]);

  const fmtAmt = (val, showPlus = false) =>
    formatNPR(val, { showPlus, lang: language, useNepaliDigits });
  const fmtNum = (val) => localizeDigits(val, useNepaliDigits);

  const formatCompact = (val) => {
    const abs = Math.abs(val);
    let out = val;
    if (abs >= 100000) out = `${(val / 100000).toFixed(1)}L`;
    else if (abs >= 1000) out = `${(val / 1000).toFixed(0)}k`;
    return fmtNum(out);
  };

  const hasAnyActivity =
    chartData &&
    chartData.months.some((m) => m.borrow > 0 || m.paid > 0 || m.toBeReceived > 0 || m.received > 0);

  const shouldAnimateCharts = !reducedMotion && !hasAnimatedRef.current;

  useEffect(() => {
    if (hasAnyActivity && !hasAnimatedRef.current) {
      const timer = setTimeout(() => {
        hasAnimatedRef.current = true;
      }, 600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [hasAnyActivity]);

  const localizedMonths = (chartData?.months || []).map((m) => ({
    ...m,
    displayLabel: formatMonthLabel(m.month, { lang: language, calendarType }),
  }));

  const activeMonths =
    selectedMonth !== 'all'
      ? localizedMonths.filter((m) => String(m.month) === String(selectedMonth))
      : localizedMonths;

  const focusedMonthObj =
    selectedMonth !== 'all'
      ? localizedMonths.find((m) => String(m.month) === String(selectedMonth))
      : null;

  const tooltipStyle = {
    borderRadius: 12,
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-strong)',
    boxShadow: 'var(--shadow-card)',
    color: 'var(--text-primary)',
    fontSize: 'var(--fs-xs)',
  };

  return (
    <div>
      <div className="form-row" style={{ marginBottom: 10 }}>
        <select
          className="form-control"
          value={year}
          onChange={(e) => {
            setYear(Number(e.target.value));
            setSelectedMonth('all');
          }}
          aria-label={t('analytics.selectYearAria')}
        >
          {(chartData?.availableYears || [currentYear, currentYear - 1]).map((y) => (
            <option key={y} value={y}>
              {t('analytics.yearLabel', { year: fmtNum(y) })}
            </option>
          ))}
        </select>

        <select
          className="form-control"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          aria-label={t('analytics.selectMonthAria')}
        >
          <option value="all">{t('analytics.allMonths')}</option>
          {localizedMonths.map((m) => (
            <option key={m.month} value={String(m.month)}>
              {m.displayLabel} {fmtNum(year)}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <select
          className="form-control"
          value={personId}
          onChange={(e) => setPersonId(e.target.value)}
          aria-label={t('analytics.filterPersonAria')}
        >
          <option value="all">{t('analytics.allPeople')}</option>
          {people.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="app-card empty-state">
          <div style={{ fontWeight: 700, color: 'var(--error)' }}>{t('analytics.loadErrorTitle')}</div>
          <div style={{ fontSize: 'var(--fs-support)' }}>{error}</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={fetchCharts}>
            <RefreshCw size={15} /> {t('common.retry')}
          </button>
        </div>
      )}

      {loading && !chartData && (
        <div>
          <div className="summary-grid-2">
            <div className="skeleton" style={{ height: 74, borderRadius: 16 }} />
            <div className="skeleton" style={{ height: 74, borderRadius: 16 }} />
          </div>
          <div className="skeleton" style={{ height: 240, borderRadius: 16, marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 240, borderRadius: 16 }} />
        </div>
      )}

      {chartData && !hasAnyActivity && !loading && (
        <div className="app-card empty-state">
          <div className="empty-icon">
            <BarChart3 size={22} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            {t('analytics.emptyTitle', { year: fmtNum(year) })}
          </div>
          <div style={{ fontSize: 'var(--fs-support)' }}>
            {t('analytics.emptySubtitle', { year: fmtNum(year) })}
          </div>
        </div>
      )}

      {chartData && hasAnyActivity && (
        <>
          <div className="summary-grid-2">
            <div className="app-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {t('analytics.toReceiveReceived', {
                  label: focusedMonthObj ? focusedMonthObj.displayLabel : fmtNum(chartData.year),
                })}
              </div>
              <div className="num" style={{ fontSize: 'var(--fs-support)', fontWeight: 700, marginTop: 4 }}>
                <span style={{ color: 'var(--rec-text)' }}>
                  {fmtAmt(focusedMonthObj ? focusedMonthObj.toBeReceived : chartData.yearTotals.toBeReceived)}
                </span>
                {' / '}
                <span>
                  {fmtAmt(focusedMonthObj ? focusedMonthObj.received : chartData.yearTotals.received)}
                </span>
              </div>
            </div>
            <div className="app-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {t('analytics.borrowPaid', {
                  label: focusedMonthObj ? focusedMonthObj.displayLabel : fmtNum(chartData.year),
                })}
              </div>
              <div className="num" style={{ fontSize: 'var(--fs-support)', fontWeight: 700, marginTop: 4 }}>
                <span style={{ color: 'var(--owe-text)' }}>
                  {fmtAmt(focusedMonthObj ? focusedMonthObj.borrow : chartData.yearTotals.borrow)}
                </span>
                {' / '}
                <span style={{ color: 'var(--primary)' }}>
                  {fmtAmt(focusedMonthObj ? focusedMonthObj.paid : chartData.yearTotals.paid)}
                </span>
              </div>
            </div>
          </div>

          <div className="app-card" style={{ marginBottom: 12 }}>
            <h3 className="section-title" style={{ marginBottom: 12 }}>
              {t('analytics.borrowVsPaidTitle', { year: fmtNum(chartData.year) })}
            </h3>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={activeMonths} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="displayLabel" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value, name) => [fmtAmt(value), name]} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="borrow" name={t('statuses.Borrow')} fill="var(--owe-accent)" radius={[6, 6, 0, 0]} isAnimationActive={shouldAnimateCharts} animationDuration={480} />
                  <Bar dataKey="paid" name={t('statuses.Paid')} fill="var(--primary)" radius={[6, 6, 0, 0]} isAnimationActive={shouldAnimateCharts} animationDuration={480} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="app-card" style={{ marginBottom: 12 }}>
            <h3 className="section-title" style={{ marginBottom: 12 }}>
              {t('analytics.tbrVsReceivedTitle', { year: fmtNum(chartData.year) })}
            </h3>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={activeMonths} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="displayLabel" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value, name) => [fmtAmt(value), name]} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="toBeReceived" name={t('statuses.To Be Received')} fill="var(--warning-indicator)" radius={[6, 6, 0, 0]} isAnimationActive={shouldAnimateCharts} animationDuration={480} />
                  <Bar dataKey="received" name={t('statuses.Received')} fill="var(--rec-accent)" radius={[6, 6, 0, 0]} isAnimationActive={shouldAnimateCharts} animationDuration={480} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="app-card">
            <h3 className="section-title" style={{ marginBottom: 12 }}>
              {t('analytics.netTrendTitle', { year: fmtNum(chartData.year) })}
            </h3>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <LineChart data={localizedMonths} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="displayLabel" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [fmtAmt(value, true), t('analytics.netPositionLegend')]} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="netPositionEndOfMonth"
                    name={t('analytics.netPositionLegend')}
                    stroke="var(--rec-accent)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: 'var(--rec-accent)' }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={shouldAnimateCharts}
                    animationDuration={480}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
