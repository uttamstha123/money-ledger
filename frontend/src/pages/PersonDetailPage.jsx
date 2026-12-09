import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Plus, Phone, Edit2, RefreshCw, CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { useToast } from '../components/Toast';
import Modal from '../components/Modal';
import { SkeletonList } from '../components/Skeleton';
import SwipeableTransactionCard from '../components/SwipeableTransactionCard';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatNPR, formatDate, groupTransactionsByDate, localizeDigits } from '../utils/format';

const PERSON_STATUS_VALUES = ['All', 'Borrow', 'Paid', 'To Be Received', 'Received'];

export default function PersonDetailPage({
  refreshKey,
  onNewForPerson,
  onEditTx,
  onRepayTx,
  onChanged,
}) {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits } = useAppSettings();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPerson = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/people/${id}`);
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchPerson();
  }, [fetchPerson, refreshKey]);

  const openEditPerson = () => {
    if (!data?.person) return;
    setEditName(data.person.name || '');
    setEditPhone(data.person.phone || '');
    setEditNotes(data.person.notes || '');
    setEditError('');
    setEditOpen(true);
  };

  const handleUpdatePerson = async (e) => {
    e.preventDefault();
    setEditError('');
    if (!editName.trim()) {
      setEditError(t('people.nameRequired'));
      return;
    }
    setSavingEdit(true);
    try {
      await api.patch(`/people/${id}`, {
        name: editName.normalize('NFC').trim(),
        phone: editPhone.trim(),
        notes: editNotes.normalize('NFC').trim(),
      });
      showToast(t('people.personUpdated'));
      setEditOpen(false);
      onChanged();
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDeleteTx = async () => {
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

  if (loading && !data) {
    return (
      <div>
        <div className="skeleton" style={{ height: 170, borderRadius: 20, marginBottom: 14 }} />
        <SkeletonList count={4} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="app-card empty-state">
        <div style={{ fontWeight: 700, color: 'var(--error)' }}>{t('people.personLoadError')}</div>
        <div style={{ fontSize: 'var(--fs-support)' }}>{error}</div>
        <button type="button" className="btn btn-primary btn-sm" onClick={fetchPerson}>
          <RefreshCw size={15} /> {t('common.retry')}
        </button>
      </div>
    );
  }

  const { person, summary, transactions } = data;

  const fmtAmt = (val) => formatNPR(val, { lang: language, useNepaliDigits });
  const fmtDt = (val) => formatDate(val, { lang: language, calendarType, useNepaliDigits });
  const fmtNum = (val) => localizeDigits(val, useNepaliDigits);

  const settlementMap = new Map();
  const settlementRecords = [];
  for (const tx of transactions) {
    if (tx.status === 'Paid' || tx.status === 'Received') {
      settlementRecords.push(tx);
      if (tx.parentTransaction) {
        const key = String(tx.parentTransaction);
        const list = settlementMap.get(key) || [];
        list.push(tx);
        settlementMap.set(key, list);
      }
    }
  }

  const nextSettleableTx = transactions.find(
    (tx) => (tx.status === 'Borrow' || tx.status === 'To Be Received') && tx.remainingAmount > 0
  );

  const filteredTransactions =
    statusFilter === 'All'
      ? transactions
      : transactions.filter((tx) => tx.status === statusFilter);

  const dateGroups = groupTransactionsByDate(filteredTransactions, {
    t,
    lang: language,
    calendarType,
    useNepaliDigits,
  });

  const net = summary.netPosition || 0;
  const netLabel =
    net > 0
      ? t('people.owesYouSummary', { name: person.name, amount: fmtAmt(net) })
      : net < 0
      ? t('people.youOweSummary', { name: person.name, amount: fmtAmt(Math.abs(net)) })
      : t('people.settledSummary');

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
        <Link to="/people" className="btn btn-outline btn-sm">
          <ArrowLeft size={16} />
          {t('people.backToPeople')}
        </Link>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {nextSettleableTx && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onRepayTx(nextSettleableTx)}
            >
              <CheckCircle2 size={15} />
              {t('people.recordPayment')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNewForPerson(person)}
          >
            <Plus size={16} />
            {t('people.addEntry')}
          </button>
        </div>
      </div>

      {/* Person Summary Card */}
      <div className="app-card" style={{ marginBottom: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div className="avatar-circle" style={{ width: 46, height: 46 }} aria-hidden="true">
              {person.name.slice(0, 2).toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  overflowWrap: 'anywhere',
                }}
              >
                {person.name}
              </h2>
              <div
                style={{
                  fontSize: 'var(--fs-xs)',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  gap: 8,
                  marginTop: 2,
                  flexWrap: 'wrap',
                }}
              >
                {person.phone && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Phone size={12} /> {person.phone}
                  </span>
                )}
                {person.notes && <span>· {person.notes}</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            style={{ width: 38, height: 38 }}
            onClick={openEditPerson}
            aria-label={`${t('transactions.edit')} ${person.name}`}
          >
            <Edit2 size={16} />
          </button>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            marginBottom: 12,
            background:
              net > 0 ? 'var(--rec-tint)' : net < 0 ? 'var(--owe-tint)' : 'var(--bg-secondary)',
            color:
              net > 0 ? 'var(--rec-text)' : net < 0 ? 'var(--owe-text)' : 'var(--text-primary)',
            fontWeight: 700,
            fontSize: 'var(--fs-support)',
          }}
        >
          {netLabel}
        </div>

        <div className="summary-grid-2" style={{ marginBottom: 0 }}>
          <div style={{ background: 'var(--bg-secondary)', padding: 10, borderRadius: 'var(--radius-md)', minWidth: 0 }}>
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {t('people.borrowedRepaid')}
            </div>
            <div
              className="num"
              style={{
                fontSize: 'var(--fs-support)',
                fontWeight: 700,
                marginTop: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ color: 'var(--owe-text)' }}>{fmtAmt(summary.totalBorrowed)}</span>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('statuses.Paid')}: {fmtAmt(summary.totalPaid)}
              </span>
            </div>
          </div>
          <div style={{ background: 'var(--bg-secondary)', padding: 10, borderRadius: 'var(--radius-md)', minWidth: 0 }}>
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {t('people.lentReceived')}
            </div>
            <div
              className="num"
              style={{
                fontSize: 'var(--fs-support)',
                fontWeight: 700,
                marginTop: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ color: 'var(--rec-text)' }}>{fmtAmt(summary.totalToBeReceived)}</span>
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('statuses.Received')}: {fmtAmt(summary.totalReceived)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="chip-row" style={{ marginBottom: 8 }}>
        {PERSON_STATUS_VALUES.map((val) => (
          <button
            key={val}
            type="button"
            className={`chip ${statusFilter === val ? 'active' : ''}`}
            onClick={() => setStatusFilter(val)}
          >
            {t(`statuses.${val}`)}
          </button>
        ))}
      </div>

      <div className="section-head" style={{ marginTop: 10 }}>
        <h3 className="section-title">
          {t('people.historyCount', { count: fmtNum(filteredTransactions.length) })}
        </h3>
      </div>

      {filteredTransactions.length === 0 ? (
        <div className="app-card empty-state">
          {t('people.noHistory', {
            filter: statusFilter === 'All' ? '' : t(`statuses.${statusFilter}`),
            name: person.name,
          })}
        </div>
      ) : (
        dateGroups.map((group) => (
          <div key={group.label}>
            <div className="date-group-header">{group.label}</div>
            <div className="card-list">
              {group.items.map((tx) => (
                <SwipeableTransactionCard
                  key={tx._id}
                  tx={tx}
                  showPersonLink={false}
                  settlementHistory={settlementMap.get(String(tx._id)) || []}
                  onRepay={onRepayTx}
                  onEdit={onEditTx}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          </div>
        ))
      )}

      {settlementRecords.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div className="section-head">
            <h3 className="section-title">
              {t('people.settlementRecordsCount', { count: fmtNum(settlementRecords.length) })}
            </h3>
          </div>
          <div className="settings-list">
            {settlementRecords.map((s) => (
              <div key={s._id} className="settings-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                    {t(`statuses.${s.status}`)} · {fmtDt(s.settlementDate || s.date)}
                  </div>
                  {s.remark && (
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                      {s.remark}
                    </div>
                  )}
                </div>
                <span
                  className="num"
                  style={{
                    fontWeight: 700,
                    color: s.status === 'Paid' ? 'var(--primary)' : 'var(--rec-text)',
                  }}
                >
                  {fmtAmt(s.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`${t('transactions.edit')} ${person.name}`}>
        {editError && <div className="alert alert-error">{editError}</div>}
        <form onSubmit={handleUpdatePerson}>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-p-name">
              {t('people.nameLabel')}
            </label>
            <input
              id="edit-p-name"
              type="text"
              className="form-control"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-p-phone">
              {t('form.phoneOptional')}
            </label>
            <input
              id="edit-p-phone"
              type="tel"
              className="form-control"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="edit-p-notes">
              {t('people.notesLabel')}
            </label>
            <input
              id="edit-p-notes"
              type="text"
              className="form-control"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </div>
          <div className="sticky-sheet-footer">
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={savingEdit}>
              {savingEdit ? t('form.saving') : t('people.saveChanges')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteTx}
        loading={deleting}
        title={t('transactions.deleteTitle')}
        message={
          deleteTarget
            ? t('transactions.deleteConfirm', {
                status: t(`statuses.${deleteTarget.status}`),
                amount: fmtAmt(deleteTarget.amount),
                name: person.name,
              })
            : ''
        }
      />
    </div>
  );
}
