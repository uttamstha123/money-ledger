import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2, Clock, CircleDot } from 'lucide-react';

export default function StatusBadge({ status, settlementState, showSettlement = true }) {
  const { t } = useTranslation();

  const typeConfig = {
    Borrow: { cls: 'badge-borrow', Icon: ArrowUpRight },
    Paid: { cls: 'badge-paid', Icon: CheckCircle2 },
    'To Be Received': { cls: 'badge-tbr', Icon: ArrowDownLeft },
    Received: { cls: 'badge-received', Icon: CheckCircle2 },
  };

  const cfg = typeConfig[status] || typeConfig['To Be Received'];
  const TypeIcon = cfg.Icon;

  const isPendingEntry = status === 'Borrow' || status === 'To Be Received';
  const isFullySettled =
    (status === 'Borrow' && settlementState === 'Paid') ||
    (status === 'To Be Received' && settlementState === 'Received');

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
      <span className={`badge ${cfg.cls}`}>
        <TypeIcon size={12} aria-hidden="true" />
        {t(`statuses.${status}`)}
      </span>

      {showSettlement && isPendingEntry && settlementState === 'Pending' && (
        <span className="badge badge-warning">
          <Clock size={11} aria-hidden="true" />
          {t('statuses.Pending')}
        </span>
      )}

      {showSettlement && isPendingEntry && settlementState === 'Partial' && (
        <span className="badge badge-warning">
          <CircleDot size={11} aria-hidden="true" />
          {t('statuses.Partial')}
        </span>
      )}

      {showSettlement && isPendingEntry && isFullySettled && (
        <span className="badge badge-received">
          <CheckCircle2 size={11} aria-hidden="true" />
          {t('statuses.Settled')}
        </span>
      )}
    </span>
  );
}
