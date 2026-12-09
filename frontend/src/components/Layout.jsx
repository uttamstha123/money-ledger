import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Home,
  ArrowLeftRight,
  Users,
  BarChart3,
  Plus,
  BookOpen,
  Download,
  LogOut,
  Sun,
  Moon,
  Monitor,
  Camera,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useAppSettings } from '../context/SettingsContext';
import { useToast } from './Toast';
import api, { getErrorMessage } from '../api/client';
import Modal from './Modal';
import { getGreetingKey, localizeDigits } from '../utils/format';
import { compressImageToDataUrl } from '../utils/image';

const ROUTE_KEYS = [
  { path: '/', key: 'nav.home', exact: true },
  { path: '/transactions', key: 'nav.activity' },
  { path: '/people', key: 'nav.people' },
  { path: '/analytics', key: 'nav.insights' },
];

function getRouteDepth(pathname) {
  if (/^\/people\/[^/]+/.test(pathname)) return 2;
  return 1;
}

function getActiveTabColumn(pathname) {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/transactions')) return 1;
  if (pathname.startsWith('/people')) return 3;
  if (pathname.startsWith('/analytics')) return 4;
  return 0;
}

export default function Layout({ onNewTransaction, isAddOpen = false }) {
  const { user, logout, updateSettings } = useAuth();
  const { preference, toggleTheme, resetToSystem } = useTheme();
  const {
    language,
    useNepaliDigits,
    calendarType,
    reduceMotionPref,
    hapticsEnabled,
    setLanguage,
    setNepaliDigits,
    setCalendarType,
    setReduceAnimations,
    setHapticsEnabled,
    triggerHaptic,
  } = useAppSettings();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const location = useLocation();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || '');
  const [overdueDays, setOverdueDays] = useState(String(user?.overdueDaysThreshold || 30));
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [exporting, setExporting] = useState(false);
  const avatarInputRef = useRef(null);

  // Directional page transition tracking
  const prevPathRef = useRef(location.pathname);
  const [transitionClass, setTransitionClass] = useState('page-enter-tab');

  useEffect(() => {
    const prev = prevPathRef.current;
    if (prev !== location.pathname) {
      const prevDepth = getRouteDepth(prev);
      const nextDepth = getRouteDepth(location.pathname);
      if (nextDepth > prevDepth) {
        setTransitionClass('page-enter-forward');
      } else if (nextDepth < prevDepth) {
        setTransitionClass('page-enter-back');
      } else {
        setTransitionClass('page-enter-tab');
      }
      prevPathRef.current = location.pathname;
    }
  }, [location.pathname]);

  useEffect(() => {
    if (settingsOpen) {
      setProfileName(user?.name || '');
      setOverdueDays(String(user?.overdueDaysThreshold || 30));
    }
  }, [settingsOpen, user]);

  const isHome = location.pathname === '/';
  const currentMeta =
    ROUTE_KEYS.find((r) =>
      r.exact ? location.pathname === r.path : location.pathname.startsWith(r.path)
    ) || ROUTE_KEYS[0];

  const firstName = (user?.name || '').split(' ')[0];
  const initials = (user?.name || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (profileName.trim().length < 2) {
      showToast(t('auth.nameMinError'), 'error');
      return;
    }
    const daysNum = Number(overdueDays);
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 3650) {
      showToast(t('errors.generic'), 'error');
      return;
    }

    setSavingProfile(true);
    try {
      await updateSettings({ name: profileName.trim(), overdueDaysThreshold: daysNum });
      triggerHaptic(10);
      showToast(t('settings.savedToast'));
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const response = await api.get('/transactions/export', {
        params: { lang: language === 'ne' ? 'ne' : 'en' },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `hisab-saathi-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast(t('settings.exportAllToast'));
    } catch (err) {
      showToast(getErrorMessage(err, t('transactions.csvExportFailed')), 'error');
    } finally {
      setExporting(false);
    }
  };

  const setThemeChoice = (choice) => {
    triggerHaptic(8);
    if (choice === 'system') {
      resetToSystem();
      return;
    }
    if (choice === 'light') {
      if (preference === 'system') {
        localStorage.setItem('khata_theme', 'light');
      }
      if (document.documentElement.getAttribute('data-theme') !== 'light') {
        toggleTheme();
      }
    } else if (choice === 'dark') {
      if (document.documentElement.getAttribute('data-theme') !== 'dark') {
        toggleTheme();
      }
    }
  };

  const currentThemeAttr =
    preference === 'system'
      ? 'system'
      : document.documentElement.getAttribute('data-theme') || preference;

  const activeCol = getActiveTabColumn(location.pathname);

  return (
    <div className="app-viewport">
      <div className="app-frame">
        <header className="app-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="app-brand-mark" aria-hidden="true">
              <BookOpen size={19} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1 className="app-header-title">
                {isHome ? `${t(getGreetingKey())}, ${firstName}` : t(currentMeta.key)}
              </h1>
              <div className="app-header-sub">
                {t('app.name')} · {calendarType === 'BS' ? t('dates.bsSuffix') : 'NPR'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.76rem' }}
              onClick={() => {
                triggerHaptic(8);
                setLanguage(language === 'ne' ? 'en' : 'ne');
              }}
              aria-label={t('settings.language')}
            >
              {language === 'ne' ? 'EN' : 'नेपाली'}
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setSettingsOpen(true)}
              style={{
                background: 'var(--primary-tint)',
                color: 'var(--primary)',
                borderColor: 'var(--border)',
                fontWeight: 700,
                fontSize: '0.82rem',
                overflow: 'hidden',
                padding: 0,
              }}
              aria-label={t('settings.openAria')}
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                initials
              )}
            </button>
          </div>
        </header>

        <main key={location.pathname} className={`app-body ${transitionClass}`}>
          <Outlet />
        </main>

        <nav className="bottom-tab-bar" aria-label={t('nav.primaryNav')}>
          <div
            className="tab-indicator"
            style={{ transform: `translateX(calc(${activeCol} * 100%))` }}
            aria-hidden="true"
          />

          <NavLink
            to="/"
            end
            onClick={() => triggerHaptic(6)}
            className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}
          >
            <Home size={20} />
            <span>{t('nav.home')}</span>
          </NavLink>

          <NavLink
            to="/transactions"
            onClick={() => triggerHaptic(6)}
            className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}
          >
            <ArrowLeftRight size={20} />
            <span>{t('nav.activity')}</span>
          </NavLink>

          <div className="tab-fab-slot">
            <button
              type="button"
              className={`fab-btn ${isAddOpen ? 'fab-open' : ''}`}
              onClick={() => {
                triggerHaptic(10);
                onNewTransaction();
              }}
              aria-label={t('nav.addTransaction')}
            >
              <Plus size={24} strokeWidth={2.5} />
            </button>
          </div>

          <NavLink
            to="/people"
            onClick={() => triggerHaptic(6)}
            className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}
          >
            <Users size={20} />
            <span>{t('nav.people')}</span>
          </NavLink>

          <NavLink
            to="/analytics"
            onClick={() => triggerHaptic(6)}
            className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}
          >
            <BarChart3 size={20} />
            <span>{t('nav.insights')}</span>
          </NavLink>
        </nav>
      </div>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('settings.title')}>
        {/* Profile Photo Upload */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: 12,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              className="avatar-circle"
              style={{ width: 52, height: 52, overflow: 'hidden', background: 'var(--primary-tint)', color: 'var(--primary)' }}
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                initials
              )}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.profilePhoto')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {user?.name}
              </div>
            </div>
          </div>

          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setSavingAvatar(true);
              try {
                const compressed = await compressImageToDataUrl(file, { maxWidth: 400, quality: 0.82 });
                await updateSettings({ avatar: compressed });
                triggerHaptic(10);
                showToast(t('settings.photoUpdatedToast'));
              } catch (err) {
                showToast(getErrorMessage(err, t('form.screenshotError')), 'error');
              } finally {
                setSavingAvatar(false);
                e.target.value = '';
              }
            }}
          />

          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={savingAvatar}
              onClick={() => avatarInputRef.current?.click()}
            >
              {savingAvatar ? <span className="btn-spinner" /> : <Camera size={14} />}
              {t('settings.uploadPhoto')}
            </button>
            {user?.avatar && (
              <button
                type="button"
                className="icon-btn"
                style={{ width: 36, height: 36, color: 'var(--error)' }}
                disabled={savingAvatar}
                aria-label={t('settings.removePhoto')}
                onClick={async () => {
                  setSavingAvatar(true);
                  try {
                    await updateSettings({ avatar: '' });
                    showToast(t('settings.photoRemovedToast'));
                  } catch (err) {
                    showToast(getErrorMessage(err), 'error');
                  } finally {
                    setSavingAvatar(false);
                  }
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveProfile} style={{ marginBottom: 16 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="settings-name">
              {t('settings.displayName')}
            </label>
            <input
              id="settings-name"
              type="text"
              className="form-control"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              required
            />
          </div>

          <div className="form-row" style={{ alignItems: 'end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="settings-overdue">
                {t('settings.overdueDays')}
              </label>
              <input
                id="settings-overdue"
                type="number"
                min="1"
                max="3650"
                className="form-control num"
                value={overdueDays}
                onChange={(e) => setOverdueDays(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? <span className="btn-spinner" /> : t('settings.updateProfile')}
            </button>
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)', marginTop: 6 }}>
            {t('settings.signedInAs', { email: user?.email })}
          </div>
        </form>

        {/* Language Switcher */}
        <div className="form-group">
          <label className="form-label">{t('settings.language')}</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${language === 'en' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                triggerHaptic(8);
                setLanguage('en');
              }}
            >
              English (EN)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${language === 'ne' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                triggerHaptic(8);
                setLanguage('ne');
              }}
            >
              नेपाली (NE)
            </button>
          </div>
        </div>

        {/* Theme Switcher */}
        <div className="form-group">
          <label className="form-label">{t('settings.theme')}</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${currentThemeAttr === 'light' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setThemeChoice('light')}
            >
              <Sun size={15} /> {t('settings.light')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${currentThemeAttr === 'dark' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setThemeChoice('dark')}
            >
              <Moon size={15} /> {t('settings.dark')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${currentThemeAttr === 'system' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setThemeChoice('system')}
            >
              <Monitor size={15} /> {t('settings.system')}
            </button>
          </div>
        </div>

        {/* Preferences List */}
        <div className="settings-list" style={{ marginBottom: 16 }}>
          <div className="settings-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.nepaliDigits')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('settings.nepaliDigitsDesc')}
              </div>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${useNepaliDigits ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                triggerHaptic(8);
                setNepaliDigits(!useNepaliDigits);
              }}
              aria-pressed={useNepaliDigits}
            >
              {useNepaliDigits ? t('settings.on') : t('settings.off')}
            </button>
          </div>

          <div className="settings-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.calendarMode')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('settings.calendarDesc')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${calendarType === 'AD' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  triggerHaptic(8);
                  setCalendarType('AD');
                }}
              >
                AD
              </button>
              <button
                type="button"
                className={`btn btn-sm ${calendarType === 'BS' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  triggerHaptic(8);
                  setCalendarType('BS');
                }}
              >
                {localizeDigits('BS', false)}
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.reduceAnimations')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('settings.reduceAnimationsDesc')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${reduceMotionPref === null ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '4px 8px', fontSize: 'var(--fs-xs)' }}
                onClick={() => setReduceAnimations(null)}
              >
                {t('settings.auto')}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${reduceMotionPref === true ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '4px 8px', fontSize: 'var(--fs-xs)' }}
                onClick={() => setReduceAnimations(true)}
              >
                {t('settings.on')}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${reduceMotionPref === false ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '4px 8px', fontSize: 'var(--fs-xs)' }}
                onClick={() => setReduceAnimations(false)}
              >
                {t('settings.off')}
              </button>
            </div>
          </div>

          <div className="settings-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.haptics')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('settings.hapticsDesc')}
              </div>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${hapticsEnabled ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setHapticsEnabled(!hapticsEnabled)}
              aria-pressed={hapticsEnabled}
            >
              {hapticsEnabled ? t('settings.on') : t('settings.off')}
            </button>
          </div>

          <div className="settings-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--fs-support)' }}>
                {t('settings.currency')}
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('app.currencyDesc')}
              </div>
            </div>
            <span className="badge badge-neutral">{t('app.currencyLabel')}</span>
          </div>

          {import.meta.env.DEV && (
            <div className="settings-row">
              <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600 }}>
                {t('settings.devPseudoMode')}
              </div>
              <button
                type="button"
                className={`btn btn-sm ${language === 'pseudo' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setLanguage(language === 'pseudo' ? 'en' : 'pseudo')}
              >
                {language === 'pseudo' ? t('settings.on') : t('settings.off')}
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%' }}
            onClick={handleExportAll}
            disabled={exporting}
          >
            {exporting ? <span className="btn-spinner" /> : <Download size={17} />}
            {exporting ? t('settings.exporting') : t('settings.exportAll')}
          </button>

          <button
            type="button"
            className="btn btn-danger"
            style={{ width: '100%' }}
            onClick={() => {
              setSettingsOpen(false);
              logout();
            }}
          >
            <LogOut size={17} />
            {t('settings.signOut')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
