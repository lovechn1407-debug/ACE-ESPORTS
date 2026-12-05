import React from 'react';

interface BottomNavProps {
  activeSection: string;
  onSelectSection: (section: string) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeSection, onSelectSection }) => {
  return (
    <div className="v2-bottom-dock-wrap">
      <nav className="v2-bottom-dock" aria-label="Main navigation">
        <button
          className={`v2-dock-item ${activeSection === 'home-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('home-section')}
        >
          <i className="bi bi-house-door-fill"></i>
          <span>Home</span>
        </button>

        <button
          className={`v2-dock-item ${activeSection === 'wallet-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('wallet-section')}
        >
          <i className="bi bi-wallet2"></i>
          <span>Wallet</span>
        </button>

        <div className="v2-dock-center-wrap">
          <button
            className={`v2-dock-center ${activeSection === 'leaderboard-section' ? 'active' : ''}`}
            onClick={() => onSelectSection('leaderboard-section')}
            aria-label="Leaderboard"
            title="Leaderboard"
          >
            <i className="bi bi-trophy-fill"></i>
          </button>
        </div>

        <button
          className={`v2-dock-item ${activeSection === 'earnings-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('earnings-section')}
        >
          <i className="bi bi-cash-coin"></i>
          <span>Earnings</span>
        </button>

        <button
          className={`v2-dock-item ${activeSection === 'profile-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('profile-section')}
        >
          <i className="bi bi-person-fill"></i>
          <span>Profile</span>
        </button>
      </nav>
    </div>
  );
};

export default BottomNav;
