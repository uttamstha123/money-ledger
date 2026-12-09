import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Edit2, Trash2, MoreVertical, Image as ImageIcon } from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR, formatDate, localizeDigits } from '../utils/format';

export default function SwipeableTransactionCard({
  tx,
  showPersonLink = true,
  settlementHistory = [],
  staggerIndex = -1,
  onRepay,
  onEdit,
  onDelete,
}) {
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits, reducedMotion, triggerHaptic } = useAppSettings();

  const [offsetX, setOffsetX] = useState(0);
  const [longPressing, setLongPressing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [screenshotOpen, setScreenshotOpen] = useState(false);

  const startXRef = useRef(0);
  const draggingRef = useRef(false);
  const longPressTimerRef = useRef(null);

  const isPendingType = tx.status === 'Borrow' || tx.status === 'To Be Received';
  const canSettle = isPendingType && (tx.remainingAmount ?? tx.amount) > 0;
  const settleShortLabel =
    tx.status === 'Borrow' ? t('transactions.payShort') : t('transactions.receiveShort');
  const maxReveal = canSettle ? -204 : -136;

  const isPartial = isPendingType && tx.settledAmount > 0 && tx.remainingAmount > 0;
  const settledPercent = isPartial
    ? Math.min(100, Math.round((tx.settledAmount / tx.amount) * 100))
    : 0;

  const clearLongPress = () => {
    setLongPressing(false);
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('button, a')) return;
    startXRef.current = e.clientX;
    draggingRef.current = true;
    clearLongPress();
    setLongPressing(true);
    longPressTimerRef.current = setTimeout(() => {
      draggingRef.current = false;
      setLongPressing(false);
      setOffsetX(0);
      triggerHaptic(14);
      setSheetOpen(true);
    }, 440);
  };

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - startXRef.current;
    if (Math.abs(dx) > 8) clearLongPress();
    if (dx < 0) {
      // Edge resistance past maxReveal
      const clamped = dx < maxReveal ? maxReveal + (dx - maxReveal) * 0.25 : dx;
      setOffsetX(clamped);
    } else if (offsetX < 0) {
      setOffsetX(Math.min(0, offsetX + dx));
    }
  };

  const handlePointerUp = () => {
    clearLongPress();
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (offsetX < -52) {
      triggerHaptic(8);
      setOffsetX(maxReveal);
    } else {
      setOffsetX(0);
    }
  };

  const amountColor =
    tx.status === 'Borrow'
      ? 'var(--owe-text)'
      : tx.status === 'Paid'
      ? 'var(--primary)'
      : 'var(--rec-text)';

  const initials = (tx.person?.name || tx.status || '?')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const fmtAmt = (val) => formatNPR(val, { lang: language, useNepaliDigits });
  const fmtDt = (val) => formatDate(val, { lang: language, calendarType, useNepaliDigits });

  const shouldStagger = !reducedMotion && staggerIndex >= 0 && staggerIndex < 8;

  return (
    <>
      <div
        className={`swipe-wrap ${longPressing ? 'card-long-pressing' : ''} ${
          shouldStagger ? 'stagger-item' : ''
        }`}
        style={shouldStagger ? { animationDelay: `${staggerIndex * 32}ms` } : undefined}
      >
        <div className="swipe-actions-bg">
          {canSettle && (
            <button
              type="button"
              className={`swipe-action-btn ${tx.status === 'Borrow' ? 'pay' : 'receive'}`}
              onClick={() => {
                setOffsetX(0);
                onRepay(tx);
              }}
            >
              <CheckCircle2 size={16} />
              {settleShortLabel}
            </button>
          )}
          <button
            type="button"
            className="swipe-action-btn edit"
            onClick={() => {
              setOffsetX(0);
              onEdit(tx);
            }}
          >
            <Edit2 size={16} />
            {t('transactions.edit')}
          </button>
          <button
            type="button"
            className="swipe-action-btn delete"
            onClick={() => {
              setOffsetX(0);
              onDelete(tx);
            }}
          >
            <Trash2 size={16} />
            {t('transactions.delete')}
          </button>
        </div>

        <div
          className={`swipe-front ${tx.daysPending ? 'overdue-item' : ''}`}
          style={{ transform: `translateX(${offsetX}px)` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={() => {
            if (offsetX !== 0) setOffsetX(0);
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {/* Top Row: Avatar + Title + Amount + Menu */}
            <div className="tx-card-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                {showPersonLink && (
                  <div className="avatar-circle" aria-hidden="true">
                    {initials}
                  </div>
                )}

                <div style={{ minWidth: 0, flex: 1 }}>
                  {showPersonLink && tx.person?._id ? (
                    <Link
                      to={`/people/${tx.person._id}`}
                      style={{
                        fontWeight: 600,
                        fontSize: 'var(--fs-name)',
                        overflowWrap: 'anywhere',
                        display: 'block',
                      }}
                    >
                      {tx.person.name}
                    </Link>
                  ) : (
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: 'var(--fs-name)',
                        overflowWrap: 'anywhere',
                        display: 'block',
                      }}
                    >
                      {tx.remark || t(`statuses.${tx.status}`)}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                <div style={{ textAlign: 'right' }}>
                  <div
                    className="num"
                    style={{ fontWeight: 700, fontSize: 'var(--fs-amount)', color: amountColor }}
                  >
                    {fmtAmt(tx.amount)}
                  </div>
                  {isPartial && (
                    <div className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                      {t('transactions.leftAmount', { amount: fmtAmt(tx.remainingAmount) })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 34, height: 34, border: 'none', background: 'transparent' }}
                  aria-label={t('transactions.actionsFor', {
                    name: tx.person?.name || t(`statuses.${tx.status}`),
                  })}
                  onClick={() => setSheetOpen(true)}
                >
                  <MoreVertical size={16} />
                </button>
              </div>
            </div>

            {/* Bottom Row: Status Badges + Date/Remark + Screenshot Icon */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                paddingLeft: showPersonLink ? 50 : 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
                <StatusBadge status={tx.status} settlementState={tx.settlementState} />
                <span
                  style={{
                    fontSize: 'var(--fs-xs)',
                    color: 'var(--text-secondary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {fmtDt(tx.date)}
                  {tx.settlementDate && tx.settlementDate !== tx.date
                    ? ` · ${t('transactions.settledOn', { date: fmtDt(tx.settlementDate) })}`
                    : ''}
                  {showPersonLink && tx.remark ? ` · ${tx.remark}` : ''}
                  {tx.daysPending
                    ? ` · ${t('transactions.overdueDaysAgo', {
                        days: localizeDigits(tx.daysPending, useNepaliDigits),
                      })}`
                    : ''}
                </span>
              </div>

              {tx.screenshot && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 30, height: 30, border: 'none', background: 'transparent', color: 'var(--primary)', flexShrink: 0 }}
                  aria-label={t('transactions.viewScreenshot')}
                  onClick={() => setScreenshotOpen(true)}
                >
                  <ImageIcon size={15} />
                </button>
              )}
            </div>
          </div>

          {isPartial && (
            <div style={{ marginTop: 8 }}>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    transform: `scaleX(${settledPercent / 100})`,
                    background: tx.status === 'Borrow' ? 'var(--primary)' : 'var(--rec-accent)',
                  }}
                />
              </div>
              <div
                className="num"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 'var(--fs-xs)',
                  color: 'var(--text-secondary)',
                  marginTop: 4,
                }}
              >
                <span>
                  {t('transactions.settledProgress', {
                    settled: fmtAmt(tx.settledAmount),
                    percent: localizeDigits(settledPercent, useNepaliDigits),
                  })}
                </span>
                <span>
                  {t('transactions.remainingProgress', { remaining: fmtAmt(tx.remainingAmount) })}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={tx.person?.name ? `${tx.person.name} · ${fmtAmt(tx.amount)}` : fmtAmt(tx.amount)}
      >
        {settlementHistory.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                fontSize: 'var(--fs-xs)',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              {t('transactions.settlementHistory')}
            </div>
            <div className="settings-list">
              {settlementHistory.map((s) => (
                <div key={s._id} className="settings-row">
                  <div>
                    <div style={{ fontSize: 'var(--fs-support)', fontWeight: 600 }}>
                      {t(`statuses.${s.status}`)}
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                      {fmtDt(s.settlementDate || s.date)}
                      {s.remark ? ` · ${s.remark}` : ''}
                    </div>
                  </div>
                  <span className="num" style={{ fontWeight: 700 }}>
                    {fmtAmt(s.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {settlementHistory.length === 0 && tx.settledAmount > 0 && (
          <div
            className="alert alert-info"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>
              {t('transactions.settledPaymentsCount', {
                count: localizeDigits(tx.settlementCount || 1, useNepaliDigits),
              })}
            </span>
            <strong className="num">{fmtAmt(tx.settledAmount)}</strong>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tx.screenshot && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', justifyContent: 'flex-start' }}
              onClick={() => {
                setSheetOpen(false);
                setScreenshotOpen(true);
              }}
            >
              <ImageIcon size={18} />
              {t('transactions.viewScreenshot')}
            </button>
          )}
          {canSettle && (
            <button
              type="button"
              className={`btn ${tx.status === 'Borrow' ? 'btn-primary' : 'btn-success'}`}
              style={{ width: '100%', justifyContent: 'flex-start' }}
              onClick={() => {
                setSheetOpen(false);
                onRepay(tx);
              }}
            >
              <CheckCircle2 size={18} />
              {t('transactions.recordPaymentAction', {
                action:
                  tx.status === 'Borrow'
                    ? t('transactions.markAsPaid')
                    : t('transactions.markAsReceived'),
              })}
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => {
              setSheetOpen(false);
              onEdit(tx);
            }}
          >
            <Edit2 size={18} />
            {t('transactions.edit')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => {
              setSheetOpen(false);
              onDelete(tx);
            }}
          >
            <Trash2 size={18} />
            {t('transactions.delete')}
          </button>
        </div>
      </Modal>

      <Modal
        open={screenshotOpen}
        onClose={() => setScreenshotOpen(false)}
        title={t('transactions.screenshotTitle')}
      >
        {tx.screenshot && (
          <img
            src={tx.screenshot}
            alt={t('transactions.screenshotTitle')}
            style={{
              width: '100%',
              maxHeight: '65dvh',
              objectFit: 'contain',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-secondary)',
            }}
          />
        )}
      </Modal>
    </>
  );
}
