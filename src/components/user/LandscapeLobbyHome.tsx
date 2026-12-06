import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import characterBg1 from '../../assets/landscape/character_bg1.png';
import hudAtlasUrl from '../../assets/landscape/hud_atlas.png';

interface LandscapeLobbyHomeProps {
  onOpenProfile: () => void;
  onOpenWallet: () => void;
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
} as const;

const TOTAL_HUD_SLOTS = 7;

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
  onOpenProfile,
  onOpenWallet,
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

  return (
    <section className="landscape-lobby-root" aria-label="Game Lobby Homepage">
      {/* Full-bleed Homepage Arena Hangar Backdrop */}
      <img
        src={characterBg1}
        alt="Lobby Arena Hangar"
        className="landscape-lobby-bg"
        draggable={false}
      />
      <div className="landscape-lobby-vignette" aria-hidden="true" />

      {/* Top-Left Player HUD Strip (matching topleft.jpg) */}
      <div className="landscape-topleft-hud" role="region" aria-label="Player Status HUD">
        {/* Square Avatar with Veteran Crest + Level Tag */}
        <button
          type="button"
          className="hud-avatar-btn"
          onClick={onOpenProfile}
          title="Open Player Profile"
          aria-label={`Open profile for ${displayName}`}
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

        {/* Player Banner Plate (Avatar -> Username / Subtitle / Guild Shield / XP Track) */}
        <button
          type="button"
          className="hud-banner-btn"
          onClick={onOpenProfile}
          title="Customize Profile & Banner"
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

        {/* Slanted Translucent Currency & Pass Rail */}
        <div className="hud-currency-rail">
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

      {hudToast && (
        <div className="hud-toast-pill" role="status">
          {hudToast}
        </div>
      )}
    </section>
  );
};

export default LandscapeLobbyHome;
