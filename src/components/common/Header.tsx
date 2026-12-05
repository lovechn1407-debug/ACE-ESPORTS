import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';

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
  const { userProfile, isAdmin } = useAuth();
  const { settings } = useSettings();
  const isBlocked = Boolean(userProfile?.status === 'blocked' && !isAdmin);

  return (
    <header className="app-header">
      <div className="header-left">
        {showBack && onBack ? (
          <button className="header-back-button" onClick={onBack} aria-label="Go Back">
            <i className="bi bi-arrow-left" style={{ fontSize: '1.2rem' }}></i>
          </button>
        ) : (
          <img
            src={settings.logoUrl || 'https://via.placeholder.com/40/FFFFFF/0F172A?text=G'}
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
              <span className="notification-badge"></span>
            </button>

            <button
              className="wallet-chip"
              disabled={isBlocked}
              onClick={() => !isBlocked && onNavigateSection && onNavigateSection('wallet-section')}
              style={
                isBlocked
                  ? {
                      background: 'rgba(239, 68, 68, 0.16)',
                      border: '1px solid rgba(239, 68, 68, 0.5)',
                      boxShadow: 'none',
                      cursor: 'not-allowed',
                    }
                  : undefined
              }
              title={isBlocked ? 'Wallet disabled: Account blocked' : 'Open Wallet'}
            >
              <i
                className={isBlocked ? 'bi bi-lock-fill' : 'bi bi-wallet-fill'}
                style={isBlocked ? { color: '#EF4444' } : undefined}
              ></i>
              <span
                className="wallet-chip-amount"
                style={isBlocked ? { color: '#EF4444' } : undefined}
              >
                ₹{userProfile.balance != null ? userProfile.balance.toFixed(2) : '0.00'}
              </span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default Header;
