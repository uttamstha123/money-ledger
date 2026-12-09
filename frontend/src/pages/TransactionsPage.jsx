import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, SlidersHorizontal, Download, RotateCcw, RefreshCw, BookOpen } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { useToast } from '../components/Toast';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import DateInput from '../components/DateInput';
import { SkeletonList } from '../components/Skeleton';
import SwipeableTransactionCard from '../components/SwipeableTransactionCard';
import { formatNPR, groupTransactionsByDate, localizeDigits } from '../utils/format';

const STATUS_VALUES = ['All', 'Pending', 'Borrow', 'Paid', 'To Be Received', 'Received'];

export default function TransactionsPage({ refreshKey, onEdit, onRepay, onChanged }) {
  const { t } = useTranslation();
  const { language, calendarType, useNepaliDigits } = useAppSettings();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = searchParams.get('status') || 'All';

  const [people, setPeople] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [filteredTotals, setFilteredTotals] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [personId, setPersonId] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortOption, setSortOption] = useState('date:desc');
  const [page, setPage] = useState(1);

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus && paramStatus !== status) {
      setStatus(paramStatus);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    api
      .get('/people')
      .then(({ data }) => setPeople(data.people || []))
      .catch(() => {});
  }, [refreshKey]);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sortBy, sortOrder] = sortOption.split(':');
      const { data } = await api.get('/transactions', {
        params: {
          search: search ? search.normalize('NFC') : undefined,
          personId: personId || undefined,
          status: status !== 'All' ? status : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          minAmount: minAmount || undefined,
          maxAmount: maxAmount || undefined,
          sortBy,
          sortOrder,
          page,
          limit: 25,
        },
      });
      setTransactions(data.transactions || []);
      setFilteredTotals(data.filteredTotals || null);
      setPagination(data.pagination || { page: 1, totalPages: 1, totalCount: 0 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, personId, status, startDate, endDate, minAmount, maxAmount, sortOption, page, refreshKey]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const activeFilterCount = [
    personId,
    status !== 'All' ? status : '',
    startDate,
    endDate,
    minAmount,
    maxAmount,
    sortOption !== 'date:desc' ? sortOption : '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch('');
    setPersonId('');
    setStatus('All');
    setStartDate('');
    setEndDate('');
    setMinAmount('');
    setMaxAmount('');
    setSortOption('date:desc');
    setPage(1);
    setSearchParams({});
  };

  const handleExportCSV = async () => {
    try {
      const response = await api.get('/transactions/export', {
        params: {
          search: search ? search.normalize('NFC') : undefined,
          personId: personId || undefined,
          status: status !== 'All' ? status : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          minAmount: minAmount || undefined,
          maxAmount: maxAmount || undefined,
          lang: language === 'ne' ? 'ne' : 'en',
        },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `hisab-saathi-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast(t('transactions.csvExported'));
    } catch (err) {
      showToast(getErrorMessage(err, t('transactions.csvExportFailed')), 'error');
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

  const fmtAmt = (val, showPlus = false) =>
    formatNPR(val, { showPlus, lang: language, useNepaliDigits });
  const fmtNum = (val) => localizeDigits(val, useNepaliDigits);

  const dateGroups = groupTransactionsByDate(transactions, {
    t,
    lang: language,
    calendarType,
    useNepaliDigits,
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-secondary)',
            }}
          />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: 36 }}
            placeholder={t('transactions.searchPlaceholder')}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label={t('transactions.searchAria')}
          />
        </div>

        <button
          type="button"
          className="icon-btn"
          style={{
            position: 'relative',
            borderColor: activeFilterCount > 0 ? 'var(--primary)' : 'var(--border-strong)',
            color: activeFilterCount > 0 ? 'var(--primary)' : 'var(--text-secondary)',
          }}
          onClick={() => setFilterSheetOpen(true)}
          aria-label={t('transactions.filtersAria', { count: activeFilterCount })}
        >
          <SlidersHorizontal size={18} />
          {activeFilterCount > 0 && (
            <span
              className="num"
              style={{
                position: 'absolute',
                top: -5,
                right: -5,
                minWidth: 18,
                height: 18,
                borderRadius: 999,
                background: 'var(--primary)',
                color: 'var(--primary-text)',
                fontSize: '0.68rem',
                fontWeight: 700,
                display: 'grid',
                placeItems: 'center',
                padding: '0 4px',
              }}
            >
              {fmtNum(activeFilterCount)}
            </span>
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          style={{ borderColor: 'var(--border-strong)' }}
          onClick={handleExportCSV}
          aria-label={t('transactions.exportAria')}
        >
          <Download size={18} />
        </button>
      </div>

      <div className="chip-row" style={{ marginBottom: 12 }}>
        {STATUS_VALUES.map((val) => (
          <button
            key={val}
            type="button"
            className={`chip ${status === val ? 'active' : ''}`}
            onClick={() => {
              setStatus(val);
              setPage(1);
              if (val === 'All') {
                setSearchParams({});
              } else {
                setSearchParams({ status: val });
              }
            }}
          >
            {t(`statuses.${val}`)}
          </button>
        ))}
      </div>

      {filteredTotals && (
        <div
          className="app-card"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            padding: '10px 12px',
            marginBottom: 12,
            fontSize: 'var(--fs-xs)',
          }}
        >
          <div>
            <span style={{ color: 'var(--text-secondary)' }}>{t('transactions.toPay')}</span>
            <div className="num" style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--owe-text)' }}>
              {fmtAmt(filteredTotals.pendingToPay)}
            </div>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)' }}>{t('transactions.toReceive')}</span>
            <div className="num" style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--rec-text)' }}>
              {fmtAmt(filteredTotals.pendingToReceive)}
            </div>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)' }}>
              {t('transactions.netCount', { count: fmtNum(pagination.totalCount) })}
            </span>
            <div
              className="num"
              style={{
                fontWeight: 700,
                fontSize: '0.88rem',
                color:
                  filteredTotals.netPosition > 0
                    ? 'var(--rec-text)'
                    : filteredTotals.netPosition < 0
                    ? 'var(--owe-text)'
                    : 'var(--text-primary)',
              }}
            >
              {fmtAmt(filteredTotals.netPosition, true)}
            </div>
          </div>
        </div>
      )}

      {error ? (
        <div className="app-card empty-state">
          <div style={{ fontWeight: 700, color: 'var(--error)' }}>
            {t('transactions.loadErrorTitle')}
          </div>
          <div style={{ fontSize: 'var(--fs-support)' }}>{error}</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={fetchTransactions}>
            <RefreshCw size={15} /> {t('common.retry')}
          </button>
        </div>
      ) : loading ? (
        <SkeletonList count={5} />
      ) : transactions.length === 0 ? (
        <div className="app-card empty-state">
          <div className="empty-icon">
            <BookOpen size={22} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            {t('transactions.emptyTitle')}
          </div>
          <div style={{ fontSize: 'var(--fs-support)' }}>
            {activeFilterCount > 0 || search
              ? t('transactions.emptyFiltered')
              : t('transactions.emptyDefault')}
          </div>
          {(activeFilterCount > 0 || search) && (
            <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
              <RotateCcw size={14} /> {t('transactions.resetFilters')}
            </button>
          )}
        </div>
      ) : (
        <>
          {dateGroups.map((group, gIdx) => (
            <div key={group.label}>
              <div className="date-group-header">{group.label}</div>
              <div className="card-list">
                {group.items.map((tx, iIdx) => (
                  <SwipeableTransactionCard
                    key={tx._id}
                    tx={tx}
                    staggerIndex={gIdx === 0 ? iIdx : -1}
                    onRepay={onRepay}
                    onEdit={onEdit}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </div>
            </div>
          ))}

          {pagination.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 16,
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('transactions.previous')}
              </button>
              <span className="num" style={{ fontSize: 'var(--fs-support)', color: 'var(--text-secondary)' }}>
                {fmtNum(pagination.page)} / {fmtNum(pagination.totalPages)}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('transactions.next')}
              </button>
            </div>
          )}
        </>
      )}

      <Modal
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={t('transactions.filterTitle')}
      >
        <div className="form-group">
          <label className="form-label" htmlFor="filter-person">
            {t('form.personLabel').replace(' *', '')}
          </label>
          <select
            id="filter-person"
            className="form-control"
            value={personId}
            onChange={(e) => {
              setPersonId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('transactions.allPeople')}</option>
            {people.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label" htmlFor="filter-status">
              {t('transactions.typeStatus')}
            </label>
            <select
              id="filter-status"
              className="form-control"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {STATUS_VALUES.map((val) => (
                <option key={val} value={val}>
                  {t(`statuses.${val}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="filter-sort">
              {t('transactions.sortOrder')}
            </label>
            <select
              id="filter-sort"
              className="form-control"
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value);
                setPage(1);
              }}
            >
              <option value="date:desc">{t('transactions.sortNewest')}</option>
              <option value="date:asc">{t('transactions.sortOldest')}</option>
              <option value="amount:desc">{t('transactions.sortHighest')}</option>
              <option value="amount:asc">{t('transactions.sortLowest')}</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label" htmlFor="filter-start">
              {t('transactions.fromDate')}
            </label>
            <DateInput
              id="filter-start"
              value={startDate}
              onChange={(val) => {
                setStartDate(val);
                setPage(1);
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="filter-end">
              {t('transactions.toDate')}
            </label>
            <DateInput
              id="filter-end"
              value={endDate}
              onChange={(val) => {
                setEndDate(val);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label" htmlFor="filter-min">
              {t('transactions.minAmount')}
            </label>
            <input
              id="filter-min"
              type="number"
              min="0"
              className="form-control num"
              placeholder="0"
              value={minAmount}
              onChange={(e) => {
                setMinAmount(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="filter-max">
              {t('transactions.maxAmount')}
            </label>
            <input
              id="filter-max"
              type="number"
              min="0"
              className="form-control num"
              placeholder="—"
              value={maxAmount}
              onChange={(e) => {
                setMaxAmount(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="sticky-sheet-footer" style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ flex: 1 }}
            onClick={() => {
              clearFilters();
              setFilterSheetOpen(false);
            }}
          >
            {t('transactions.resetFilters')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => setFilterSheetOpen(false)}
          >
            {t('transactions.showResults')}
          </button>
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
