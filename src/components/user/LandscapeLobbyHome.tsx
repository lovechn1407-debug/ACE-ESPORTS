import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import characterBg1 from '../../assets/landscape/character_bg1.png';
import hudAtlasUrl from '../../assets/landscape/hud_atlas.png';
import hudBgAtlasUrl from '../../assets/landscape/hud_bg_atlas.png';
import lobbyBtnFrameUrl from '../../assets/landscape/lobby_btn_frame.png';

interface LandscapeLobbyHomeProps {
  onOpenHome: () => void;
  onOpenLeaderboard: () => void;
  onOpenWallet: () => void;
  onOpenAccount: () => void;
  onOpenFreeSpin: () => void;
  onOpenNotifications: () => void;
}

/** Sprite slot indices matching packed horizontal cells in src/assets/landscape/hud_atlas.png */
const HUD_SLOT = {
  GOLD_COIN: 0,
  DIAMOND: 1,
  PRIME: 2,
  MEMBERSHIP: 3,
  DOWNLOAD: 4,
  VETERAN: 5,
  GUILD_SHIELD: 6,
  MENU_HOME: 7,
  MENU_LEADERBOARD: 8,
  MENU_WALLET: 9,
  MENU_ACCOUNT: 10,
  MENU_FREE_SPIN: 11,
} as const;

const TOTAL_HUD_SLOTS = 12;

interface HudSpriteProps {
  slot: number;
  width: string;
  height?: string;
  label: string;
}

const HudSprite: React.FC<HudSpriteProps> = ({ slot, width, height, label }) => (
  <span
    role="img"
    aria-label={label}
    className="hud-sprite"
    style={{
      width,
      height: height || width,
      backgroundImage: `url(${hudAtlasUrl})`,
      backgroundPosition: `${(slot / (TOTAL_HUD_SLOTS - 1)) * 100}% 0%`,
    }}
  />
);

const LandscapeLobbyHome: React.FC<LandscapeLobbyHomeProps> = ({
  onOpenHome,
  onOpenLeaderboard,
  onOpenWallet,
  onOpenAccount,
  onOpenFreeSpin,
  onOpenNotifications,
}) => {
  const { userProfile, isAdmin } = useAuth();
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [hudToast, setHudToast] = useState<string | null>(null);

  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);
  const customBannerUrl = (userProfile as { bannerURL?: string } | null)?.bannerURL || '';
  const avatarUrl = userProfile?.photoURL || '';
  const displayName = userProfile?.displayName?.trim() || 'Player';
  const subtitle = userProfile?.gameUid?.trim()
    ? `UID ${userProfile.gameUid.trim()}`
    : 'ACE ESPORTS';

  const matchesPlayed = userProfile?.totalMatches ?? 0;
  const level = Math.max(1, matchesPlayed + 1);
  const xpProgress = matchesPlayed > 0
    ? Math.min(95, Math.max(18, ((userProfile?.wonMatches ?? 0) / matchesPlayed) * 100))
    : 72;

  const coinBalance = Math.floor(userProfile?.balance ?? 0);
  const diamondBalance = Math.floor(userProfile?.winningCash ?? 0);

  useEffect(() => {
    setBannerError(false);
  }, [customBannerUrl]);

  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!hudToast) return;
    const timer = window.setTimeout(() => setHudToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [hudToast]);

  const leftMenuItems: {
    id: string;
    label: string;
    slot: number;
    accent?: boolean;
    dot?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'homepage',
      label: 'HOMEPAGE',
      slot: HUD_SLOT.MENU_HOME,
      dot: true,
      onClick: onOpenHome,
    },
    {
      id: 'leaderboard',
      label: 'LEADERBOARD',
      slot: HUD_SLOT.MENU_LEADERBOARD,
      onClick: onOpenLeaderboard,
    },
    {
      id: 'wallet',
      label: 'WALLET',
      slot: HUD_SLOT.MENU_WALLET,
      dot: !isBlocked,
      disabled: isBlocked,
      onClick: onOpenWallet,
    },
    {
      id: 'account',
      label: 'ACCOUNT',
      slot: HUD_SLOT.MENU_ACCOUNT,
      onClick: onOpenAccount,
    },
    {
      id: 'freespin',
      label: 'FREE SPIN',
      slot: HUD_SLOT.MENU_FREE_SPIN,
      accent: true,
      dot: true,
      onClick: onOpenFreeSpin,
    },
  ];

  return (
    <section className="landscape-lobby-root" aria-label="Game Lobby Homepage">
      {/* Full-bleed Homepage Arena Hangar Backdrop */}
      <img
        src={characterBg1}
        alt="Lobby Arena Hangar"
        className="landscape-lobby-bg"
        draggable={false}
      />

      {/* Top-Left Player HUD Strip */}
      <div className="landscape-topleft-hud" role="region" aria-label="Player Status HUD">
        {/* Square Avatar with Veteran Crest + Level Tag */}
        <button
          type="button"
          className="hud-avatar-btn"
          onClick={onOpenAccount}
          title="Open Player Account"
          aria-label={`Open account for ${displayName}`}
        >
          {avatarUrl && !avatarError ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="hud-avatar-img"
              onError={() => setAvatarError(true)}
            />
          ) : (
            <div className="hud-avatar-fallback" aria-hidden="true">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}

          <span className="hud-veteran-badge" aria-hidden="true">
            <HudSprite
              slot={HUD_SLOT.VETERAN}
              width="calc(var(--hud-h) * 0.28)"
              label="Veteran badge"
            />
          </span>

          <span className="hud-level-pill" title={`Level ${level}`}>
            {level}
          </span>
        </button>

        {/* Player Banner Plate (uses uploaded bannerURL or raw default eagle banner asset) */}
        <button
          type="button"
          className="hud-banner-btn"
          style={{
            backgroundImage: `url(${hudBgAtlasUrl})`,
            backgroundSize: '100% 200%',
            backgroundPosition: '0% 100%',
          }}
          onClick={onOpenAccount}
          title="Customize Account & Banner"
          aria-label="Profile banner"
        >
          {customBannerUrl && !bannerError && (
            <img
              src={customBannerUrl}
              alt=""
              className="hud-banner-img"
              onError={() => setBannerError(true)}
            />
          )}
          <span className="hud-banner-scrim" aria-hidden="true" />

          <div className="hud-banner-text">
            <span className="hud-banner-name">{displayName}</span>
            <span className="hud-banner-subtitle">{subtitle}</span>
          </div>

          <span className="hud-banner-shield">
            <HudSprite
              slot={HUD_SLOT.GUILD_SHIELD}
              width="calc(var(--hud-h) * 0.64)"
              label="Guild rank shield"
            />
          </span>

          <div className="hud-xp-track" aria-hidden="true">
            <div className="hud-xp-fill" style={{ width: `${xpProgress}%` }} />
          </div>
        </button>

        {/* Slanted Currency & Pass Rail backed by raw HUD bar sprite */}
        <div
          className="hud-currency-rail"
          style={{
            backgroundImage: `url(${hudBgAtlasUrl})`,
            backgroundSize: '100% 200%',
            backgroundPosition: '0% 0%',
          }}
        >
          {/* Coins */}
          <button
            type="button"
            className="hud-rail-item"
            disabled={isBlocked}
            onClick={onOpenWallet}
            title={isBlocked ? 'Wallet disabled: Account blocked' : `Coins: ₹${coinBalance}`}
            aria-label={`Coins ${coinBalance}`}
          >
            <HudSprite
              slot={HUD_SLOT.GOLD_COIN}
              width="calc(var(--hud-h) * 0.54)"
              label="Coins"
            />
            <span className="hud-rail-value">{coinBalance}</span>
          </button>

          {/* Diamonds + Orange Indicator Dot */}
          <button
            type="button"
            className="hud-rail-item"
            disabled={isBlocked}
            onClick={onOpenWallet}
            title={isBlocked ? 'Wallet disabled: Account blocked' : `Diamonds: ${diamondBalance}`}
            aria-label={`Diamonds ${diamondBalance}`}
          >
            <HudSprite
              slot={HUD_SLOT.DIAMOND}
              width="calc(var(--hud-h) * 0.54)"
              label="Diamonds"
            />
            <span className="hud-diamond-wrap">
              <span className="hud-rail-value">{diamondBalance}+</span>
              <span className="hud-orange-dot" aria-hidden="true" />
            </span>
          </button>

          {/* Prime Level 1 */}
          <button
            type="button"
            className="hud-rail-item"
            onClick={() => setHudToast('Prime Level 1 Active')}
            title="Prime Level 1"
            aria-label="Prime Level 1"
          >
            <span className="hud-prime-wrap">
              <HudSprite
                slot={HUD_SLOT.PRIME}
                width="calc(var(--hud-h) * 0.72)"
                height="calc(var(--hud-h) * 0.56)"
                label="Prime emblem"
              />
              <span className="hud-prime-level">1</span>
            </span>
          </button>

          {/* Membership Card */}
          <button
            type="button"
            className="hud-rail-item"
            onClick={() => setHudToast('Membership Pass')}
            title="Membership Pass"
            aria-label="Membership Pass"
          >
            <HudSprite
              slot={HUD_SLOT.MEMBERSHIP}
              width="calc(var(--hud-h) * 0.7)"
              height="calc(var(--hud-h) * 0.52)"
              label="Membership card"
            />
          </button>

          {/* Cloud Download / Resource Center */}
          <button
            type="button"
            className="hud-rail-item"
            onClick={onOpenNotifications}
            title="Updates & Resource Center"
            aria-label="Resource center and notifications"
          >
            <span className="hud-download-circle">
              <HudSprite
                slot={HUD_SLOT.DOWNLOAD}
                width="calc(var(--hud-h) * 0.48)"
                label="Download updates"
              />
            </span>
          </button>
        </div>
      </div>

      {/* Left-Edge Vertical Game Menu (Homepage, Leaderboard, Wallet, Account, Free Spin) */}
      <nav className="landscape-left-menu" aria-label="Lobby Navigation Menu">
        {leftMenuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            onClick={item.onClick}
            className={`left-menu-btn${item.accent ? ' left-menu-btn-gold' : ''}`}
            style={{
              borderImageSource: `url(${lobbyBtnFrameUrl})`,
            }}
            title={item.disabled ? 'Disabled: Account blocked' : item.label}
          >
            {item.dot && <span className="left-menu-dot" aria-hidden="true" />}
            <HudSprite
              slot={item.slot}
              width="calc(var(--menu-btn-h) * 0.64)"
              label={item.label}
            />
            <span className="left-menu-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {hudToast && (
        <div className="hud-toast-pill" role="status">
          {hudToast}
        </div>
      )}
    </section>
  );
};

export default LandscapeLobbyHome;
