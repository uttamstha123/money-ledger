import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal';
import DateInput from './DateInput';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR, formatDate, toInputDate, localizeDigits } from '../utils/format';

export default function RepayModal({ open, onClose, transaction, onRepaid }) {
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits } = useAppSettings();

  const [amount, setAmount] = useState('');
  const [settlementDate, setSettlementDate] = useState(toInputDate());
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const remaining = transaction?.remainingAmount ?? transaction?.amount ?? 0;
  const isBorrow = transaction?.status === 'Borrow';
  const submitLabel = isBorrow ? t('settle.submitPaid') : t('settle.submitReceived');

  useEffect(() => {
    if (!open || !transaction) return;
    setAmount(String(remaining));
    setSettlementDate(toInputDate());
    setRemark('');
    setError('');
  }, [open, transaction, remaining]);

  const setPercent = (pct) => {
    const val = Math.round(remaining * pct * 100) / 100;
    setAmount(String(val));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t('form.amountInvalidError'));
      return;
    }
    if (parsed > remaining + 0.001) {
      setError(
        t('settle.exceedsError', {
          amount: formatNPR(remaining, { lang: language, useNepaliDigits }),
        })
      );
      return;
    }
    if (!settlementDate) {
      setError(t('form.settlementDateInvalidError'));
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post(`/transactions/${transaction._id}/settle`, {
        amount: parsed,
        settlementDate,
        remark: remark.normalize('NFC').trim(),
      });
      onRepaid(data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!transaction) return null;

  const parsedPreview = Number(amount);

  return (
    <Modal open={open} onClose={onClose} title={t('settle.title')}>
      <div
        className="app-card"
        style={{
          background: 'var(--bg-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-name)' }}>{transaction.person?.name}</div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
            {t(`statuses.${transaction.status}`)} ·{' '}
            {formatDate(transaction.date, { lang: language, calendarType, useNepaliDigits })}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
            {t('settle.remaining')}
          </div>
          <strong className="num">
            {formatNPR(remaining, { lang: language, useNepaliDigits })}
          </strong>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="form-label" htmlFor="settle-amount-input">
              {t('settle.amountLabel')}
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { label: localizeDigits('25%', useNepaliDigits), pct: 0.25 },
                { label: localizeDigits('50%', useNepaliDigits), pct: 0.5 },
                { label: t('settle.full'), pct: 1 },
              ].map((opt) => (
                <button
                  key={opt.pct}
                  type="button"
                  className="chip"
                  style={{ minHeight: 28, padding: '2px 10px', fontSize: 'var(--fs-xs)' }}
                  onClick={() => setPercent(opt.pct)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="amount-input-wrap">
            <span className="amount-prefix">{t('form.currencyPrefix')}</span>
            <input
              id="settle-amount-input"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={remaining}
              className="amount-input num"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              required
            />
          </div>
          {Number.isFinite(parsedPreview) && parsedPreview > 0 && (
            <span className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {t('settle.payingPreview', {
                paying: formatNPR(parsedPreview, { lang: language, useNepaliDigits }),
                remaining: formatNPR(Math.max(0, remaining - parsedPreview), {
                  lang: language,
                  useNepaliDigits,
                }),
              })}
            </span>
          )}
        </div>

        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="form-label" htmlFor="settle-date-input">
              {t('settle.settlementDateLabel')}
            </label>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {formatDate(settlementDate, { lang: language, calendarType, useNepaliDigits })}
            </span>
          </div>
          <DateInput id="settle-date-input" value={settlementDate} onChange={setSettlementDate} required />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="settle-remark-input">
            {t('settle.noteLabel')}
          </label>
          <input
            id="settle-remark-input"
            type="text"
            className="form-control"
            placeholder={t('settle.notePlaceholder')}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
          />
        </div>

        <div className="sticky-sheet-footer">
          <button
            type="submit"
            className={`btn ${isBorrow ? 'btn-primary' : 'btn-success'}`}
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? <span className="btn-spinner" aria-label={t('settle.recording')} /> : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
