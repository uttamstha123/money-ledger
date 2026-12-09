import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';

const ToastContext = createContext(null);

function SwipeableToast({ item, onDismiss, closeLabel }) {
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef(null);

  const onPointerDown = (e) => {
    if (e.target.closest('button')) return;
    startXRef.current = e.clientX;
  };
  const onPointerMove = (e) => {
    if (startXRef.current === null) return;
    setDragX(e.clientX - startXRef.current);
  };
  const onPointerUp = () => {
    if (startXRef.current === null) return;
    startXRef.current = null;
    if (Math.abs(dragX) > 65) {
      onDismiss(item.id);
    } else {
      setDragX(0);
    }
  };

  return (
    <div
      className={`toast ${item.type}`}
      style={
        dragX !== 0
          ? {
              transform: `translateX(${dragX}px)`,
              opacity: Math.max(0.2, 1 - Math.abs(dragX) / 140),
            }
          : undefined
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="status"
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        {item.type === 'success' ? (
          <span className="success-check-wrap" style={{ color: 'var(--success)' }}>
            <CheckCircle2 size={17} />
          </span>
        ) : (
          <AlertCircle size={17} style={{ color: 'var(--error)' }} />
        )}
        <span>{item.message}</span>
      </span>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        style={{
          background: 'none',
          border: 'none',
          color: 'inherit',
          opacity: 0.75,
          cursor: 'pointer',
          padding: 4,
          display: 'inline-flex',
        }}
        aria-label={closeLabel}
      >
        <X size={16} />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => removeToast(id), 3600);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-stack">
        {toasts.map((item) => (
          <SwipeableToast
            key={item.id}
            item={item}
            onDismiss={removeToast}
            closeLabel={t('common.closeToast')}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
