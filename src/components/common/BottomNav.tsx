import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';

interface BottomNavProps {
  activeSection: string;
  onSelectSection: (section: string) => void;
}

const SECTION_META: Record<string, { icon: string; label: string }> = {
  'home-section': { icon: 'bi-house-door-fill', label: 'Home' },
  'wallet-section': { icon: 'bi-wallet-fill', label: 'Wallet' },
  'leaderboard-section': { icon: 'bi-trophy-fill', label: 'Leaderboard' },
  'earnings-section': { icon: 'bi-coin', label: 'Earnings' },
  'profile-section': { icon: 'bi-person-fill', label: 'Profile' },
};

const COLLAPSE_DISTANCE_PX = 84;
const COLLAPSE_DURATION_MS = 180;
const EXPAND_DISTANCE_PX = 68;
const EXPAND_DURATION_MS = 140;
const GESTURE_IDLE_RESET_MS = 260;

const BottomNav: React.FC<BottomNavProps> = ({ activeSection, onSelectSection }) => {
  const { userProfile, isAdmin } = useAuth();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);
  const [isMinimized, setIsMinimized] = useState(false);

  const scrollStateRef = useRef<{
    lastY: number;
    dir: 'up' | 'down' | null;
    dirStartTime: number;
    dirDistance: number;
    cooldownUntil: number;
    idleTimer: number | null;
  }>({
    lastY: 0,
    dir: null,
    dirStartTime: 0,
    dirDistance: 0,
    cooldownUntil: 0,
    idleTimer: null,
  });

  const isMinimizedRef = useRef(isMinimized);
  isMinimizedRef.current = isMinimized;

  const getScrollY = () => {
    const raw = window.scrollY ?? document.documentElement?.scrollTop ?? 0;
    return Math.max(0, raw);
  };

  const resetGesture = () => {
    const st = scrollStateRef.current;
    st.dir = null;
    st.dirStartTime = 0;
    st.dirDistance = 0;
  };

  useEffect(() => {
    const st = scrollStateRef.current;
    st.lastY = getScrollY();

    const handleScroll = () => {
      const now = performance.now();
      const currentY = getScrollY();
      const delta = currentY - st.lastY;
      st.lastY = currentY;

      if (st.idleTimer !== null) {
        window.clearTimeout(st.idleTimer);
      }
      st.idleTimer = window.setTimeout(() => {
        st.dir = null;
        st.dirStartTime = 0;
        st.dirDistance = 0;
        st.idleTimer = null;
      }, GESTURE_IDLE_RESET_MS);

      if (now < st.cooldownUntil) {
        st.dir = null;
        st.dirStartTime = 0;
        st.dirDistance = 0;
        return;
      }

      if (currentY <= 8 && isMinimizedRef.current) {
        setIsMinimized(false);
        st.dir = null;
        st.dirStartTime = 0;
        st.dirDistance = 0;
        return;
      }

      if (Math.abs(delta) < 2) {
        return;
      }

      const nextDir: 'up' | 'down' = delta > 0 ? 'down' : 'up';
      if (st.dir !== nextDir) {
        st.dir = nextDir;
        st.dirStartTime = now;
        st.dirDistance = Math.abs(delta);
        return;
      }

      st.dirDistance += Math.abs(delta);
      const elapsed = now - st.dirStartTime;

      if (
        nextDir === 'down' &&
        !isMinimizedRef.current &&
        currentY > 75 &&
        st.dirDistance >= COLLAPSE_DISTANCE_PX &&
        elapsed >= COLLAPSE_DURATION_MS
      ) {
        setIsMinimized(true);
        st.dir = null;
        st.dirStartTime = 0;
        st.dirDistance = 0;
      } else if (
        nextDir === 'up' &&
        isMinimizedRef.current &&
        st.dirDistance >= EXPAND_DISTANCE_PX &&
        elapsed >= EXPAND_DURATION_MS
      ) {
        setIsMinimized(false);
        st.dir = null;
        st.dirStartTime = 0;
        st.dirDistance = 0;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (st.idleTimer !== null) {
        window.clearTimeout(st.idleTimer);
      }
    };
  }, []);

  useEffect(() => {
    setIsMinimized(false);
    scrollStateRef.current.lastY = getScrollY();
    scrollStateRef.current.cooldownUntil = performance.now() + 350;
    resetGesture();
  }, [activeSection]);

  const handleRestoreNav = () => {
    scrollStateRef.current.cooldownUntil = performance.now() + 450;
    scrollStateRef.current.lastY = getScrollY();
    resetGesture();
    setIsMinimized(false);
  };

  const activeMeta = SECTION_META[activeSection] || SECTION_META['home-section'];
  const activeCircleIcon =
    activeSection === 'wallet-section' && isBlocked
      ? 'bi-lock-fill text-danger'
      : activeMeta.icon;

  return (
    <>
      <button
        type="button"
        className={`bottom-nav-circle ${isMinimized ? 'is-visible' : ''}`}
        onClick={handleRestoreNav}
        style={{
          backdropFilter: 'blur(10px) saturate(130%)',
          WebkitBackdropFilter: 'blur(10px) saturate(130%)',
        }}
        aria-label={`Show navigation (${activeMeta.label})`}
        title={`Open menu (${activeMeta.label})`}
      >
        <i className={`bi ${activeCircleIcon}`}></i>
      </button>

      <nav className={`bottom-nav ${isMinimized ? 'is-minimized' : ''}`}>
        <div
          className="bottom-nav-glass"
          aria-hidden="true"
          style={{
            backdropFilter: 'blur(10px) saturate(130%)',
            WebkitBackdropFilter: 'blur(10px) saturate(130%)',
          }}
        />
        <button 
          className={`nav-item ${activeSection === 'home-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('home-section')}
        >
          <i className="bi bi-house-door-fill"></i>
          <span>Home</span>
        </button>

        <button 
          className={`nav-item ${activeSection === 'wallet-section' ? 'active' : ''}`}
          disabled={isBlocked}
          onClick={() => !isBlocked && onSelectSection('wallet-section')}
          style={isBlocked ? { opacity: 0.42, cursor: 'not-allowed' } : undefined}
          title={isBlocked ? 'Wallet disabled: Account blocked' : 'Wallet'}
        >
          <i className={isBlocked ? 'bi bi-lock-fill text-danger' : 'bi bi-wallet-fill'}></i>
          <span>Wallet</span>
        </button>

        <button 
          className={`nav-item nav-item-center ${activeSection === 'leaderboard-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('leaderboard-section')}
          aria-label="Leaderboard"
        >
          <i className="bi bi-trophy-fill"></i>
        </button>

        <button 
          className={`nav-item ${activeSection === 'earnings-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('earnings-section')}
        >
          <i className="bi bi-coin"></i>
          <span>Earnings</span>
        </button>

        <button 
          className={`nav-item ${activeSection === 'profile-section' ? 'active' : ''}`}
          onClick={() => onSelectSection('profile-section')}
        >
          <i className="bi bi-person-fill"></i>
          <span>Profile</span>
        </button>
      </nav>
    </>
  );
};

export default BottomNav;
