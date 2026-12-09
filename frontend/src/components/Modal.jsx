import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useAppSettings } from '../context/SettingsContext';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({ open, onClose, title, variant = 'sheet', children }) {
  const { t } = useTranslation();
  const { reducedMotion } = useAppSettings();

  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);

  const startYRef = useRef(null);
  const startTimeRef = useRef(0);
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const closeTimerRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Keep latest onClose without re-triggering focus effects on parent re-renders
  onCloseRef.current = onClose;

  const requestClose = useCallback(() => {
    if (reducedMotion) {
      setClosing(false);
      setRendered(false);
      onCloseRef.current();
      return;
    }
    setClosing(true);
    clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setClosing(false);
      setRendered(false);
      onCloseRef.current();
    }, 140);
  }, [reducedMotion]);

  useEffect(() => {
    if (open) {
      clearTimeout(closeTimerRef.current);
      setClosing(false);
      setRendered(true);
      setDragY(0);
    } else if (rendered && !closing) {
      setRendered(false);
    }
  }, [open]);

  // Only run initial focus & keyboard listener when rendered state changes
  useEffect(() => {
    if (!rendered) return undefined;
    previousFocusRef.current = document.activeElement;

    const focusTimer = setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      // Focus the panel itself or first input/control without stealing from an already-focused child
      if (panel.contains(document.activeElement)) return;
      const firstInput = panel.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled])');
      if (firstInput) {
        firstInput.focus();
      } else {
        panel.focus();
      }
    }, 20);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [rendered, requestClose]);

  useEffect(() => () => clearTimeout(closeTimerRef.current), []);

  if (!rendered) return null;

  const handleDragStart = (e) => {
    if (variant === 'dialog') return;
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
  };

  const handleDragMove = (e) => {
    if (startYRef.current === null) return;
    const dy = e.clientY - startYRef.current;
    if (dy > 0) setDragY(dy);
  };

  const handleDragEnd = () => {
    if (startYRef.current === null) return;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = dragY / elapsed;
    startYRef.current = null;
    if (dragY > 85 || velocity > 0.45) {
      requestClose();
    } else {
      setDragY(0);
    }
  };

  const backdropOpacity = dragY > 0 ? Math.max(0.12, 1 - dragY / 300) : undefined;

  return (
    <div
      className={`sheet-backdrop ${closing ? 'sheet-closing' : ''}`}
      style={backdropOpacity !== undefined ? { opacity: backdropOpacity } : undefined}
      onMouseDown={requestClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`sheet-panel ${variant === 'dialog' ? 'dialog-mode' : ''} ${
          closing ? 'sheet-closing' : ''
        }`}
        style={
          dragY > 0 && !closing
            ? { transform: `translateY(${dragY}px)`, transition: 'none' }
            : undefined
        }
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {variant !== 'dialog' && (
          <div
            className="sheet-drag-zone"
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
          >
            <div className="sheet-handle" />
          </div>
        )}
        <div className="sheet-header">
          <h3 className="sheet-title">{title}</h3>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 38, height: 38 }}
            onClick={requestClose}
            aria-label={t('common.closeModal')}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
