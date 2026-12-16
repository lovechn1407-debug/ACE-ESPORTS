import React, { useEffect, useState } from 'react';
import { ref, get, update, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import {
  checkPushMessagingSupported,
  getBrowserNotificationPermission,
  resolveVapidPublicKey,
  syncPushTokenForUser,
} from '../../utils/pushNotifications';

interface NotificationsModalProps {
  onClose: () => void;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: number;
  imageUrl?: string;
  sentByMaster?: boolean;
}

const NotificationsModal: React.FC<NotificationsModalProps> = ({ onClose }) => {
  const { currentUser, userProfile } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [canPromptPush, setCanPromptPush] = useState(false);
  const [pushEnabling, setPushEnabling] = useState(false);

  useEffect(() => {
    let active = true;
    if (!currentUser || userProfile?.notificationsEnabled === false) {
      setCanPromptPush(false);
      return;
    }
    if (getBrowserNotificationPermission() !== 'default') {
      setCanPromptPush(false);
      return;
    }
    Promise.all([checkPushMessagingSupported(), resolveVapidPublicKey()])
      .then(([supported, vapidKey]) => {
        if (active) {
          setCanPromptPush(Boolean(supported && vapidKey));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentUser, userProfile?.notificationsEnabled]);

  const handleEnableDevicePush = async () => {
    if (!currentUser || pushEnabling) return;
    setPushEnabling(true);
    try {
      const res = await syncPushTokenForUser(currentUser.uid, true);
      if (res.permission !== 'default') {
        setCanPromptPush(false);
      }
    } finally {
      setPushEnabling(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const fetchNotifications = async () => {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const globalRef = ref(db, 'notifications');
        const userRef = ref(db, `users/${currentUser.uid}/notifications`);

        const [globalSnap, userSnap] = await Promise.all([
          get(globalRef),
          get(userRef),
        ]);

        const list: NotificationItem[] = [];

        if (globalSnap.exists()) {
          Object.entries(globalSnap.val()).forEach(([id, val]: any) => {
            list.push({ id: `global-${id}`, ...val });
          });
        }

        if (userSnap.exists()) {
          Object.entries(userSnap.val()).forEach(([id, val]: any) => {
            list.push({ id: `user-${id}`, ...val });
          });
        }

        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setNotifications(list);

        await update(ref(db, `users/${currentUser.uid}`), {
          lastCheckedNotifications: serverTimestamp(),
        });
      } catch (err) {
        console.error('Error fetching notifications:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();
  }, [currentUser]);

  const formatDate = (ts: number) => {
    if (!ts) return '';
    const date = new Date(ts);
    return date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="position-fixed top-0 start-0 w-100 h-100"
      style={{
        zIndex: 1055,
        background: 'rgba(0, 0, 0, 0.74)',
        backdropFilter: 'blur(7px)',
        WebkitBackdropFilter: 'blur(7px)',
      }}
    >
      {/* Bottom Sheet */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          maxHeight: '90vh',
          background: '#0D1526',
          border: 'none',
          borderRadius: '16px 16px 0 0',
          display: 'flex',
          flexDirection: 'column',
          animation: 'mhSlideUp 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
          overflow: 'hidden',
          boxShadow: '0 -12px 38px rgba(0, 0, 0, 0.55)',
        }}
      >
        {/* Drag handle */}
        <div
          style={{
            width: '38px',
            height: '3.5px',
            background: 'rgba(255, 255, 255, 0.22)',
            borderRadius: '99px',
            margin: '10px auto 0',
            flexShrink: 0,
          }}
        />

        {/* Sheet Header */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px 14px',
            background:
              'radial-gradient(circle at 12% 0%, rgba(250, 204, 21, 0.14) 0%, transparent 55%)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(250, 204, 21, 0.14)',
                color: '#FACC15',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.05rem',
                flexShrink: 0,
              }}
            >
              <i className="bi bi-bell-fill"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    color: '#F8FAFC',
                    letterSpacing: '-0.01em',
                  }}
                >
                  Notifications
                </span>
                {!loading && notifications.length > 0 && (
                  <span
                    style={{
                      background: 'rgba(250, 204, 21, 0.18)',
                      color: '#FACC15',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '999px',
                    }}
                  >
                    {notifications.length}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '1px' }}>
                Match updates, alerts &amp; official announcements
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: 'none',
              color: '#CBD5E1',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <i className="bi bi-x-lg" style={{ fontSize: '0.78rem' }}></i>
          </button>
        </div>

        {/* Scrollable List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '4px 14px 20px',
          }}
        >
          {canPromptPush && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 12px',
                marginBottom: '10px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, rgba(250, 204, 21, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#FDE68A' }}>
                  Turn on instant phone alerts
                </div>
                <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '1px' }}>
                  Get Room ID, password &amp; payout notifications even when closed
                </div>
              </div>
              <button
                type="button"
                onClick={handleEnableDevicePush}
                disabled={pushEnabling}
                style={{
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 11px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  background: '#FACC15',
                  color: '#0F172A',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {pushEnabling ? 'Enabling...' : 'Enable'}
              </button>
            </div>
          )}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px 12px' }}>
              <div className="spinner-border spinner-border-sm text-warning" role="status"></div>
              <span className="ms-2 text-secondary small">Loading alerts...</span>
            </div>
          ) : notifications.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {notifications.map((notif) => {
                const isOfficial = notif.id.startsWith('global');
                return (
                  <div
                    key={notif.id}
                    style={{
                      position: 'relative',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: 'none',
                      background: isOfficial
                        ? 'linear-gradient(135deg, rgba(250, 204, 21, 0.1) 0%, rgba(255, 255, 255, 0.035) 55%, rgba(255, 255, 255, 0.025) 100%)'
                        : 'rgba(255, 255, 255, 0.04)',
                    }}
                  >
                    {notif.imageUrl && (
                      <div
                        style={{
                          width: '100%',
                          maxHeight: '190px',
                          overflow: 'hidden',
                          position: 'relative',
                        }}
                      >
                        <img
                          src={notif.imageUrl}
                          alt={notif.title || 'Announcement'}
                          style={{
                            width: '100%',
                            height: 'auto',
                            maxHeight: '190px',
                            objectFit: 'cover',
                            display: 'block',
                            WebkitMaskImage:
                              'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 82%, rgba(0,0,0,0) 100%)',
                            maskImage:
                              'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 52%, rgba(0,0,0,0.45) 82%, rgba(0,0,0,0) 100%)',
                          }}
                        />
                      </div>
                    )}

                    <div
                      style={{
                        position: 'relative',
                        padding: notif.imageUrl ? '4px 14px 14px' : '13px 14px',
                        marginTop: notif.imageUrl ? '-18px' : '0',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '10px',
                          marginBottom: '6px',
                        }}
                      >
                        <h6
                          style={{
                            margin: 0,
                            fontSize: '0.9rem',
                            fontWeight: 700,
                            color: '#F8FAFC',
                            lineHeight: 1.3,
                          }}
                        >
                          {notif.title}
                        </h6>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            color: '#64748B',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                            marginTop: '2px',
                          }}
                        >
                          {formatDate(notif.timestamp)}
                        </span>
                      </div>

                      <p
                        style={{
                          fontSize: '0.8rem',
                          color: '#CBD5E1',
                          lineHeight: 1.5,
                          margin: 0,
                          whiteSpace: 'pre-line',
                        }}
                      >
                        {notif.message}
                      </p>

                      {isOfficial && (
                        <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                          <span
                            style={{
                              fontSize: '0.63rem',
                              color: '#FACC15',
                              background: 'rgba(250, 204, 21, 0.12)',
                              border: 'none',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontWeight: 700,
                              letterSpacing: '0.02em',
                            }}
                          >
                            <i className="bi bi-megaphone-fill me-1"></i>
                            {notif.sentByMaster ? 'Platform Broadcast' : 'Official Announcement'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                color: '#64748B',
                padding: '54px 16px',
              }}
            >
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '14px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.4rem',
                  color: '#64748B',
                  marginBottom: '12px',
                }}
              >
                <i className="bi bi-bell-slash"></i>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#CBD5E1', marginBottom: '4px' }}>
                No notifications yet
              </div>
              <small style={{ color: '#64748B', fontSize: '0.75rem' }}>
                We&apos;ll alert you when there is news or match updates.
              </small>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 16px',
            background: 'rgba(13, 21, 38, 0.94)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="btn-custom btn-custom-secondary w-100"
            onClick={onClose}
            style={{ borderRadius: '9px', border: 'none', fontSize: '0.82rem', padding: '10px' }}
          >
            Close Notifications
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotificationsModal;
