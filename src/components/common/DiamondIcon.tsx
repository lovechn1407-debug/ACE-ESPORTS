import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';

interface DiamondIconProps {
  size?: string | number | null;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Currency glyph used across the user-facing app. The admin can switch between
 * the rupee symbol and the diamond image from Global Settings, so every amount
 * renders through this single component.
 */
const DiamondIcon: React.FC<DiamondIconProps> = ({ size = '1em', className, style }) => {
  const { settings } = useSettings();
  const isRupee = settings?.currencySymbol === 'rupee';
  const classes = ['diamond-icon', isRupee ? 'rupee-symbol' : 'diamond-image', className]
    .filter(Boolean)
    .join(' ');

  if (isRupee) {
    return (
      <span
        aria-hidden="true"
        className={classes}
        style={{ ...(size ? { fontSize: size } : null), ...style }}
      >
        ₹
      </span>
    );
  }

  return (
    <img
      src="/images/diamond.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={classes}
      style={{ ...(size ? { width: size, height: size } : null), ...style }}
    />
  );
};

export default DiamondIcon;
