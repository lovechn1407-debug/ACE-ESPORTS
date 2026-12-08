import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import { FFIcon, FF_ICON } from './FFSprite';

interface BottomNavProps {
  activeSection: string;
  onSelectSection: (section: string) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeSection, onSelectSection }) => {
  const { userProfile, isAdmin } = useAuth();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);

  return (
    <nav className="bottom-nav">
      <button 
        className={`nav-item ${activeSection === 'home-section' ? 'active' : ''}`}
        onClick={() => onSelectSection('home-section')}
      >
        <FFIcon slot={FF_ICON.HOME} size={22} />
        <span>Home</span>
      </button>

      <button 
        className={`nav-item ${activeSection === 'wallet-section' ? 'active' : ''}`}
        disabled={isBlocked}
        onClick={() => !isBlocked && onSelectSection('wallet-section')}
        style={isBlocked ? { opacity: 0.42, cursor: 'not-allowed' } : undefined}
        title={isBlocked ? 'Wallet disabled: Account blocked' : 'Wallet'}
      >
        <FFIcon slot={isBlocked ? FF_ICON.WARNING : FF_ICON.WALLET} size={22} />
        <span>Wallet</span>
      </button>

      <button 
        className={`nav-item nav-item-center ${activeSection === 'leaderboard-section' ? 'active' : ''}`}
        onClick={() => onSelectSection('leaderboard-section')}
        aria-label="Leaderboard"
      >
        <FFIcon slot={FF_ICON.CROWN_BARS} size={28} label="Rankings" />
      </button>

      <button 
        className={`nav-item ${activeSection === 'earnings-section' ? 'active' : ''}`}
        onClick={() => onSelectSection('earnings-section')}
      >
        <FFIcon slot={FF_ICON.GOLD_COIN} size={22} />
        <span>Earnings</span>
      </button>

      <button 
        className={`nav-item ${activeSection === 'profile-section' ? 'active' : ''}`}
        onClick={() => onSelectSection('profile-section')}
      >
        <FFIcon slot={FF_ICON.PROFILE} size={22} />
        <span>Profile</span>
      </button>
    </nav>
  );
};

export default BottomNav;
