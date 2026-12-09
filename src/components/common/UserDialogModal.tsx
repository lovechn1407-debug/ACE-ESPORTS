import React, { useEffect, useState } from 'react';
import {
  type UserPopupRequest,
  type UserPopupTone,
  dismissTopUserPopup,
  showUserAlert,
  subscribeUserPopups,
} from '../../utils/userPopup';

const TONE_META: Record<UserPopupTone, { icon: string; color: string; bg: string }> = {
  error: {
    icon: 'bi-exclamation-circle',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.14)',
  },
  warning: {
    icon: 'bi-exclamation-triangle',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.15)',
  },
  success: {
    icon: 'bi-check-circle',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.15)',
  },
  info: {
    icon: 'bi-info-circle',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.15)',
  },
};

const UserDialogModal: React.FC = () => {
  const [queue, setQueue] = useState<UserPopupRequest[]>([]);
  const activePopup = queue[0] || null;

  useEffect(() => {
    const unsub = subscribeUserPopups(setQueue);

    // Override native browser alert while User Panel is active so no white/web popups ever appear
    const nativeAlert = window.alert;
    window.alert = (message?: unknown) => {
      void showUserAlert(message == null ? '' : String(message));
    };

    return () => {
      window.alert = nativeAlert;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!activePopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissTopUserPopup(false);
      } else if (e.key === 'Enter') {
        dismissTopUserPopup(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopup]);

  if (!activePopup) return null;

  const toneStyle = TONE_META[activePopup.tone] || TONE_META.info;
  const isDestructive = activePopup.kind === 'confirm' && activePopup.tone === 'error';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-box-popup-title"
      onClick={() => dismissTopUserPopup(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2200,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '340px',
          background: '#0D1117',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '22px',
          padding: '26px 22px 22px',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
          animation: 'userBoxPopupIn 0.18s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div
          style={{
            width: '50px',
            height: '50px',
            borderRadius: '999px',
            background: toneStyle.bg,
            color: toneStyle.color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
            fontSize: '1.35rem',
          }}
        >
          <i className={`bi ${toneStyle.icon}`} />
        </div>

        <h4
          id="user-box-popup-title"
          style={{
            margin: '0 0 8px',
            fontSize: '1.08rem',
            fontWeight: 800,
            color: '#F8FAFC',
            letterSpacing: '-0.015em',
            lineHeight: 1.3,
          }}
        >
          {activePopup.title}
        </h4>

        <p
          style={{
            margin: '0 0 22px',
            fontSize: '0.84rem',
            color: '#94A3B8',
            lineHeight: 1.55,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {activePopup.message}
        </p>

        {activePopup.kind === 'confirm' ? (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={() => dismissTopUserPopup(false)}
              style={{
                flex: 1,
                border: 'none',
                borderRadius: '13px',
                padding: '12px 14px',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#CBD5E1',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {activePopup.cancelLabel}
            </button>
            <button
              type="button"
              onClick={() => dismissTopUserPopup(true)}
              style={{
                flex: 1,
                border: 'none',
                borderRadius: '13px',
                padding: '12px 14px',
                background: isDestructive ? '#EF4444' : '#F8FAFC',
                color: isDestructive ? '#FFFFFF' : '#090D16',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {activePopup.confirmLabel}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => dismissTopUserPopup(true)}
            style={{
              width: '100%',
              border: 'none',
              borderRadius: '13px',
              padding: '12px 16px',
              background: '#F8FAFC',
              color: '#090D16',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {activePopup.confirmLabel}
          </button>
        )}
      </div>

      <style>{`
        @keyframes userBoxPopupIn {
          from { opacity: 0; transform: scale(0.94); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
};

export default UserDialogModal;
