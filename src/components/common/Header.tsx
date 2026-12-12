import React, { useEffect, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { isBanActive } from '../../utils/banStatus';
import { makeSvgPlaceholder } from '../../utils/imageCache';
import walletChipBg from '../../assets/wallet_chip_bg.png';

interface HeaderProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  onNavigateSection?: (section: string) => void;
  onOpenNotifications?: () => void;
}

const Header: React.FC<HeaderProps> = ({
  title,
  showBack = false,
  onBack,
  onNavigateSection,
  onOpenNotifications,
}) => {
  const { userProfile, isAdmin, currentUser } = useAuth();
  const { settings } = useSettings();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);
  const headerLogoSrc = settings.logoUrl || makeSvgPlaceholder(settings?.appName || 'G', 64, 64);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!currentUser) {
      setUnreadCount(0);
      return;
    }

    const lastChecked = Number(userProfile?.lastCheckedNotifications || 0);
    let globalUnread = 0;
    let userUnread = 0;
    const emit = () => setUnreadCount(globalUnread + userUnread);

    const collect = (snapshot: any) => {
      let count = 0;
      snapshot.forEach((child: any) => {
        const ts = Number(child.val()?.timestamp || 0);
        if (ts > lastChecked) count += 1;
      });
      return count;
    };

    const unsubGlobal = onValue(ref(db, 'notifications'), (snapshot) => {
      globalUnread = collect(snapshot);
      emit();
    });
    const unsubUser = onValue(ref(db, `users/${currentUser.uid}/notifications`), (snapshot) => {
      userUnread = collect(snapshot);
      emit();
    });

    return () => {
      unsubGlobal();
      unsubUser();
    };
  }, [currentUser, userProfile?.lastCheckedNotifications]);

  return (
    <header className="app-header">
      {!showBack && (
        <div className="header-logo-glow" aria-hidden="true">
          <img src={headerLogoSrc} alt="" />
        </div>
      )}

      <div className="header-left">
        {showBack && onBack ? (
          <button className="header-back-button" onClick={onBack} aria-label="Go Back">
            <i className="bi bi-arrow-left" style={{ fontSize: '1.2rem' }}></i>
          </button>
        ) : (
          <img
            src={headerLogoSrc}
            alt="Logo"
            className="header-logo"
          />
        )}

        {showBack ? (
          <div className="header-game-title">{title}</div>
        ) : (
          <div className="header-title">
            <span className="header-brand-name">
              {settings?.appName || 'ACE ESPORTS'}
            </span>
            <span className="header-user-name">
              {userProfile?.displayName || 'Guest'}
            </span>
          </div>
        )}
      </div>

      <div className="header-right">
        {userProfile && (
          <>
            <button
              className="notification-icon"
              onClick={onOpenNotifications}
              aria-label="Notifications"
            >
              <i className="bi bi-bell-fill"></i>
              {unreadCount > 0 && (
                <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>

            <button
              className="wallet-chip"
              disabled={isBlocked}
              onClick={() => !isBlocked && onNavigateSection && onNavigateSection('wallet-section')}
              style={{
                backgroundImage: `url(${walletChipBg})`,
                ...(isBlocked ? { cursor: 'not-allowed' } : {}),
              }}
              title={isBlocked ? 'Wallet disabled: Account blocked' : 'Open Wallet'}
            >
              <i
                className={isBlocked ? 'bi bi-lock-fill' : 'bi bi-wallet-fill'}
                style={isBlocked ? { color: '#DC2626' } : undefined}
              ></i>
              <span
                className="wallet-chip-amount"
                style={isBlocked ? { color: '#DC2626' } : undefined}
              >
                {!isBlocked && (
                  <img src="/images/diamond.png" alt="" className="wallet-chip-diamond" draggable={false} />
                )}
                {userProfile.balance != null ? userProfile.balance.toFixed(2) : '0.00'}
              </span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default Header;
