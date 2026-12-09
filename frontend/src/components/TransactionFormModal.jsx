import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react';
import Modal from './Modal';
import PersonAutocomplete from './PersonAutocomplete';
import StatusBadge from './StatusBadge';
import DateInput from './DateInput';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR, formatDate, toInputDate, localizeDigits } from '../utils/format';
import { compressImageToDataUrl } from '../utils/image';

const TYPE_OPTIONS = [
  { value: 'Borrow', helperKey: 'form.borrowHelper', tone: 'owe', Icon: ArrowUpRight },
  { value: 'Paid', helperKey: 'form.paidHelper', tone: 'paid', Icon: CheckCircle2 },
  { value: 'To Be Received', helperKey: 'form.tbrHelper', tone: 'rec', Icon: ArrowDownLeft },
  { value: 'Received', helperKey: 'form.receivedHelper', tone: 'rec', Icon: CheckCircle2 },
];

export default function TransactionFormModal({
  open,
  onClose,
  onSaved,
  initialTransaction = null,
  defaultPerson = null,
}) {
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits } = useAppSettings();
  const isEdit = Boolean(initialTransaction);

  const [name, setName] = useState('');
  const [personId, setPersonId] = useState(null);
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('To Be Received');
  const [date, setDate] = useState(toInputDate());
  const [settlementDate, setSettlementDate] = useState(toInputDate());
  const [remark, setRemark] = useState('');
  const [screenshot, setScreenshot] = useState('');
  const fileInputRef = useRef(null);

  const [personHistory, setPersonHistory] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [shake, setShake] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSettlementStatus = status === 'Paid' || status === 'Received';

  useEffect(() => {
    if (!open) return;
    setError('');
    setFieldErrors({});
    if (initialTransaction) {
      setName(initialTransaction.person?.name || '');
      setPersonId(initialTransaction.person?._id || initialTransaction.person || null);
      setPhone(initialTransaction.person?.phone || '');
      setAmount(String(initialTransaction.amount ?? ''));
      setStatus(initialTransaction.status || 'To Be Received');
      setDate(toInputDate(initialTransaction.date));
      setSettlementDate(toInputDate(initialTransaction.settlementDate || initialTransaction.date));
      setRemark(initialTransaction.remark || '');
      setScreenshot(initialTransaction.screenshot || '');
    } else if (defaultPerson) {
      setName(defaultPerson.name || '');
      setPersonId(defaultPerson._id || null);
      setPhone(defaultPerson.phone || '');
      setAmount('');
      setStatus('To Be Received');
      setDate(toInputDate());
      setSettlementDate(toInputDate());
      setRemark('');
      setScreenshot('');
    } else {
      setName('');
      setPersonId(null);
      setPhone('');
      setAmount('');
      setStatus('To Be Received');
      setDate(toInputDate());
      setSettlementDate(toInputDate());
      setRemark('');
      setScreenshot('');
      setPersonHistory(null);
    }
  }, [open, initialTransaction, defaultPerson]);

  useEffect(() => {
    if (!open || !personId) {
      setPersonHistory(null);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    api
      .get(`/people/${personId}`)
      .then(({ data }) => {
        if (active) setPersonHistory(data);
      })
      .catch(() => {
        if (active) setPersonHistory(null);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [open, personId]);

  const parsedPreviewAmount = Number(amount);
  const showAmountPreview = Number.isFinite(parsedPreviewAmount) && parsedPreviewAmount > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const nextErrors = {};
    const cleanedName = name.normalize('NFC').trim();
    if (!personId && !cleanedName) {
      nextErrors.name = t('form.personRequiredError');
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = t('form.amountInvalidError');
    }

    if (!date) {
      nextErrors.date = t('form.dateInvalidError');
    }

    if (isSettlementStatus && !settlementDate) {
      nextErrors.settlementDate = t('form.settlementDateInvalidError');
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setShake(true);
      setTimeout(() => setShake(false), 300);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(personId ? { personId } : { name: cleanedName, phone }),
        amount: parsedAmount,
        status,
        date,
        ...(isSettlementStatus ? { settlementDate } : {}),
        remark: remark.normalize('NFC').trim(),
        screenshot,
      };

      const { data } = isEdit
        ? await api.patch(`/transactions/${initialTransaction._id}`, payload)
        : await api.post('/transactions', payload);

      onSaved(data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? t('form.editTitle') : t('form.addTitle')}>
      <form onSubmit={handleSubmit} className={shake ? 'form-shake' : ''} noValidate>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="form-group">
          <label className="form-label">{t('form.personLabel')}</label>
          <PersonAutocomplete
            value={name}
            selectedPersonId={personId}
            onChangeName={(val) => {
              setName(val);
              setPersonId(null);
              setFieldErrors((p) => ({ ...p, name: undefined }));
            }}
            onSelectPerson={(p) => {
              setName(p.name);
              setPersonId(p._id);
              setPhone(p.phone || '');
              setFieldErrors((pErr) => ({ ...pErr, name: undefined }));
            }}
          />
          {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
        </div>

        {!personId && name.trim() !== '' && (
          <div className="form-group">
            <label className="form-label" htmlFor="tx-phone-input">
              {t('form.phoneOptional')}
            </label>
            <input
              id="tx-phone-input"
              type="tel"
              className="form-control"
              placeholder={t('form.phonePlaceholder')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        )}

        <div className="form-group">
          <label className="form-label">{t('form.typeLabel')}</label>
          <div className="type-grid">
            {TYPE_OPTIONS.map((opt) => {
              const Icon = opt.Icon;
              const isActive = status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`type-option ${opt.tone} ${isActive ? 'active' : ''}`}
                  onClick={() => setStatus(opt.value)}
                >
                  <Icon
                    size={16}
                    style={{
                      marginTop: 2,
                      flexShrink: 0,
                      color:
                        opt.tone === 'owe'
                          ? 'var(--owe-text)'
                          : opt.tone === 'paid'
                          ? 'var(--primary)'
                          : 'var(--rec-text)',
                    }}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="type-option-title">{t(`statuses.${opt.value}`)}</div>
                    <div className="type-option-sub">{t(opt.helperKey)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="form-label" htmlFor="tx-amount-input">
              {t('form.amountLabel')}
            </label>
            {showAmountPreview && (
              <span className="num" style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--primary)' }}>
                {formatNPR(parsedPreviewAmount, { lang: language, useNepaliDigits })}
              </span>
            )}
          </div>
          <div className="amount-input-wrap">
            <span className="amount-prefix">{t('form.currencyPrefix')}</span>
            <input
              id="tx-amount-input"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              className="amount-input num"
              placeholder="0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setFieldErrors((p) => ({ ...p, amount: undefined }));
              }}
              required
            />
          </div>
          {fieldErrors.amount && <span className="field-error">{fieldErrors.amount}</span>}
        </div>

        <div className={isSettlementStatus ? 'form-row' : 'form-group'}>
          <div className="form-group" style={{ marginBottom: isSettlementStatus ? 14 : 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" htmlFor="tx-date-input">
                {t('form.dateLabel')}
              </label>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {formatDate(date, { lang: language, calendarType, useNepaliDigits })}
              </span>
            </div>
            <DateInput
              id="tx-date-input"
              value={date}
              onChange={(val) => {
                setDate(val);
                setFieldErrors((p) => ({ ...p, date: undefined }));
              }}
              required
            />
            {fieldErrors.date && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--error)' }}>{fieldErrors.date}</span>
            )}
          </div>

          {isSettlementStatus && (
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label" htmlFor="tx-settle-date">
                  {t('form.settlementDateLabel')}
                </label>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                  {formatDate(settlementDate, { lang: language, calendarType, useNepaliDigits })}
                </span>
              </div>
              <DateInput
                id="tx-settle-date"
                value={settlementDate}
                onChange={(val) => {
                  setSettlementDate(val);
                  setFieldErrors((p) => ({ ...p, settlementDate: undefined }));
                }}
                required
              />
              {fieldErrors.settlementDate && (
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--error)' }}>
                  {fieldErrors.settlementDate}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="form-label" htmlFor="tx-remark-input">
              {t('form.remarkLabel')}
            </label>
            <span className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {localizeDigits(`${remark.length}/300`, useNepaliDigits)}
            </span>
          </div>
          <textarea
            id="tx-remark-input"
            rows={2}
            className="form-control"
            style={{ minHeight: 68, resize: 'vertical' }}
            placeholder={t('form.remarkPlaceholder')}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            maxLength={300}
          />
        </div>

        {/* Optional Screenshot Upload */}
        <div className="form-group">
          <label className="form-label">{t('form.screenshotLabel')}</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const compressed = await compressImageToDataUrl(file);
                setScreenshot(compressed);
                setError('');
              } catch {
                setError(t('form.screenshotError'));
              }
              e.target.value = '';
            }}
          />

          {screenshot ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: 8,
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-secondary)',
              }}
            >
              <img
                src={screenshot}
                alt={t('transactions.screenshotTitle')}
                style={{
                  width: 56,
                  height: 56,
                  objectFit: 'cover',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setScreenshot('')}
                style={{ color: 'var(--error)' }}
              >
                <Trash2 size={14} />
                {t('form.removeScreenshot')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={18} />
              {t('form.attachScreenshot')}
            </button>
          )}
        </div>

        {personId && (
          <div
            style={{
              background: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-md)',
              padding: 12,
              marginBottom: 8,
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)', marginBottom: 8 }}>
              {t('form.personSummaryTitle', { name })}
            </div>
            {loadingHistory ? (
              <div className="skeleton" style={{ height: 42 }} />
            ) : personHistory ? (
              <>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 8,
                    marginBottom: 8,
                    fontSize: 'var(--fs-xs)',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>{t('form.iOwe')}</span>
                    <div className="num" style={{ fontWeight: 700, color: 'var(--owe-text)' }}>
                      {formatNPR(personHistory.summary.pendingToPay, { lang: language, useNepaliDigits })}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>{t('form.owedToMe')}</span>
                    <div className="num" style={{ fontWeight: 700, color: 'var(--rec-text)' }}>
                      {formatNPR(personHistory.summary.pendingToReceive, { lang: language, useNepaliDigits })}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>{t('form.net')}</span>
                    <div
                      className="num"
                      style={{
                        fontWeight: 700,
                        color:
                          personHistory.summary.netPosition > 0
                            ? 'var(--rec-text)'
                            : personHistory.summary.netPosition < 0
                            ? 'var(--owe-text)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {formatNPR(personHistory.summary.netPosition, {
                        showPlus: true,
                        lang: language,
                        useNepaliDigits,
                      })}
                    </div>
                  </div>
                </div>
                {personHistory.transactions.slice(0, 2).map((tx) => (
                  <div
                    key={tx._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 'var(--fs-xs)',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      padding: '6px 10px',
                      borderRadius: 'var(--radius-sm)',
                      marginTop: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <StatusBadge status={tx.status} settlementState={tx.settlementState} showSettlement={false} />
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {formatDate(tx.date, { lang: language, calendarType, useNepaliDigits })}
                      </span>
                    </div>
                    <span className="num" style={{ fontWeight: 700 }}>
                      {formatNPR(tx.amount, { lang: language, useNepaliDigits })}
                    </span>
                  </div>
                ))}
              </>
            ) : null}
          </div>
        )}

        <div className="sticky-sheet-footer">
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? <span className="btn-spinner" aria-label={t('form.saving')} /> : isEdit ? t('form.update') : t('form.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
