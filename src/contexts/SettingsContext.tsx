import React, { createContext, useContext, useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';
import { getCachedRtdb, setCachedRtdb } from '../utils/rtdbCache';
import { preloadImages } from '../utils/imageCache';

export interface MaintenanceSettings {
  isActive: boolean;
  template?: string;
  title: string;
  description: string;
  showTimer?: boolean;
  endTime?: number | string | null;
  updatedAt?: number;
}

export interface HeadlineSettings {
  isActive: boolean;
  speed: number;
  content?: Record<string, string>;
}

export interface AppSettings {
  appName?: string;
  supportContact?: string;
  minWithdraw?: number;
  qrCodeUrl?: string;
  logoUrl?: string;
  signupBonus?: number;
  referralBonus?: number;
  maintenance?: MaintenanceSettings;
  headline?: HeadlineSettings;
  upiDetails?: string;
  maintenanceMode?: boolean;
  announcementText?: string;
  currencySymbol?: 'rupee' | 'diamond';
  paymentMode?: 'manual_qr' | 'cashfree';
  antiSpamEnabled?: boolean;
  policyPrivacy?: string;
  policyTerms?: string;
  policyRefund?: string;
  policyFairPlay?: string;
  theme?: {
    primaryH: number;
    primaryS: number;
    primaryL: number;
    accentH: number;
    accentS: number;
    accentL: number;
    bgL: number;
    cardOpacity: number;
    activePreset?: string;
  };
  updateConfig?: {
    lastHardRefresh?: number;
    forceUpdate?: boolean;
    appVersion?: string;
    appLink?: string;
  };
}


interface SettingsContextProps {
  settings: AppSettings;
  loading: boolean;
}

const SettingsContext = createContext<SettingsContextProps | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const cachedInitial = getCachedRtdb<AppSettings>('settings', 24 * 60 * 60 * 1000);
  const [settings, setSettings] = useState<AppSettings>(() => cachedInitial || {});
  const [loading, setLoading] = useState(!cachedInitial);

  useEffect(() => {
    if (cachedInitial) {
      preloadImages([cachedInitial.logoUrl, cachedInitial.qrCodeUrl]);
    }
    const settingsRef = ref(db, 'settings');
    const unsubscribe = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val() as AppSettings;
        setSettings(val);
        setCachedRtdb('settings', val);
        preloadImages([val.logoUrl, val.qrCodeUrl]);
      }
      setLoading(false);
    }, (err) => {
      console.error('Error fetching settings:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used within a SettingsProvider');
  return context;
};
