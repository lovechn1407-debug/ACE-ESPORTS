import React from 'react';

interface DiamondIconProps {
  size?: string | number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Inline diamond currency glyph used in place of the rupee symbol across the
 * user-facing app. Rendered as an image so it matches the wallet balance icon.
 */
const DiamondIcon: React.FC<DiamondIconProps> = ({ size = '0.92em', className, style }) => (
  <img
    src="/images/diamond.png"
    alt=""
    aria-hidden="true"
    draggable={false}
    className={className ? `diamond-icon ${className}` : 'diamond-icon'}
    style={{ width: size, height: 'auto', ...style }}
  />
);

export default DiamondIcon;
