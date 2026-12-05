import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap-icons/font/bootstrap-icons.css'
import { syncPortalStylesheets } from './utils/stylesheetManager'
import App from './App.tsx'
import { SettingsProvider } from './contexts/SettingsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'

// Import Bootstrap JS for legacy user modal interactions
import 'bootstrap/dist/js/bootstrap.bundle.min.js';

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
