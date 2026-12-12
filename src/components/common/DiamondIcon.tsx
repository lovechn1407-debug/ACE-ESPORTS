import React from 'react';

interface DiamondIconProps {
  size?: string | number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Inline diamond currency glyph used in place of the rupee symbol across the
 * user-facing app. The image is laid out in a square box so it always centres
 * perfectly with the surrounding numerals.
 */
const DiamondIcon: React.FC<DiamondIconProps> = ({ size = '1em', className, style }) => (
  <img
    src="/images/diamond.png"
    alt=""
    aria-hidden="true"
    draggable={false}
    className={className ? `diamond-icon ${className}` : 'diamond-icon'}
    style={{ width: size, height: size, ...style }}
  />
);

export default DiamondIcon;
