import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { isBanActive } from '../../utils/banStatus';
import { FFIcon, FFIndiaLogo, FF_ICON } from './FFSprite';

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
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);

  return (
    <header className="app-header">
      <div className="header-left">
        {showBack && onBack ? (
          <button className="header-back-button" onClick={onBack} aria-label="Go Back">
            <i className="bi bi-arrow-left" style={{ fontSize: '1.15rem' }}></i>
          </button>
        ) : settings.logoUrl ? (
          <img
            src={settings.logoUrl}
            alt="Logo"
            className="header-logo"
          />
        ) : (
          <FFIndiaLogo height={24} />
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
              <FFIcon slot={FF_ICON.BELL} size={20} label="Notifications" />
              <span className="notification-badge"></span>
            </button>

            <button
              className="wallet-chip"
              disabled={isBlocked}
              onClick={() => !isBlocked && onNavigateSection && onNavigateSection('wallet-section')}
              style={isBlocked ? { cursor: 'not-allowed', opacity: 0.6 } : undefined}
              title={isBlocked ? 'Wallet disabled: Account blocked' : 'Open Wallet'}
            >
              {isBlocked ? (
                <FFIcon slot={FF_ICON.WARNING} size={18} label="Locked" />
              ) : (
                <FFIcon slot={FF_ICON.GOLD_COIN} size={20} label="Balance" />
              )}
              <span
                className="wallet-chip-amount"
                style={isBlocked ? { color: '#F87171' } : undefined}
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
