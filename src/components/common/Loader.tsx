import React from 'react';

interface LoaderProps {
  fullPage?: boolean;
}

const Loader: React.FC<LoaderProps> = ({ fullPage = false }) => {
  const content = (
    <div
      style={{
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
      {/* Minimal precision circular spinner (no logo) */}
      <div
        aria-label="Loading"
        role="status"
        style={{
          position: 'relative',
          width: '38px',
          height: '38px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          width="38"
          height="38"
          viewBox="0 0 38 38"
          style={{
            animation: 'minimalLoaderRotate 1.4s linear infinite',
            filter: 'drop-shadow(0 0 8px rgba(250, 204, 21, 0.25))',
          }}
        >
          <circle
            cx="19"
            cy="19"
            r="16"
            fill="none"
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth="2.5"
          />
          <circle
            cx="19"
            cy="19"
            r="16"
            fill="none"
            stroke="#FACC15"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="70 100"
            style={{
              animation: 'minimalLoaderDash 1.4s ease-in-out infinite',
            }}
          />
        </svg>

        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: '5px',
            height: '5px',
            borderRadius: '999px',
            background: '#FEF08A',
            boxShadow: '0 0 8px rgba(250, 204, 21, 0.65)',
            animation: 'minimalLoaderDot 1.4s ease-in-out infinite',
          }}
        />
      </div>

      <span
        style={{
          marginTop: '14px',
          fontSize: '0.68rem',
          fontWeight: 600,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: 'rgba(148, 163, 184, 0.72)',
          animation: 'minimalLoaderLabel 1.6s ease-in-out infinite',
          userSelect: 'none',
        }}
      >
        Loading
      </span>

      <style>{`
        @keyframes minimalLoaderRotate {
          100% { transform: rotate(360deg); }
        }
        @keyframes minimalLoaderDash {
          0% { stroke-dasharray: 1, 100; stroke-dashoffset: 0; }
          50% { stroke-dasharray: 64, 100; stroke-dashoffset: -24; }
          100% { stroke-dasharray: 64, 100; stroke-dashoffset: -100; }
        }
        @keyframes minimalLoaderDot {
          0%, 100% { transform: scale(0.75); opacity: 0.45; }
          50% { transform: scale(1.1); opacity: 0.95; }
        }
        @keyframes minimalLoaderLabel {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 0.85; }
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
            'radial-gradient(circle at 50% 48%, rgba(250, 204, 21, 0.06) 0%, transparent 45%), #090E1A',
        }}
      >
        {content}
      </div>
    );
  }

  return content;
};

export default Loader;
