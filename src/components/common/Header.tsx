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
  onOpenNotifications
}) => {
  const { userProfile } = useAuth();
  const { settings } = useSettings();

  return (
    <header className="v2-header">
      <div className="v2-header-inner">
        <div className="v2-brand-wrap">
          {showBack && onBack ? (
            <button className="v2-back-btn" onClick={onBack} aria-label="Go Back">
              <i className="bi bi-arrow-left"></i>
            </button>
          ) : (
            <div className="v2-header-logo-wrap">
              <img
                src={settings.logoUrl || 'https://ui-avatars.com/api/?name=AE&background=0F172A&color=FACC15&bold=true'}
                alt="Logo"
                className="v2-header-logo"
              />
              <span className="v2-header-online-dot" />
            </div>
          )}

          {showBack ? (
            <div className="v2-brand-title">{title}</div>
          ) : (
            <div style={{ minWidth: 0 }}>
              <div className="v2-brand-title">
                {settings?.appName || 'ACE ESPORTS'}
              </div>
              <div className="v2-brand-sub">
                <span>{userProfile?.displayName || 'Guest'}</span>
              </div>
            </div>
          )}
        </div>

        <div className="v2-header-actions">
          {userProfile && (
            <>
              <button
                className="v2-notif-btn"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                title="Notifications"
              >
                <i className="bi bi-bell-fill"></i>
                <span className="v2-notif-dot"></span>
              </button>

              <button
                className="v2-wallet-pill"
                onClick={() => onNavigateSection && onNavigateSection('wallet-section')}
                title="Open Wallet"
              >
                <span>₹{userProfile.balance != null ? userProfile.balance.toFixed(2) : '0.00'}</span>
                <span className="v2-wallet-plus">
                  <i className="bi bi-plus-lg"></i>
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
