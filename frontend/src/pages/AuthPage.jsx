import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/SettingsContext';
import { getErrorMessage } from '../api/client';

export default function AuthPage() {
  const { login, register } = useAuth();
  const { language, setLanguage } = useAppSettings();
  const { t } = useTranslation();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const nextErr = {};
    if (mode === 'register' && name.trim().length < 2) {
      nextErr.name = t('auth.nameMinError');
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErr.email = t('auth.emailInvalidError');
    }
    if (!password) {
      nextErr.password = t('auth.passwordRequiredError');
    } else if (mode === 'register' && password.length < 6) {
      nextErr.password = t('auth.passwordMinError');
    }

    if (Object.keys(nextErr).length > 0) {
      setFieldErrors(nextErr);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password, language === 'ne' ? 'ne' : 'en');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="app-brand-mark" style={{ width: 42, height: 42 }}>
              <BookOpen size={21} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 'var(--fs-page)', fontWeight: 700 }}>
                {t('app.name')}
              </h1>
              <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--text-secondary)' }}>
                {t('app.tagline')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className={`btn btn-sm ${language === 'en' ? 'btn-primary' : 'btn-outline'}`}
              style={{ minHeight: 34, padding: '4px 9px', fontSize: '0.75rem' }}
              onClick={() => setLanguage('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`btn btn-sm ${language === 'ne' ? 'btn-primary' : 'btn-outline'}`}
              style={{ minHeight: 34, padding: '4px 9px', fontSize: '0.75rem' }}
              onClick={() => setLanguage('ne')}
            >
              नेपाली
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            background: 'var(--bg-secondary)',
            padding: 4,
            borderRadius: 'var(--radius-md)',
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('login');
              setError('');
              setFieldErrors({});
            }}
          >
            {t('auth.signIn')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('register');
              setError('');
              setFieldErrors({});
            }}
          >
            {t('auth.createAccount')}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <div className="form-group">
              <label className="form-label" htmlFor="auth-name">
                {t('auth.fullName')}
              </label>
              <input
                id="auth-name"
                type="text"
                className="form-control"
                placeholder={t('auth.fullNamePlaceholder')}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
                required
              />
              {fieldErrors.name && (
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--error)' }}>
                  {fieldErrors.name}
                </span>
              )}
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="auth-email">
              {t('auth.email')}
            </label>
            <input
              id="auth-email"
              type="email"
              className="form-control"
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              required
            />
            {fieldErrors.email && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--error)' }}>
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="auth-password">
              {t('auth.password')}
            </label>
            <div className="input-with-icon">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                className="form-control"
                placeholder={
                  mode === 'register'
                    ? t('auth.passwordPlaceholderRegister')
                    : t('auth.passwordPlaceholderLogin')
                }
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
                required
              />
              <button
                type="button"
                className="input-icon-btn"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fieldErrors.password && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--error)' }}>
                {fieldErrors.password}
              </span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 6 }}
            disabled={submitting}
          >
            {submitting
              ? t('auth.pleaseWait')
              : mode === 'login'
              ? t('auth.signIn')
              : t('auth.createAccount')}
          </button>
        </form>
      </div>
    </div>
  );
}
