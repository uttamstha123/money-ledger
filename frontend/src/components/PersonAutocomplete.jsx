import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import api from '../api/client';
import { useAppSettings } from '../context/SettingsContext';
import { formatNPR } from '../utils/format';

export default function PersonAutocomplete({
  value,
  selectedPersonId,
  onChangeName,
  onSelectPerson,
  disabled = false,
}) {
  const { t } = useTranslation();
  const { language, useNepaliDigits } = useAppSettings();

  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await api.get('/people', {
          params: value.trim() ? { q: value.normalize('NFC').trim() } : {},
        });
        setSuggestions(data.people || []);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [value, open]);

  const normalizedInput = value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const exactMatch = suggestions.find((p) => p.normalizedName === normalizedInput);

  return (
    <div className="autocomplete-wrap" ref={wrapRef}>
      <input
        type="text"
        className="form-control"
        placeholder={t('form.personPlaceholder')}
        value={value}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChangeName(e.target.value);
          setOpen(true);
        }}
        autoComplete="off"
      />
      {selectedPersonId && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--rec-text)', marginTop: 4 }}>
          {t('form.existingPerson')}
        </div>
      )}
      {!selectedPersonId && normalizedInput && !loading && !exactMatch && (
        <div
          style={{
            fontSize: 'var(--fs-xs)',
            color: 'var(--primary)',
            marginTop: 4,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <UserPlus size={12} />
          {t('form.addNewPersonHint', { name: value.normalize('NFC').trim().replace(/\s+/g, ' ') })}
        </div>
      )}

      {open && (suggestions.length > 0 || loading) && (
        <div className="autocomplete-menu">
          {loading && (
            <div style={{ padding: '10px 12px', fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
              {t('form.searchingPeople')}
            </div>
          )}
          {!loading &&
            suggestions.map((person) => {
              const net = person.netPosition || 0;
              const badgeClass =
                net > 0 ? 'badge-tbr' : net < 0 ? 'badge-borrow' : 'badge-received';
              const formattedNet = formatNPR(Math.abs(net), { lang: language, useNepaliDigits });
              const badgeLabel =
                net > 0
                  ? t('form.owesYouBadge', { amount: formattedNet })
                  : net < 0
                  ? t('form.youOweBadge', { amount: formattedNet })
                  : t('statuses.Settled');

              return (
                <button
                  key={person._id}
                  type="button"
                  className="autocomplete-item"
                  onClick={() => {
                    onSelectPerson(person);
                    setOpen(false);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--fs-name)' }}>{person.name}</div>
                    {person.phone && (
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                        {person.phone}
                      </div>
                    )}
                  </div>
                  <span className={`badge ${badgeClass} num`}>{badgeLabel}</span>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
