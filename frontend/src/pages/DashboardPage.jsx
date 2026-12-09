import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  ArrowDownLeft,
  AlertCircle,
  ChevronRight,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/SettingsContext';
import { useToast } from '../components/Toast';
import { SkeletonDashboard } from '../components/Skeleton';
import SwipeableTransactionCard from '../components/SwipeableTransactionCard';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import AnimatedNumber from '../components/AnimatedNumber';
import { formatNPR, localizeDigits } from '../utils/format';

export default function DashboardPage({ refreshKey, onRepay, onEdit, onChanged }) {
  const { user, updateSettings } = useAuth();
  const { language, useNepaliDigits } = useAppSettings();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [overdueDays, setOverdueDays] = useState(user?.overdueDaysThreshold || 30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overdueSheetOpen, setOverdueSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard', { params: { overdueDays } });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [overdueDays]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, refreshKey]);

  const handleOverdueDaysChange = async (newDays) => {
    const val = Number(newDays);
    setOverdueDays(val);
    try {
      await updateSettings({ overdueDaysThreshold: val });
      showToast(t('settings.savedToast'));
    } catch {
      // non-blocking
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/transactions/${deleteTarget._id}`);
      showToast(t('transactions.deletedToast'));
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !data) return <SkeletonDashboard />;

  if (error) {
    return (
      <div className="app-card empty-state">
        <div className="empty-icon" style={{ background: 'var(--error-tint)', color: 'var(--error)' }}>
          <AlertCircle size={22} />
        </div>
        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          {t('dashboard.loadErrorTitle')}
        </div>
        <div style={{ fontSize: 'var(--fs-support)' }}>{error}</div>
        <button type="button" className="btn btn-primary btn-sm" onClick={fetchDashboard}>
          <RefreshCw size={15} /> {t('common.retry')}
        </button>
      </div>
    );
  }

  const {
    summary,
    topToReceivePeople = [],
    topToPayPeople = [],
    recentTransactions = [],
    overdueEntries = [],
  } = data;

  const fmtAmt = (val, showPlus = false) =>
    formatNPR(val, { showPlus, lang: language, useNepaliDigits });
  const fmtNum = (val) => localizeDigits(val, useNepaliDigits);

  const netSupportingText =
    summary.netPosition > 0
      ? t('dashboard.netReceiveMore')
      : summary.netPosition < 0
      ? t('dashboard.netOweMore')
      : t('dashboard.netBalanced');

  const netColor =
    summary.netPosition > 0
      ? 'var(--rec-accent)'
      : summary.netPosition < 0
      ? 'var(--owe-accent)'
      : 'var(--text-primary)';

  const overdueTotalAmount = overdueEntries.reduce(
    (acc, item) => acc + Number(item.remainingAmount || 0),
    0
  );

  const latestFive = recentTransactions.slice(0, 5);

  const renderPersonCountLabel = (count) => {
    if (count === 5) {
      return t('dashboard.personCountPlus', { count: fmtNum(5) });
    }
    return t('dashboard.personCount', { count, postProcess: undefined }).replace(
      String(count),
      fmtNum(count)
    );
  };

  return (
    <div>
      {/* Net Position Hero Card */}
      <section className="hero-card" aria-label={t('dashboard.netPosition')}>
        <div className="hero-eyebrow">{t('dashboard.netPosition')}</div>
        <div className="hero-balance num" style={{ color: netColor }}>
          <AnimatedNumber value={summary.netPosition} showPlus />
        </div>
        <div style={{ fontSize: 'var(--fs-support)', color: 'var(--text-secondary)' }}>
          {netSupportingText}
        </div>
      </section>

      {/* Two Primary Flow Summary Cards */}
      <div className="summary-grid-2">
        <button
          type="button"
          className="flow-card owe"
          onClick={() => navigate('/transactions?status=Borrow')}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <span className="flow-icon-pill owe" aria-hidden="true">
              <ArrowUpRight size={18} />
            </span>
            <span className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {renderPersonCountLabel(topToPayPeople.length)}
            </span>
          </div>
          <div>
            <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('dashboard.moneyIOwe')}
            </div>
            <div
              className="num"
              style={{ fontSize: 'var(--fs-amount)', fontWeight: 700, color: 'var(--owe-accent)', marginTop: 2 }}
            >
              {fmtAmt(summary.totalToPay)}
            </div>
          </div>
        </button>

        <button
          type="button"
          className="flow-card receive"
          onClick={() => navigate('/transactions?status=To%20Be%20Received')}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <span className="flow-icon-pill receive" aria-hidden="true">
              <ArrowDownLeft size={18} />
            </span>
            <span className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {renderPersonCountLabel(topToReceivePeople.length)}
            </span>
          </div>
          <div>
            <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('dashboard.moneyOwedToMe')}
            </div>
            <div
              className="num"
              style={{ fontSize: 'var(--fs-amount)', fontWeight: 700, color: 'var(--rec-accent)', marginTop: 2 }}
            >
              {fmtAmt(summary.totalToReceive)}
            </div>
          </div>
        </button>
      </div>

      {/* Settlement Summary */}
      <div className="summary-grid-2">
        <div className="app-card" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {t('dashboard.totalPaid')} · {t('dashboard.settledToDate')}
          </div>
          <div className="num" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>
            {fmtAmt(summary.totalPaid)}
          </div>
        </div>
        <div className="app-card" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {t('dashboard.totalReceived')} · {t('dashboard.settledToDate')}
          </div>
          <div className="num" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--rec-text)', marginTop: 2 }}>
            {fmtAmt(summary.totalReceived)}
          </div>
        </div>
      </div>

      {/* Overdue Section */}
      <div className="app-card" style={{ marginTop: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 'var(--radius-sm)',
                background: overdueEntries.length > 0 ? 'var(--warning-tint)' : 'var(--bg-secondary)',
                color: overdueEntries.length > 0 ? 'var(--warning-indicator)' : 'var(--text-secondary)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              <AlertCircle size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-name)' }}>
                {t('dashboard.overdueCount', { count: overdueEntries.length }).replace(
                  String(overdueEntries.length),
                  fmtNum(overdueEntries.length)
                )}
              </div>
              <div className="num" style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {overdueEntries.length > 0
                  ? t('dashboard.overdueSummary', {
                      amount: fmtAmt(overdueTotalAmount),
                      days: fmtNum(overdueDays),
                    })
                  : t('dashboard.overdueNone', { days: fmtNum(overdueDays) })}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <select
              className="form-control"
              style={{ width: 'auto', minHeight: 36, padding: '4px 8px', fontSize: 'var(--fs-xs)' }}
              value={overdueDays}
              onChange={(e) => handleOverdueDaysChange(e.target.value)}
              aria-label={t('dashboard.overdueThresholdLabel')}
            >
              {[7, 15, 30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {t('dashboard.daysShort', { days: fmtNum(d) })}
                </option>
              ))}
            </select>
            {overdueEntries.length > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setOverdueSheetOpen(true)}
              >
                {t('dashboard.viewOverdue')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Top People */}
      <div className="section-head">
        <h2 className="section-title">{t('dashboard.topPeople')}</h2>
        <Link
          to="/people"
          style={{
            fontSize: 'var(--fs-support)',
            fontWeight: 600,
            color: 'var(--primary)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          {t('dashboard.allPeople')} <ChevronRight size={15} />
        </Link>
      </div>

      <div className="summary-grid-2" style={{ alignItems: 'start' }}>
        <div className="app-card" style={{ padding: 12 }}>
          <div
            style={{
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: 'var(--rec-text)',
              marginBottom: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <ArrowDownLeft size={13} aria-hidden="true" />
            {t('dashboard.oweMeMost')}
          </div>
          {topToReceivePeople.length === 0 ? (
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', padding: '6px 0' }}>
              {t('dashboard.nonePending')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topToReceivePeople.slice(0, 3).map((p) => (
                <Link
                  key={p._id}
                  to={`/people/${p._id}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <div
                      className="avatar-circle"
                      style={{ width: 30, height: 30, fontSize: '0.7rem' }}
                      aria-hidden="true"
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span
                      style={{
                        fontSize: 'var(--fs-support)',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {p.name}
                    </span>
                  </div>
                  <span
                    className="num"
                    style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--rec-text)', flexShrink: 0 }}
                  >
                    {fmtAmt(p.pendingToReceive)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="app-card" style={{ padding: 12 }}>
          <div
            style={{
              fontSize: 'var(--fs-xs)',
              fontWeight: 700,
              color: 'var(--owe-text)',
              marginBottom: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <ArrowUpRight size={13} aria-hidden="true" />
            {t('dashboard.iOweMost')}
          </div>
          {topToPayPeople.length === 0 ? (
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', padding: '6px 0' }}>
              {t('dashboard.nonePending')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topToPayPeople.slice(0, 3).map((p) => (
                <Link
                  key={p._id}
                  to={`/people/${p._id}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <div
                      className="avatar-circle"
                      style={{ width: 30, height: 30, fontSize: '0.7rem' }}
                      aria-hidden="true"
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span
                      style={{
                        fontSize: 'var(--fs-support)',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {p.name}
                    </span>
                  </div>
                  <span
                    className="num"
                    style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--owe-text)', flexShrink: 0 }}
                  >
                    {fmtAmt(p.pendingToPay)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="section-head">
        <h2 className="section-title">{t('dashboard.recentActivity')}</h2>
        <Link
          to="/transactions"
          style={{
            fontSize: 'var(--fs-support)',
            fontWeight: 600,
            color: 'var(--primary)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          {t('dashboard.viewAll')} <ChevronRight size={15} />
        </Link>
      </div>

      {latestFive.length === 0 ? (
        <div className="app-card empty-state">
          <div className="empty-icon">
            <BookOpen size={22} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t('dashboard.emptyTitle')}</div>
          <div style={{ fontSize: 'var(--fs-support)' }}>{t('dashboard.emptySubtitle')}</div>
        </div>
      ) : (
        <div className="card-list">
          {latestFive.map((tx, idx) => (
            <SwipeableTransactionCard
              key={tx._id}
              tx={tx}
              staggerIndex={idx}
              onRepay={onRepay}
              onEdit={onEdit}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* View Overdue Bottom Sheet */}
      <Modal
        open={overdueSheetOpen}
        onClose={() => setOverdueSheetOpen(false)}
        title={t('dashboard.overdueSheetTitle', { count: fmtNum(overdueEntries.length) })}
      >
        <div className="card-list">
          {overdueEntries.map((tx) => (
            <SwipeableTransactionCard
              key={tx._id}
              tx={tx}
              onRepay={(item) => {
                setOverdueSheetOpen(false);
                onRepay(item);
              }}
              onEdit={(item) => {
                setOverdueSheetOpen(false);
                onEdit(item);
              }}
              onDelete={(item) => {
                setOverdueSheetOpen(false);
                setDeleteTarget(item);
              }}
            />
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={t('transactions.deleteTitle')}
        message={
          deleteTarget
            ? t('transactions.deleteConfirm', {
                status: t(`statuses.${deleteTarget.status}`),
                amount: fmtAmt(deleteTarget.amount),
                name: deleteTarget.person?.name,
              })
            : ''
        }
      />
    </div>
  );
}
