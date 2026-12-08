import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap-icons/font/bootstrap-icons.css'
import { syncPortalStylesheets } from './utils/stylesheetManager'
import { installGlobalImageResilience } from './utils/imageCache'
import App from './App.tsx'
import { SettingsProvider } from './contexts/SettingsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'

// Import Bootstrap JS for legacy user modal interactions
import 'bootstrap/dist/js/bootstrap.bundle.min.js';

// Enable app-wide image CDN acceleration, auto-retry, and texture preloading
installGlobalImageResilience();

// Register Service Worker so images & fonts survive refreshes and back navigation instantly
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore SW registration failures in unsupported contexts
    });
  });
}

// Synchronously attach only the stylesheets for the initial route before first paint
if (typeof document !== 'undefined') {
  const isInitialAdmin = /\/[^/]+\/admin(\/.*)?$/.test(window.location.pathname);
  if (isInitialAdmin) {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.add('admin-body', 'dark');
    document.body.setAttribute('data-theme', 'dark');
  }
  syncPortalStylesheets(isInitialAdmin);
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
