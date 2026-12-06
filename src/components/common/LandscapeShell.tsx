import React, { useEffect, useLayoutEffect } from 'react';
import '../../styles/landscape-game.css';

interface LandscapeShellProps {
  children: React.ReactNode;
}

/**
 * Forces the user portal into an always-landscape viewport (CSS 90deg rotation on portrait
 * devices plus best-effort Screen Orientation API lock).
 */
const LandscapeShell: React.FC<LandscapeShellProps> = ({ children }) => {
  useLayoutEffect(() => {
    document.body.classList.add('landscape-user-mode');
    return () => {
      document.body.classList.remove('landscape-user-mode');
    };
  }, []);

  useEffect(() => {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;

    if (orientation && typeof orientation.lock === 'function') {
      orientation.lock('landscape').catch(() => {
        // Non-fullscreen mobile browsers disallow lock(); CSS rotation fallback keeps landscape enforced.
      });
    }
  }, []);

  return <div className="landscape-stage">{children}</div>;
};

export default LandscapeShell;
