import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';

interface DiamondIconProps {
  size?: string | number | null;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Currency glyph used across the user-facing app. The admin can switch between
 * the rupee symbol and the diamond image from Global Settings.
 *
 * In rupee mode this renders the plain ₹ character so it inherits the exact
 * font, size, weight and colour of the amount it sits next to.
 */
const DiamondIcon: React.FC<DiamondIconProps> = ({ size = '0.96em', className, style }) => {
  const { settings } = useSettings();

  if (settings?.currencySymbol === 'rupee') {
    return <>₹</>;
  }

  return (
    <img
      src="/images/diamond.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className ? `diamond-icon ${className}` : 'diamond-icon'}
      style={{ ...(size ? { width: size, height: 'auto' } : null), ...style }}
    />
  );
};

export default DiamondIcon;
