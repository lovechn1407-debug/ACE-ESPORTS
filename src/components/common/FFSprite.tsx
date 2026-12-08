import React from 'react';
import ffIconsAtlasUrl from '../../assets/ff-ui/ff_icons_atlas.png';
import ffIndiaLogoUrl from '../../assets/ff-ui/ff_india_logo.png';
import ffCloseBtnUrl from '../../assets/ff-ui/ff_close_btn.png';

/** Slot indices matching packed horizontal 96x96 cells in src/assets/ff-ui/ff_icons_atlas.png */
export const FF_ICON = {
  GOLD_COIN: 0,
  DIAMOND: 1,
  GOLD_CHEST: 2,
  DIAMOND_CHEST: 3,
  CROWN_BARS: 4,
  RANK_1: 5,
  RANK_2: 6,
  RANK_3: 7,
  HOME: 8,
  WALLET: 9,
  TROPHY: 10,
  PROFILE: 11,
  SPIN_WHEEL: 12,
  BELL: 13,
  SQUAD: 14,
  PAY_CHEST: 15,
  TEAM_DUEL: 16,
  WARNING: 17,
} as const;

const TOTAL_ICON_SLOTS = 18;

interface FFIconProps {
  slot: number;
  size?: number | string;
  height?: number | string;
  label?: string;
  className?: string;
}

export const FFIcon: React.FC<FFIconProps> = ({
  slot,
  size = 22,
  height,
  label = '',
  className = '',
}) => (
  <span
    role={label ? 'img' : undefined}
    aria-label={label || undefined}
    aria-hidden={label ? undefined : true}
    className={`ff-sprite-icon ${className}`.trim()}
    style={{
      width: typeof size === 'number' ? `${size}px` : size,
      height: height
        ? typeof height === 'number'
          ? `${height}px`
          : height
        : typeof size === 'number'
          ? `${size}px`
          : size,
      backgroundImage: `url(${ffIconsAtlasUrl})`,
      backgroundSize: `${TOTAL_ICON_SLOTS * 100}% 100%`,
      backgroundPosition: `${(slot / (TOTAL_ICON_SLOTS - 1)) * 100}% 0%`,
    }}
  />
);

export const FFIndiaLogo: React.FC<{ height?: number; className?: string }> = ({
  height = 24,
  className = '',
}) => (
  <img
    src={ffIndiaLogoUrl}
    alt="Free Fire"
    className={`ff-india-logo ${className}`.trim()}
    style={{ height: `${height}px`, width: 'auto', display: 'block', pointerEvents: 'none' }}
    draggable={false}
  />
);

export const FFCloseButton: React.FC<{
  onClick: () => void;
  label?: string;
  className?: string;
}> = ({ onClick, label = 'Close', className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={`ff-close-sprite-btn ${className}`.trim()}
    style={{ backgroundImage: `url(${ffCloseBtnUrl})` }}
  />
);
