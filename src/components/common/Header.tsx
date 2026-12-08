import React from 'react';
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
  const { userProfile, isAdmin } = useAuth();
  const { settings } = useSettings();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);
  const headerLogoSrc = settings.logoUrl || makeSvgPlaceholder(settings?.appName || 'G', 64, 64);

  return (
    <header className="app-header">
      {!showBack && (
        <div className="header-logo-reflection" aria-hidden="true">
          <img src={headerLogoSrc} alt="" />
        </div>
      )}

      <div className="header-left">
        {showBack && onBack ? (
          <button className="header-back-button" onClick={onBack} aria-label="Go Back">
            <i className="bi bi-arrow-left" style={{ fontSize: '1.2rem' }}></i>
          </button>
        ) : (
          <div className="header-logo-wrap">
            <img
              src={headerLogoSrc}
              alt="Logo"
              className="header-logo"
            />
          </div>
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
