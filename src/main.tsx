import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import bootstrapCssUrl from 'bootstrap/dist/css/bootstrap.min.css?url'
import 'bootstrap-icons/font/bootstrap-icons.css'
import indexCssUrl from './index.css?url'
import adminHerouiCssUrl from './admin-heroui.css?url'
import App from './App.tsx'
import { SettingsProvider } from './contexts/SettingsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'

// Import Bootstrap JS for legacy user modal interactions
import 'bootstrap/dist/js/bootstrap.bundle.min.js';

// Isolate legacy Bootstrap + index.css (user/master) from HeroUI v3 + Tailwind v4 (/:org/admin)
if (typeof document !== 'undefined') {
  const isInitialAdmin = /\/[^/]+\/admin(\/.*)?$/.test(window.location.pathname);

  const ensureLink = (id: string, href: string, disabled: boolean) => {
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
    }
    link.disabled = disabled;
    return link;
  };

  // Strict order: Bootstrap FIRST, then index.css (so index.css overrides Bootstrap identically to legacy),
  // and admin-heroui.css LAST (only enabled inside AdminApp).
  ensureLink('legacy-bootstrap-css', bootstrapCssUrl, isInitialAdmin);
  ensureLink('legacy-index-css', indexCssUrl, isInitialAdmin);
  ensureLink('admin-heroui-css', adminHerouiCssUrl, !isInitialAdmin);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <ThemeProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </SettingsProvider>
  </StrictMode>,
)
