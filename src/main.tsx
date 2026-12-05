import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import bootstrapCssUrl from 'bootstrap/dist/css/bootstrap.min.css?url'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './index.css'
import './admin-heroui.css'
import App from './App.tsx'
import { SettingsProvider } from './contexts/SettingsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'

// Import Bootstrap JS for legacy user modal interactions
import 'bootstrap/dist/js/bootstrap.bundle.min.js';

// Load Bootstrap CSS only outside /:org/admin so HeroUI v3 Admin runs completely clash-free
if (typeof document !== 'undefined') {
  const isInitialAdmin = /\/[^/]+\/admin\/?$/.test(window.location.pathname);
  const link = document.createElement('link');
  link.id = 'legacy-bootstrap-css';
  link.rel = 'stylesheet';
  link.href = bootstrapCssUrl;
  link.disabled = isInitialAdmin;
  document.head.appendChild(link);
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
