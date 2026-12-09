import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, UserPlus, Edit2, Trash2, Phone, RefreshCw, Users } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { useToast } from '../components/Toast';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { SkeletonList } from '../components/Skeleton';
import { formatNPR, localizeDigits } from '../utils/format';

export default function PeoplePage({ refreshKey, onChanged }) {
  const { t } = useTranslation();
  const { language, useNepaliDigits } = useAppSettings();
  const { showToast } = useToast();

  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPeople = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/people', {
        params: {
          q: search.trim() ? search.normalize('NFC').trim() : undefined,
          pendingOnly: pendingOnly ? 'true' : undefined,
        },
      });
      setPeople(data.people || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, pendingOnly, refreshKey]);

  useEffect(() => {
    fetchPeople();
  }, [fetchPeople]);

  const openAdd = () => {
    setEditingPerson(null);
    setFormName('');
    setFormPhone('');
    setFormNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingPerson(p);
    setFormName(p.name);
    setFormPhone(p.phone || '');
    setFormNotes(p.notes || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSavePerson = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formName.trim()) {
      setFormError(t('people.nameRequired'));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: formName.normalize('NFC').trim(),
        phone: formPhone.trim(),
        notes: formNotes.normalize('NFC').trim(),
      };
      if (editingPerson) {
        await api.patch(`/people/${editingPerson._id}`, payload);
        showToast(t('people.personUpdated'));
      } else {
        await api.post('/people', payload);
        showToast(t('people.personAdded'));
      }
      setModalOpen(false);
      onChanged();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/people/${deleteTarget._id}?force=true`);
      showToast(t('people.personDeleted', { name: deleteTarget.name }));
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const fmtAmt = (val) => formatNPR(val, { lang: language, useNepaliDigits });
  const fmtNum = (val) => localizeDigits(val, useNepaliDigits);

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
            placeholder={t('people.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('people.searchAria')}
          />
        </div>

        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <UserPlus size={18} />
          {t('people.add')}
        </button>
      </div>

      <div className="chip-row" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className={`chip ${!pendingOnly ? 'active' : ''}`}
          onClick={() => setPendingOnly(false)}
        >
          {t('people.allPeople')}
        </button>
        <button
          type="button"
          className={`chip ${pendingOnly ? 'active' : ''}`}
          onClick={() => setPendingOnly(true)}
        >
          {t('people.pendingOnly')}
        </button>
      </div>

      {error ? (
        <div className="app-card empty-state">
          <div style={{ fontWeight: 700, color: 'var(--error)' }}>{t('people.loadErrorTitle')}</div>
          <div style={{ fontSize: 'var(--fs-support)' }}>{error}</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={fetchPeople}>
            <RefreshCw size={15} /> {t('common.retry')}
          </button>
        </div>
      ) : loading ? (
        <SkeletonList count={5} />
      ) : people.length === 0 ? (
        <div className="app-card empty-state">
          <div className="empty-icon">
            <Users size={22} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t('people.emptyTitle')}</div>
          <div style={{ fontSize: 'var(--fs-support)' }}>{t('people.emptySubtitle')}</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <UserPlus size={15} /> {t('people.addPerson')}
          </button>
        </div>
      ) : (
        <div className="card-list">
          {people.map((p) => {
            const net = p.netPosition || 0;
            const badgeClass =
              net > 0 ? 'badge-tbr' : net < 0 ? 'badge-borrow' : 'badge-received';
            const badgeText =
              net > 0
                ? t('form.owesYouBadge', { amount: fmtAmt(net) })
                : net < 0
                ? t('form.youOweBadge', { amount: fmtAmt(Math.abs(net)) })
                : t('statuses.Settled');

            return (
              <div
                key={p._id}
                className="app-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: '12px 14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <Link
                    to={`/people/${p._id}`}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
                  >
                    <div className="avatar-circle" aria-hidden="true">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>

                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 'var(--fs-name)',
                        overflowWrap: 'anywhere',
                        minWidth: 0,
                      }}
                    >
                      {p.name}
                    </div>
                  </Link>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 36, height: 36, border: 'none', background: 'transparent' }}
                      onClick={() => openEdit(p)}
                      aria-label={`${t('transactions.edit')} ${p.name}`}
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 36, height: 36, border: 'none', background: 'transparent', color: 'var(--error)' }}
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`${t('transactions.delete')} ${p.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <Link
                  to={`/people/${p._id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    paddingLeft: 52,
                  }}
                >
                  <div
                    style={{
                      fontSize: 'var(--fs-xs)',
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="num">
                      {t('people.entryCount', { count: p.transactionCount }).replace(
                        String(p.transactionCount),
                        fmtNum(p.transactionCount)
                      )}
                    </span>
                    {p.phone && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Phone size={11} /> {p.phone}
                      </span>
                    )}
                  </div>

                  <span className={`badge num ${badgeClass}`}>{badgeText}</span>
                </Link>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPerson ? t('people.editPerson') : t('people.addPerson')}
      >
        {formError && <div className="alert alert-error">{formError}</div>}
        <form onSubmit={handleSavePerson}>
          <div className="form-group">
            <label className="form-label" htmlFor="person-name">
              {t('people.nameLabel')}
            </label>
            <input
              id="person-name"
              type="text"
              className="form-control"
              placeholder={t('people.namePlaceholder')}
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="person-phone">
              {t('form.phoneOptional')}
            </label>
            <input
              id="person-phone"
              type="tel"
              className="form-control"
              placeholder={t('form.phonePlaceholder')}
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="person-notes">
              {t('people.notesLabel')}
            </label>
            <input
              id="person-notes"
              type="text"
              className="form-control"
              placeholder={t('people.notesPlaceholder')}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          <div className="sticky-sheet-footer">
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={saving}>
              {saving
                ? t('form.saving')
                : editingPerson
                ? t('people.saveChanges')
                : t('people.addPerson')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={t('people.deleteTitle')}
        message={
          deleteTarget
            ? t('people.deleteConfirm', {
                name: deleteTarget.name,
                count: fmtNum(deleteTarget.transactionCount),
              })
            : ''
        }
      />
    </div>
  );
}
