import React from 'react';
import { useTranslation } from 'react-i18next';
import Modal from './Modal';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  loading = false,
}) {
  const { t } = useTranslation();

  return (
    <Modal open={open} onClose={onClose} title={title || t('common.confirmAction')} variant="dialog">
      <p style={{ color: 'var(--text-secondary)', marginTop: 0, marginBottom: 20 }}>{message}</p>
      <div style={{ display: 'flex', gap: 10 }}>
        <button
          type="button"
          className="btn btn-outline"
          style={{ flex: 1 }}
          onClick={onClose}
          disabled={loading}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          style={{ flex: 1 }}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? <span className="btn-spinner" aria-label={t('common.deleting')} /> : confirmLabel || t('common.delete')}
        </button>
      </div>
    </Modal>
  );
}
