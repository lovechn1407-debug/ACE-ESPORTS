import React from 'react';
import {
  getFrameOverhangStyle,
  hexToRgbString,
  resolveDefaultFrameColor,
} from '../../utils/avatarFrames';

interface FramedAvatarProps {
  src: string;
  alt: string;
  size?: number | string;
  frameUrl?: string | null;
  frameEffect?: string | null;
  frameColor?: string | null;
  borderRadius?: string;
  border?: string;
  imageFilter?: string;
  fallbackSrc?: string;
  onClick?: () => void;
  className?: string;
  containerStyle?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Layering order inside banner/list item:
 *   Parent Banner (z-index: 0/1)
 *   -> Frame VFX Halo (z-index: 1)
 *   -> Avatar Photo (z-index: 2)
 *   -> Avatar Frame PNG & VFX Overlay (z-index: 3)  [in front of banner, behind badges]
 *   -> Children e.g. Badges / Camera btn (caller uses z-index >= 5) [in front of frame]
 */
const FramedAvatar: React.FC<FramedAvatarProps> = ({
  src,
  alt,
  size = 38,
  frameUrl,
  frameEffect,
  frameColor,
  borderRadius = '0px',
  border = '0.5px solid rgba(255,255,255,0.15)',
  imageFilter,
  fallbackSrc,
  onClick,
  className = '',
  containerStyle,
  children,
}) => {
  const resolvedColor = resolveDefaultFrameColor(frameUrl || undefined, frameColor || undefined);
  const rgbStr = hexToRgbString(resolvedColor);
  const effect = frameEffect || 'energy-aura';
  const overhang = getFrameOverhangStyle(frameUrl || undefined);
  const dim = typeof size === 'number' ? `${size}px` : size;

  return (
    <div
      className={`avatar-frame-host ${className}`.trim()}
      onClick={onClick}
      style={{
        position: 'relative',
        width: dim,
        height: dim,
        flexShrink: 0,
        display: 'inline-block',
        overflow: 'visible',
        cursor: onClick ? 'pointer' : undefined,
        ['--frame-color' as any]: rgbStr,
        ...containerStyle,
      }}
    >
      {/* Back-glow same-color aura (above banner, behind avatar & frame) */}
      {frameUrl && (
        <span
          aria-hidden="true"
          className="avatar-frame-halo"
          data-frame-effect={effect}
          style={{
            position: 'absolute',
            inset: '-8%',
            zIndex: 1,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Avatar Photo */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          borderRadius,
          overflow: 'hidden',
          border: frameUrl ? 'none' : border,
          backgroundColor: '#1E293B',
        }}
      >
        <img
          src={src}
          alt={alt}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            borderRadius,
            filter: imageFilter,
          }}
          onError={
            fallbackSrc
              ? (e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied !== '1') {
                    img.dataset.fallbackApplied = '1';
                    img.src = fallbackSrc;
                  }
                }
              : undefined
          }
        />
      </div>

      {/* Frame Artwork + VFX Overlay (strictly in front of banner & avatar, behind badges) */}
      {frameUrl && (
        <span
          aria-hidden="true"
          className="avatar-frame-overlay"
          data-frame-effect={effect}
          style={{
            position: 'absolute',
            ...overhang,
            zIndex: 3,
            pointerEvents: 'none',
            display: 'block',
          }}
        >
          <img
            src={frameUrl}
            alt=""
            className="avatar-frame-img"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'fill',
              display: 'block',
            }}
          />
        </span>
      )}

      {/* Badges / Camera overlays placed at z-index >= 5 always render ON TOP of the frame */}
      {children}
    </div>
  );
};

export default FramedAvatar;
