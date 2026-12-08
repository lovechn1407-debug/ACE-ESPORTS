import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';

interface LoaderProps {
  fullPage?: boolean;
}

const Loader: React.FC<LoaderProps> = ({ fullPage = false }) => {
  const { settings } = useSettings();
  const brandName = settings?.appName || 'Esports Arena';
  const logoUrl = settings?.logoUrl;

  const content = (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: fullPage ? '100vh' : '220px',
        width: '100%',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      {/* Orbiting emblem & ambient blurred logo aura */}
      <div
        style={{
          position: 'relative',
          width: '92px',
          height: '92px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '22px',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: '-22px',
            borderRadius: '999px',
            background: logoUrl
              ? 'radial-gradient(circle, rgba(250, 204, 21, 0.22) 0%, rgba(59, 130, 246, 0.1) 50%, transparent 72%)'
              : 'radial-gradient(circle, rgba(250, 204, 21, 0.28) 0%, transparent 72%)',
            filter: 'blur(16px)',
            animation: 'esportsPulseAura 2.2s ease-in-out infinite',
            pointerEvents: 'none',
          }}
        />

        {/* Rotating conic gold energy ring */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '22px',
            padding: '2.5px',
            background:
              'conic-gradient(from 0deg, transparent 0deg, transparent 210deg, #F59E0B 290deg, #FEF08A 350deg, transparent 360deg)',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            animation: 'esportsSpinRing 1.25s linear infinite',
            pointerEvents: 'none',
          }}
        />

        {/* Center badge / org logo */}
        <div
          style={{
            width: '74px',
            height: '74px',
            borderRadius: '18px',
            background: 'linear-gradient(145deg, rgba(30, 41, 59, 0.92), rgba(15, 23, 42, 0.96))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.5)',
          }}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={brandName}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <i
              className="bi bi-controller"
              style={{
                fontSize: '2rem',
                color: '#FACC15',
                filter: 'drop-shadow(0 0 10px rgba(250, 204, 21, 0.45))',
              }}
            ></i>
          )}
        </div>
      </div>

      {/* Brand title with gentle gold shimmer */}
      <div
        style={{
          fontSize: '1.08rem',
          fontWeight: 800,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          background: 'linear-gradient(110deg, #F8FAFC 0%, #F8FAFC 38%, #FEF08A 50%, #F8FAFC 62%, #CBD5E1 100%)',
          backgroundSize: '240% 100%',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          animation: 'esportsTextSweep 2.4s linear infinite',
          marginBottom: '12px',
          maxWidth: '280px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {brandName}
      </div>

      {/* Smooth animated progress bar */}
      <div
        style={{
          width: '156px',
          height: '3.5px',
          borderRadius: '999px',
          background: 'rgba(255, 255, 255, 0.08)',
          overflow: 'hidden',
          marginBottom: '10px',
        }}
      >
        <div
          style={{
            width: '46%',
            height: '100%',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #F59E0B, #FEF08A, #FACC15)',
            boxShadow: '0 0 10px rgba(250, 204, 21, 0.55)',
            animation: 'esportsProgressSlide 1.35s ease-in-out infinite',
          }}
        />
      </div>

      <span
        style={{
          fontSize: '0.72rem',
          color: '#94A3B8',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          fontWeight: 600,
        }}
      >
        Entering Arena...
      </span>

      <style>{`
        @keyframes esportsSpinRing {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes esportsPulseAura {
          0%, 100% { transform: scale(0.95); opacity: 0.72; }
          50% { transform: scale(1.08); opacity: 1; }
        }
        @keyframes esportsTextSweep {
          0% { background-position: 220% 0; }
          100% { background-position: -40% 0; }
        }
        @keyframes esportsProgressSlide {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(240%); }
        }
      `}</style>
    </div>
  );

  if (fullPage) {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          background:
            'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(250, 204, 21, 0.09) 0%, transparent 65%), radial-gradient(circle at 50% 85%, rgba(59, 130, 246, 0.08) 0%, transparent 60%), #090E1A',
        }}
      >
        {content}
      </div>
    );
  }

  return content;
};

export default Loader;
