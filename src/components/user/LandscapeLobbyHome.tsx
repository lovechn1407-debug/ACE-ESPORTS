import React, { useState, useEffect, useRef } from 'react';
import { ref, onValue } from 'firebase/database';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, EffectFade } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import 'swiper/css';
import 'swiper/css/effect-fade';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import characterBg1 from '../../assets/landscape/character_bg1.png';
import hudAtlasUrl from '../../assets/landscape/hud_atlas.png';
import hudBgAtlasUrl from '../../assets/landscape/hud_bg_atlas.png';
import lobbyBtnFrameUrl from '../../assets/landscape/lobby_btn_frame.png';
import modeUiAtlasUrl from '../../assets/landscape/mode_ui_atlas.png';
import modeBrRankedUrl from '../../assets/landscape/mode_br_ranked.webp';
import modeCsRankedUrl from '../../assets/landscape/mode_cs_ranked.webp';
import modeLwHeadshotUrl from '../../assets/landscape/mode_lw_headshot.webp';
import modeLoneWolfUrl from '../../assets/landscape/mode_lone_wolf.webp';
import modeBattleRoyaleUrl from '../../assets/landscape/mode_battle_royale.webp';
import modeClashSquadUrl from '../../assets/landscape/mode_clash_squad.webp';

interface Promotion {
  id: string;
  imageUrl: string;
  link?: string;
}

interface LobbyGame {
  id: string;
  name: string;
  imageUrl?: string;
  order?: number;
}

interface ReferenceModeCard {
  id: string;
  title: string;
  variant: 'large' | 'compact';
  artwork: string;
  matchKeywords: string[];
  season?: string;
  isNewSeason?: boolean;
  shieldSlot?: number;
  stars?: number;
  topStripType?: 'clock' | 'box';
  topStripText?: string;
  footerLabel: string;
  hasSwitchArrows?: boolean;
  hasProtecting?: boolean;
}

interface LandscapeLobbyHomeProps {
  onOpenHome: () => void;
  onOpenLeaderboard: () => void;
  onOpenWallet: () => void;
  onOpenAccount: () => void;
  onOpenFreeSpin: () => void;
  onOpenNotifications: () => void;
  onSelectGame: (gameId: string, gameName: string) => void;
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
  TR_GUILD: 12,
  TR_FRIENDS: 13,
  TR_MAIL: 14,
  TR_SETTINGS: 15,
  TR_WIFI: 16,
  TR_BATTERY: 17,
} as const;

const TOTAL_HUD_SLOTS = 18;

/** Mode UI sprite slots in src/assets/landscape/mode_ui_atlas.png */
const MODE_SLOT = {
  SHIELD_PURPLE: 0,
  SHIELD_CS: 1,
  QUESTION: 2,
  SWITCH: 3,
  PROTECT_BG: 4,
  TIPS_GOLD_BG: 5,
  STAR_GOLD: 6,
  STAR_GREY: 7,
  CLOCK_GOLD: 8,
} as const;

const TOTAL_MODE_SLOTS = 9;

const REFERENCE_MODE_CARDS: ReferenceModeCard[] = [
  {
    id: 'br-ranked',
    title: 'BR-RANKED',
    variant: 'large',
    artwork: modeBrRankedUrl,
    matchKeywords: ['br', 'ranked', 'kill', 'battle royale'],
    season: 'S54',
    shieldSlot: MODE_SLOT.SHIELD_PURPLE,
    footerLabel: 'Bermuda',
    hasSwitchArrows: true,
    hasProtecting: true,
  },
  {
    id: 'cs-ranked',
    title: 'CS-RANKED',
    variant: 'large',
    artwork: modeCsRankedUrl,
    matchKeywords: ['cs', 'clash squad', 'lone wolf'],
    season: 'S40',
    isNewSeason: true,
    shieldSlot: MODE_SLOT.SHIELD_CS,
    stars: 3,
    footerLabel: 'Bermuda',
    hasSwitchArrows: true,
    hasProtecting: true,
  },
  {
    id: 'lw-headshot',
    title: 'LONE WOLF: HEADSHOT',
    variant: 'compact',
    artwork: modeLwHeadshotUrl,
    matchKeywords: ['headshot', 'lone wolf', 'top'],
    topStripType: 'clock',
    topStripText: 'Opens between: 04/12 04:00 - 1',
    footerLabel: 'Iron Cage',
    hasSwitchArrows: false,
  },
  {
    id: 'lone-wolf',
    title: 'LONE WOLF',
    variant: 'compact',
    artwork: modeLoneWolfUrl,
    matchKeywords: ['lone wolf', 'duel', 'booyah'],
    topStripType: 'box',
    topStripText: 'Duel of Honor',
    footerLabel: 'Iron Cage',
    hasSwitchArrows: true,
  },
  {
    id: 'battle-royale',
    title: 'BATTLE ROYALE',
    variant: 'compact',
    artwork: modeBattleRoyaleUrl,
    matchKeywords: ['battle royale', 'booyah', 'br', 'winner'],
    footerLabel: 'Bermuda',
    hasSwitchArrows: true,
  },
  {
    id: 'clash-squad',
    title: 'CLASH SQUAD',
    variant: 'compact',
    artwork: modeClashSquadUrl,
    matchKeywords: ['clash squad', 'cs', 'squad'],
    footerLabel: 'Bermuda',
    hasSwitchArrows: true,
  },
];

const ModeSprite: React.FC<HudSpriteProps> = ({ slot, width, height, label }) => (
  <span
    role="img"
    aria-label={label}
    className="mode-ui-sprite"
    style={{
      width,
      height: height || width,
      backgroundImage: `url(${modeUiAtlasUrl})`,
      backgroundPosition: `${(slot / (TOTAL_MODE_SLOTS - 1)) * 100}% 0%`,
    }}
  />
);

/** Vertical 5-slot atlas helper for src/assets/landscape/hud_bg_atlas.png */
const getHudBgStyle = (slot: 0 | 1 | 2 | 3 | 4): React.CSSProperties => ({
  backgroundImage: `url(${hudBgAtlasUrl})`,
  backgroundSize: '100% 500%',
  backgroundPosition: `0% ${(slot / 4) * 100}%`,
});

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
  onSelectGame,
}) => {
  const { userProfile, isAdmin } = useAuth();
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [hudToast, setHudToast] = useState<string | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loadingPromos, setLoadingPromos] = useState(true);
  const [activePromoIdx, setActivePromoIdx] = useState(0);
  const [promoRatios, setPromoRatios] = useState<Record<string, number>>({});
  const [games, setGames] = useState<LobbyGame[]>([]);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [batteryLevel, setBatteryLevel] = useState<number>(0.65);
  const promoSwiperRef = useRef<SwiperType | null>(null);
  const gamesTrackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({ active: false, startX: 0, startScroll: 0, moved: false });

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
  const activePromo = promotions[activePromoIdx] || promotions[0];
  const activePromoRatio = activePromo && promoRatios[activePromo.id]
    ? promoRatios[activePromo.id]
    : 2.33;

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

  // Monitor network connectivity and battery level for top-right telemetry
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let activeBattery: {
      level: number;
      addEventListener: (type: string, cb: () => void) => void;
      removeEventListener: (type: string, cb: () => void) => void;
    } | null = null;
    const updateBattery = () => {
      if (activeBattery) setBatteryLevel(activeBattery.level);
    };

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        addEventListener: (type: string, cb: () => void) => void;
        removeEventListener: (type: string, cb: () => void) => void;
      }>;
    };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((bat) => {
          activeBattery = bat;
          setBatteryLevel(bat.level);
          bat.addEventListener('levelchange', updateBattery);
        })
        .catch(() => {
          // Battery Status API blocked or unsupported
        });
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (activeBattery) activeBattery.removeEventListener('levelchange', updateBattery);
    };
  }, []);

  // Subscribe to site promotion banners from Firebase Realtime Database
  useEffect(() => {
    const promoRef = ref(db, 'promotions');
    const unsubscribe = onValue(
      promoRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const raw = snapshot.val() as Record<string, { imageUrl?: string; link?: string }>;
          const list = Object.entries(raw)
            .map(([id, val]) => ({
              id,
              imageUrl: val?.imageUrl || '',
              link: val?.link,
            }))
            .filter((item) => Boolean(item.imageUrl));
          setPromotions(list);
        } else {
          setPromotions([]);
        }
        setLoadingPromos(false);
      },
      (err) => {
        console.error('Error loading promotions:', err);
        setLoadingPromos(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Subscribe to Games list to resolve panel clicks into matching live tournaments
  useEffect(() => {
    const gamesRef = ref(db, 'games');
    const unsubscribe = onValue(
      gamesRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const raw = snapshot.val() as Record<string, { name?: string; imageUrl?: string; order?: number }>;
          const list = Object.entries(raw)
            .map(([id, val]) => ({
              id,
              name: val?.name || 'Game',
              imageUrl: val?.imageUrl || '',
              order: val?.order ?? 0,
            }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          setGames(list);
        } else {
          setGames([]);
        }
      },
      (err) => {
        console.error('Error loading games:', err);
      }
    );

    return () => unsubscribe();
  }, []);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = gamesTrackRef.current;
    if (!track) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScroll: track.scrollLeft,
      moved: false,
    };
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = gamesTrackRef.current;
    const state = dragStateRef.current;
    if (!track || !state.active) return;
    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 6) {
      state.moved = true;
    }
    if (state.moved) {
      track.scrollLeft = state.startScroll - dx;
    }
  };

  const handleTrackPointerEnd = () => {
    dragStateRef.current.active = false;
    window.setTimeout(() => {
      dragStateRef.current.moved = false;
    }, 40);
  };

  const handleOpenModeCard = (card: ReferenceModeCard, idx: number) => {
    if (dragStateRef.current.moved) return;
    const matched =
      games.find((g) => {
        const lower = g.name.toLowerCase();
        return card.matchKeywords.some((kw) => lower.includes(kw));
      }) || games[idx % Math.max(1, games.length)];

    if (matched) {
      onSelectGame(matched.id, matched.name);
      return;
    }
    setHudToast(`${card.title} mode selected`);
  };

  const renderModeCard = (card: ReferenceModeCard, idx: number) => {
    return (
      <div
        key={card.id}
        role="button"
        tabIndex={0}
        onClick={() => handleOpenModeCard(card, idx)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenModeCard(card, idx);
          }
        }}
        className={`game-panel-card ${card.variant === 'large' ? 'game-panel-large' : 'game-panel-compact'}`}
        aria-label={`Open ${card.title}`}
      >
        <img
          src={card.artwork}
          alt={card.title}
          className="game-panel-art"
          draggable={false}
        />
        <div className="game-panel-scrim" aria-hidden="true" />

        {card.variant === 'compact' && card.topStripText && (
          <div className="game-panel-top-strip">
            {card.topStripType === 'clock' ? (
              <ModeSprite
                slot={MODE_SLOT.CLOCK_GOLD}
                width="clamp(9px, 1.5cqh, 12px)"
                label="Schedule"
              />
            ) : (
              <span className="game-panel-top-dot" aria-hidden="true" />
            )}
            <span className="game-panel-top-text">{card.topStripText}</span>
          </div>
        )}

        {card.variant === 'large' ? (
          <div className="game-panel-large-overlay">
            <div className="game-panel-meta-left">
              {card.season && <span className="game-panel-season">{card.season}</span>}
              {card.isNewSeason && (
                <span
                  className="game-panel-new-badge"
                  style={{
                    backgroundImage: `url(${modeUiAtlasUrl})`,
                    backgroundSize: `${TOTAL_MODE_SLOTS * 100}% 100%`,
                    backgroundPosition: `${(MODE_SLOT.TIPS_GOLD_BG / (TOTAL_MODE_SLOTS - 1)) * 100}% 0%`,
                  }}
                >
                  New Season
                </span>
              )}
              <span className="game-panel-title">{card.title}</span>
            </div>

            <div className="game-panel-meta-right">
              {typeof card.shieldSlot === 'number' && (
                <ModeSprite
                  slot={card.shieldSlot}
                  width="calc(var(--grid-h) * 0.19)"
                  height="calc(var(--grid-h) * 0.21)"
                  label="Rank emblem"
                />
              )}
              {typeof card.stars === 'number' && card.stars > 0 && (
                <div className="game-panel-stars" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((sIdx) => (
                    <ModeSprite
                      key={sIdx}
                      slot={sIdx < card.stars! ? MODE_SLOT.STAR_GOLD : MODE_SLOT.STAR_GREY}
                      width="clamp(10px, 1.6cqh, 14px)"
                      label="Rank star"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="game-panel-compact-overlay">
            <span className="game-panel-title game-panel-title-sm">{card.title}</span>
          </div>
        )}

        {/* Bottom Dark Footer matching reference cards cleanly */}
        <div className="game-panel-footer">
          <span className="game-panel-mode-pill">
            <span>{card.footerLabel}</span>
            {card.hasSwitchArrows && (
              <ModeSprite
                slot={MODE_SLOT.SWITCH}
                width="clamp(10px, 1.5cqh, 13px)"
                height="clamp(8px, 1.2cqh, 10px)"
                label="Map"
              />
            )}
          </span>

          <div className="game-panel-footer-right">
            {card.hasProtecting && (
              <span
                className="game-panel-protect-tag"
                style={{
                  backgroundImage: `url(${modeUiAtlasUrl})`,
                  backgroundSize: `${TOTAL_MODE_SLOTS * 100}% 100%`,
                  backgroundPosition: `${(MODE_SLOT.PROTECT_BG / (TOTAL_MODE_SLOTS - 1)) * 100}% 0%`,
                }}
              >
                Protecting &and;
              </span>
            )}
            <span className="game-panel-help-box" aria-hidden="true">
              <ModeSprite
                slot={MODE_SLOT.QUESTION}
                width="clamp(9px, 1.35cqh, 12px)"
                label="Info"
              />
            </span>
          </div>
        </div>
      </div>
    );
  };

  // First 2 reference panels render as full-height 1:1 showcase squares; remaining pair into stacked columns
  const featuredCards = REFERENCE_MODE_CARDS.slice(0, 2);
  const stackedColumns: ReferenceModeCard[][] = [];
  for (let i = 2; i < REFERENCE_MODE_CARDS.length; i += 2) {
    stackedColumns.push(REFERENCE_MODE_CARDS.slice(i, i + 2));
  }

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
          style={getHudBgStyle(1)}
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

        {/* Translucent Dark Currency & Pass Rail (homepage bg shows subtly through) */}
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

      {/* Top-Right Utility Bar (Free Fire India Brand + Guild / Friends / Mail / Settings / Wi-Fi & Battery) */}
      <div
        className="landscape-topright-hud"
        role="region"
        aria-label="Lobby Quick Controls"
      >
        {/* New Slanted Free Fire India Full Emblem */}
        <div className="topright-brand" aria-label="Free Fire India">
          <div className="topright-logo-sprite" style={getHudBgStyle(4)} />
        </div>

        {/* Guild */}
        <button
          type="button"
          className="hud-rail-item topright-icon-btn"
          onClick={() => setHudToast('Guilds & Clans')}
          title="Guilds"
          aria-label="Guilds"
        >
          <HudSprite
            slot={HUD_SLOT.TR_GUILD}
            width="calc(var(--hud-h) * 0.54)"
            label="Guild"
          />
          <span className="topright-orange-dot" aria-hidden="true" />
        </button>

        {/* Friends */}
        <button
          type="button"
          className="hud-rail-item topright-icon-btn"
          onClick={() => setHudToast('Friends & Squad')}
          title="Friends"
          aria-label="Friends"
        >
          <HudSprite
            slot={HUD_SLOT.TR_FRIENDS}
            width="calc(var(--hud-h) * 0.54)"
            label="Friends"
          />
        </button>

        {/* Mail / Notifications */}
        <button
          type="button"
          className="hud-rail-item topright-icon-btn"
          onClick={onOpenNotifications}
          title="Mail & Notifications"
          aria-label="Mail and notifications"
        >
          <HudSprite
            slot={HUD_SLOT.TR_MAIL}
            width="calc(var(--hud-h) * 0.54)"
            label="Mail"
          />
          <span className="topright-orange-dot" aria-hidden="true" />
        </button>

        {/* Settings */}
        <button
          type="button"
          className="hud-rail-item topright-icon-btn"
          onClick={onOpenAccount}
          title="Account & Settings"
          aria-label="Account and settings"
        >
          <HudSprite
            slot={HUD_SLOT.TR_SETTINGS}
            width="calc(var(--hud-h) * 0.54)"
            label="Settings"
          />
        </button>

        {/* Live Wi-Fi & Battery Telemetry */}
        <div
          className="topright-telemetry"
          title={`${isOnline ? 'Connected' : 'Offline'} • Battery ${Math.round(batteryLevel * 100)}%`}
          aria-label={`Network ${isOnline ? 'online' : 'offline'}, battery ${Math.round(batteryLevel * 100)} percent`}
        >
          <span style={{ opacity: isOnline ? 1 : 0.35, display: 'inline-flex' }}>
            <HudSprite
              slot={HUD_SLOT.TR_WIFI}
              width="calc(var(--hud-h) * 0.42)"
              height="calc(var(--hud-h) * 0.28)"
              label="Wi-Fi signal"
            />
          </span>
          <span className="topright-battery-wrap">
            <span
              className="topright-battery-fill"
              style={{
                width: `${Math.max(12, Math.min(100, batteryLevel * 100))}%`,
                background: batteryLevel <= 0.2 ? '#ef4444' : '#f59e0b',
              }}
            />
            <HudSprite
              slot={HUD_SLOT.TR_BATTERY}
              width="calc(var(--hud-h) * 0.42)"
              height="calc(var(--hud-h) * 0.27)"
              label="Battery"
            />
          </span>
        </div>
      </div>

      {/* Left Column: Promotional Banners Carousel + Vertical Navigation Menu */}
      <div className="landscape-left-column">
        {loadingPromos ? (
          <div className="landscape-promo-box" aria-hidden="true">
            <div className="landscape-promo-skeleton" />
          </div>
        ) : (
          promotions.length > 0 && (
            <div className="landscape-promo-box" aria-label="Promotional Banners">
              <div
                className="landscape-promo-fit-wrap"
                style={{ '--promo-ratio': String(activePromoRatio) } as React.CSSProperties}
              >
                <div className="landscape-promo-card">
                  <Swiper
                    modules={[Autoplay, EffectFade]}
                    effect="fade"
                    autoplay={{ delay: 4000, disableOnInteraction: false, pauseOnMouseEnter: true }}
                    loop={promotions.length > 1}
                    slidesPerView={1}
                    speed={650}
                    onSwiper={(swiper) => {
                      promoSwiperRef.current = swiper;
                    }}
                    onSlideChange={(swiper) => setActivePromoIdx(swiper.realIndex)}
                    className="landscape-promo-swiper"
                  >
                    {promotions.map((promo) => {
                      const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                          const ratio = img.naturalWidth / img.naturalHeight;
                          setPromoRatios((prev) =>
                            prev[promo.id] === ratio ? prev : { ...prev, [promo.id]: ratio }
                          );
                        }
                      };
                      const imgEl = (
                        <img
                          src={promo.imageUrl}
                          alt="Promotion Banner"
                          className="landscape-promo-img"
                          draggable={false}
                          onLoad={handleImgLoad}
                        />
                      );
                      return (
                        <SwiperSlide key={promo.id}>
                          {promo.link ? (
                            <a
                              href={promo.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="landscape-promo-link"
                            >
                              {imgEl}
                            </a>
                          ) : (
                            imgEl
                          )}
                        </SwiperSlide>
                      );
                    })}
                  </Swiper>
                </div>

                {promotions.length > 1 && (
                  <div className="landscape-promo-tabs" role="tablist" aria-label="Promotion slides">
                    {promotions.map((promo, idx) => {
                      const isActive = activePromoIdx === idx;
                      return (
                        <button
                          key={promo.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={`View promotion ${idx + 1}`}
                          className="landscape-promo-tab"
                          style={getHudBgStyle(isActive ? 2 : 3)}
                          onClick={() => promoSwiperRef.current?.slideToLoop(idx)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )
        )}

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
      </div>

      {/* Center-Right Swipeable Game Selection Panels */}
      <div className="landscape-games-area" aria-label="Game Selection Panels">
        <div
          ref={gamesTrackRef}
          className="landscape-games-track"
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerEnd}
          onPointerCancel={handleTrackPointerEnd}
          onPointerLeave={handleTrackPointerEnd}
        >
          {featuredCards.map((card, idx) => renderModeCard(card, idx))}

          {stackedColumns.map((pair, colIdx) => (
            <div
              key={`stack-${pair[0]?.id || colIdx}`}
              className="game-panel-stack-col"
            >
              {pair.map((card, offset) => renderModeCard(card, 2 + colIdx * 2 + offset))}
            </div>
          ))}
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
