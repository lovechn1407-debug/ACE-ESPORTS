import React, { createContext, useContext, useState, useEffect } from 'react';
import { ref, onValue, set } from 'firebase/database';
import { db } from '../firebase';

export type HeaderStyleMode = 'solid' | 'gradient' | 'glass';
export type FooterStyleMode = 'solid' | 'floating' | 'glass' | 'gradient';

export interface ThemeColors {
  'primary-bg': string;
  'secondary-bg': string;
  'card-bg': string;
  'text-primary': string;
  'text-secondary': string;
  'accent-color': string;
  'accent-secondary'?: string;
  'primary-button-bg': string;
  'border-color': string;
  'success-color': string;
  'danger-color': string;
  'warning-color': string;
  'info-color': string;
  'sidebar-bg'?: string;
  // Header & Footer customization tokens
  'header-bg'?: string;
  'header-text'?: string;
  'header-border'?: string;
  'wallet-bg'?: string;
  'wallet-text'?: string;
  'bottom-nav-bg'?: string;
  'footer-text'?: string;
  'footer-active'?: string;
  'footer-border'?: string;
  'footer-center-bg'?: string;
  'footer-center-text'?: string;
  headerStyle?: HeaderStyleMode;
  footerStyle?: FooterStyleMode;
  cardRadius?: number;
  cardGlow?: boolean;
  activePreset?: string;
}

export interface ThemePresetMeta {
  id: string;
  name: string;
  category: 'occasion' | 'esports';
  subtitle: string;
  theme: ThemeColors;
}

export const defaultTheme: ThemeColors = {
  'primary-bg': '#0F172A',
  'secondary-bg': '#1E293B',
  'card-bg': '#1E293B',
  'sidebar-bg': '#111827',
  'text-primary': '#F1F5F9',
  'text-secondary': '#94A3B8',
  'accent-color': '#FACC15',
  'accent-secondary': '#F59E0B',
  'primary-button-bg': '#3B82F6',
  'border-color': '#334155',
  'success-color': '#10B981',
  'danger-color': '#EF4444',
  'warning-color': '#F59E0B',
  'info-color': '#60A5FA',
  'header-bg': '#162033',
  'header-text': '#F8FAFC',
  'header-border': '#293548',
  'wallet-bg': '#FACC15',
  'wallet-text': '#0F172A',
  'bottom-nav-bg': '#162033',
  'footer-text': '#94A3B8',
  'footer-active': '#FACC15',
  'footer-border': '#293548',
  'footer-center-bg': '#FACC15',
  'footer-center-text': '#0F172A',
  headerStyle: 'glass',
  footerStyle: 'floating',
  cardRadius: 12,
  cardGlow: false,
  activePreset: 'default',
};

export const THEME_PRESET_LIST: ThemePresetMeta[] = [
  {
    id: 'default',
    name: 'Esports Slate',
    category: 'esports',
    subtitle: 'Clean midnight navy & arena gold',
    theme: defaultTheme,
  },
  {
    id: 'diwali',
    name: 'Royal Diwali',
    category: 'occasion',
    subtitle: 'Deep temple plum, diya gold & warm saffron',
    theme: {
      ...defaultTheme,
      'primary-bg': '#14081A',
      'secondary-bg': '#22102E',
      'card-bg': '#1E0E29',
      'sidebar-bg': '#0E0513',
      'text-primary': '#FFF7ED',
      'text-secondary': '#D8B48A',
      'accent-color': '#FBBF24',
      'accent-secondary': '#F97316',
      'primary-button-bg': '#EA580C',
      'border-color': '#4A2259',
      'header-bg': '#240F30',
      'header-text': '#FEF3C7',
      'header-border': '#78350F',
      'wallet-bg': '#FBBF24',
      'wallet-text': '#1C0A00',
      'bottom-nav-bg': '#1D0C26',
      'footer-text': '#CBA67C',
      'footer-active': '#FBBF24',
      'footer-border': '#6B3410',
      'footer-center-bg': '#F59E0B',
      'footer-center-text': '#1C0A00',
      headerStyle: 'gradient',
      footerStyle: 'floating',
      cardRadius: 14,
      cardGlow: true,
      activePreset: 'diwali',
    },
  },
  {
    id: 'holi',
    name: 'Holi Gulal Splash',
    category: 'occasion',
    subtitle: 'Indigo night with magenta, violet & aqua accents',
    theme: {
      ...defaultTheme,
      'primary-bg': '#0C1024',
      'secondary-bg': '#161B3B',
      'card-bg': '#151A36',
      'sidebar-bg': '#080B1A',
      'text-primary': '#F8FAFC',
      'text-secondary': '#A5B4FC',
      'accent-color': '#EC4899',
      'accent-secondary': '#06B6D4',
      'primary-button-bg': '#8B5CF6',
      'border-color': '#2E3669',
      'header-bg': '#1A1742',
      'header-text': '#FFFFFF',
      'header-border': '#6D28D9',
      'wallet-bg': '#EC4899',
      'wallet-text': '#FFFFFF',
      'bottom-nav-bg': '#141738',
      'footer-text': '#A5B4FC',
      'footer-active': '#22D3EE',
      'footer-border': '#4C1D95',
      'footer-center-bg': '#EC4899',
      'footer-center-text': '#FFFFFF',
      headerStyle: 'gradient',
      footerStyle: 'floating',
      cardRadius: 14,
      cardGlow: true,
      activePreset: 'holi',
    },
  },
  {
    id: 'independence',
    name: 'Tiranga / Independence',
    category: 'occasion',
    subtitle: 'Charcoal navy with subtle saffron, white & green accents',
    theme: {
      ...defaultTheme,
      'primary-bg': '#091118',
      'secondary-bg': '#12202B',
      'card-bg': '#101D28',
      'sidebar-bg': '#060C12',
      'text-primary': '#F8FAFC',
      'text-secondary': '#94A3B8',
      'accent-color': '#FF9933',
      'accent-secondary': '#16A34A',
      'primary-button-bg': '#1D4ED8',
      'border-color': '#23384A',
      'header-bg': '#0F1A24',
      'header-text': '#FFFFFF',
      'header-border': '#FF9933',
      'wallet-bg': '#FF9933',
      'wallet-text': '#091118',
      'bottom-nav-bg': '#0E1922',
      'footer-text': '#CBD5E1',
      'footer-active': '#FF9933',
      'footer-border': '#138808',
      'footer-center-bg': '#16A34A',
      'footer-center-text': '#FFFFFF',
      headerStyle: 'glass',
      footerStyle: 'solid',
      cardRadius: 12,
      cardGlow: true,
      activePreset: 'independence',
    },
  },
  {
    id: 'eid',
    name: 'Eid Mubarak',
    category: 'occasion',
    subtitle: 'Royal crescent emerald & champagne gold trim',
    theme: {
      ...defaultTheme,
      'primary-bg': '#051614',
      'secondary-bg': '#0C2824',
      'card-bg': '#0A221E',
      'sidebar-bg': '#03100E',
      'text-primary': '#F0FDF4',
      'text-secondary': '#86EFAC',
      'accent-color': '#EAB308',
      'accent-secondary': '#FDE047',
      'primary-button-bg': '#059669',
      'border-color': '#18473F',
      'header-bg': '#09221E',
      'header-text': '#FEF9C3',
      'header-border': '#854D0E',
      'wallet-bg': '#EAB308',
      'wallet-text': '#051614',
      'bottom-nav-bg': '#081F1B',
      'footer-text': '#86EFAC',
      'footer-active': '#FACC15',
      'footer-border': '#1B5248',
      'footer-center-bg': '#EAB308',
      'footer-center-text': '#051614',
      headerStyle: 'gradient',
      footerStyle: 'glass',
      cardRadius: 14,
      cardGlow: true,
      activePreset: 'eid',
    },
  },
  {
    id: 'navratri',
    name: 'Navratri Garba Night',
    category: 'occasion',
    subtitle: 'Royal lotus indigo, festive rose & marigold',
    theme: {
      ...defaultTheme,
      'primary-bg': '#120A24',
      'secondary-bg': '#1F133D',
      'card-bg': '#1C1136',
      'sidebar-bg': '#0B0617',
      'text-primary': '#FFF1F2',
      'text-secondary': '#FDA4AF',
      'accent-color': '#F43F5E',
      'accent-secondary': '#F59E0B',
      'primary-button-bg': '#E11D48',
      'border-color': '#3E256E',
      'header-bg': '#241345',
      'header-text': '#FFE4E6',
      'header-border': '#BE123C',
      'wallet-bg': '#F59E0B',
      'wallet-text': '#1A0B02',
      'bottom-nav-bg': '#1B0F33',
      'footer-text': '#FDA4AF',
      'footer-active': '#FBBF24',
      'footer-border': '#4C1D95',
      'footer-center-bg': '#F43F5E',
      'footer-center-text': '#FFFFFF',
      headerStyle: 'gradient',
      footerStyle: 'floating',
      cardRadius: 14,
      cardGlow: true,
      activePreset: 'navratri',
    },
  },
  {
    id: 'makarSankranti',
    name: 'Sankranti Kite Sky',
    category: 'occasion',
    subtitle: 'Twilight azure, sunlit kite orange & bright amber',
    theme: {
      ...defaultTheme,
      'primary-bg': '#091526',
      'secondary-bg': '#122642',
      'card-bg': '#10213A',
      'sidebar-bg': '#060F1C',
      'text-primary': '#F0F9FF',
      'text-secondary': '#93C5FD',
      'accent-color': '#FB923C',
      'accent-secondary': '#FACC15',
      'primary-button-bg': '#0284C7',
      'border-color': '#1E3F6B',
      'header-bg': '#102442',
      'header-text': '#F0F9FF',
      'header-border': '#EA580C',
      'wallet-bg': '#FB923C',
      'wallet-text': '#091526',
      'bottom-nav-bg': '#0E1F38',
      'footer-text': '#93C5FD',
      'footer-active': '#FACC15',
      'footer-border': '#1E3F6B',
      'footer-center-bg': '#FB923C',
      'footer-center-text': '#091526',
      headerStyle: 'gradient',
      footerStyle: 'glass',
      cardRadius: 12,
      cardGlow: false,
      activePreset: 'makarSankranti',
    },
  },
  {
    id: 'christmas',
    name: 'Winter Christmas',
    category: 'occasion',
    subtitle: 'Frosted evergreen pine, cranberry red & warm gold',
    theme: {
      ...defaultTheme,
      'primary-bg': '#081712',
      'secondary-bg': '#112920',
      'card-bg': '#0F241C',
      'sidebar-bg': '#050F0B',
      'text-primary': '#F8FAFC',
      'text-secondary': '#A7F3D0',
      'accent-color': '#EF4444',
      'accent-secondary': '#FBBF24',
      'primary-button-bg': '#DC2626',
      'border-color': '#214739',
      'header-bg': '#132B21',
      'header-text': '#FFFFFF',
      'header-border': '#991B1B',
      'wallet-bg': '#FBBF24',
      'wallet-text': '#081712',
      'bottom-nav-bg': '#0E241C',
      'footer-text': '#A7F3D0',
      'footer-active': '#FBBF24',
      'footer-border': '#255242',
      'footer-center-bg': '#DC2626',
      'footer-center-text': '#FFFFFF',
      headerStyle: 'glass',
      footerStyle: 'floating',
      cardRadius: 14,
      cardGlow: true,
      activePreset: 'christmas',
    },
  },
  {
    id: 'newYear',
    name: 'New Year Midnight',
    category: 'occasion',
    subtitle: 'Obsidian tuxedo black & 24K champagne gold',
    theme: {
      ...defaultTheme,
      'primary-bg': '#07080D',
      'secondary-bg': '#12141F',
      'card-bg': '#10121C',
      'sidebar-bg': '#040508',
      'text-primary': '#FFFFFF',
      'text-secondary': '#CBD5E1',
      'accent-color': '#F59E0B',
      'accent-secondary': '#FDE68A',
      'primary-button-bg': '#D97706',
      'border-color': '#272B3F',
      'header-bg': '#11131E',
      'header-text': '#FEF3C7',
      'header-border': '#92400E',
      'wallet-bg': '#FDE68A',
      'wallet-text': '#07080D',
      'bottom-nav-bg': '#0E1019',
      'footer-text': '#94A3B8',
      'footer-active': '#FDE68A',
      'footer-border': '#2C3147',
      'footer-center-bg': '#F59E0B',
      'footer-center-text': '#07080D',
      headerStyle: 'gradient',
      footerStyle: 'floating',
      cardRadius: 12,
      cardGlow: true,
      activePreset: 'newYear',
    },
  },
  {
    id: 'cricket',
    name: 'Stadium Matchday',
    category: 'esports',
    subtitle: 'Floodlight arena blue, electric cyan & trophy gold',
    theme: {
      ...defaultTheme,
      'primary-bg': '#071226',
      'secondary-bg': '#0E2040',
      'card-bg': '#0C1C38',
      'sidebar-bg': '#040B18',
      'text-primary': '#F8FAFC',
      'text-secondary': '#93C5FD',
      'accent-color': '#22D3EE',
      'accent-secondary': '#FACC15',
      'primary-button-bg': '#2563EB',
      'border-color': '#1B3766',
      'header-bg': '#0C1D3A',
      'header-text': '#FFFFFF',
      'header-border': '#0284C7',
      'wallet-bg': '#FACC15',
      'wallet-text': '#071226',
      'bottom-nav-bg': '#0A1830',
      'footer-text': '#93C5FD',
      'footer-active': '#22D3EE',
      'footer-border': '#1B3766',
      'footer-center-bg': '#22D3EE',
      'footer-center-text': '#071226',
      headerStyle: 'gradient',
      footerStyle: 'solid',
      cardRadius: 12,
      cardGlow: false,
      activePreset: 'cricket',
    },
  },
  {
    id: 'cyberpunk',
    name: 'Cyber Neon Arena',
    category: 'esports',
    subtitle: 'Sharp edges, laser cyan & crimson-rose contrast',
    theme: {
      ...defaultTheme,
      'primary-bg': '#090910',
      'secondary-bg': '#12131F',
      'card-bg': '#10111C',
      'sidebar-bg': '#05050A',
      'text-primary': '#F1F5F9',
      'text-secondary': '#94A3B8',
      'accent-color': '#06B6D4',
      'accent-secondary': '#EC4899',
      'primary-button-bg': '#E11D48',
      'border-color': '#1F2937',
      'header-bg': '#0D0E18',
      'header-text': '#E0F2FE',
      'header-border': '#06B6D4',
      'wallet-bg': '#06B6D4',
      'wallet-text': '#04070D',
      'bottom-nav-bg': '#0B0C14',
      'footer-text': '#64748B',
      'footer-active': '#06B6D4',
      'footer-border': '#0E7490',
      'footer-center-bg': '#EC4899',
      'footer-center-text': '#FFFFFF',
      headerStyle: 'glass',
      footerStyle: 'solid',
      cardRadius: 4,
      cardGlow: true,
      activePreset: 'cyberpunk',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald VIP',
    category: 'esports',
    subtitle: 'Forest jade dark surfaces with clean mint accent',
    theme: {
      ...defaultTheme,
      'primary-bg': '#061510',
      'secondary-bg': '#0E2920',
      'card-bg': '#0C231B',
      'sidebar-bg': '#040E0A',
      'text-primary': '#ECFDF5',
      'text-secondary': '#6EE7B7',
      'accent-color': '#10B981',
      'accent-secondary': '#34D399',
      'primary-button-bg': '#059669',
      'border-color': '#184435',
      'header-bg': '#0A2119',
      'header-text': '#ECFDF5',
      'header-border': '#047857',
      'wallet-bg': '#34D399',
      'wallet-text': '#05150F',
      'bottom-nav-bg': '#091E17',
      'footer-text': '#6EE7B7',
      'footer-active': '#34D399',
      'footer-border': '#164233',
      'footer-center-bg': '#10B981',
      'footer-center-text': '#04140E',
      headerStyle: 'glass',
      footerStyle: 'floating',
      cardRadius: 12,
      cardGlow: false,
      activePreset: 'emerald',
    },
  },
];

export const themePresets: Record<string, ThemeColors> = Object.fromEntries(
  THEME_PRESET_LIST.map((p) => [p.id, p.theme])
);

const ALL_PRESET_CLASSES = THEME_PRESET_LIST.map((p) => `theme-${p.id}`);

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) =>
    lNorm - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function normalizeThemePayload(raw: any): ThemeColors {
  if (!raw || typeof raw !== 'object') return defaultTheme;

  // Backward compatibility if an older admin saved raw HSL numbers
  if (typeof raw['primary-bg'] !== 'string' && typeof raw.primaryH === 'number') {
    const basePreset = raw.activePreset && themePresets[raw.activePreset] ? themePresets[raw.activePreset] : defaultTheme;
    const pHex = hslToHex(raw.primaryH, raw.primaryS ?? 85, raw.primaryL ?? 52);
    const aHex = hslToHex(raw.accentH ?? 47, raw.accentS ?? 95, raw.accentL ?? 53);
    const bgHex = hslToHex(raw.primaryH, Math.min(60, raw.primaryS ?? 50), raw.bgL ?? 9);
    const cardHex = hslToHex(raw.primaryH, Math.min(50, raw.primaryS ?? 45), (raw.bgL ?? 9) + 6);
    return {
      ...basePreset,
      'primary-bg': bgHex,
      'secondary-bg': cardHex,
      'card-bg': cardHex,
      'header-bg': cardHex,
      'bottom-nav-bg': cardHex,
      'primary-button-bg': pHex,
      'accent-color': aHex,
      'wallet-bg': aHex,
      'footer-active': aHex,
      'footer-center-bg': aHex,
      activePreset: raw.activePreset || 'custom',
    };
  }

  return { ...defaultTheme, ...raw };
}

interface ThemeContextProps {
  currentTheme: ThemeColors;
  saveTheme: (colors: ThemeColors) => Promise<void>;
  resetTheme: () => Promise<void>;
  applyPreset: (presetName: string) => void;
}

const ThemeContext = createContext<ThemeContextProps | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTheme, setCurrentTheme] = useState<ThemeColors>(defaultTheme);

  const applyThemeColors = (theme: ThemeColors) => {
    const root = document.documentElement;
    const colorKeys: (keyof ThemeColors)[] = [
      'primary-bg',
      'secondary-bg',
      'card-bg',
      'sidebar-bg',
      'text-primary',
      'text-secondary',
      'accent-color',
      'accent-secondary',
      'primary-button-bg',
      'border-color',
      'success-color',
      'danger-color',
      'warning-color',
      'info-color',
      'header-bg',
      'header-text',
      'header-border',
      'wallet-bg',
      'wallet-text',
      'bottom-nav-bg',
      'footer-text',
      'footer-active',
      'footer-border',
      'footer-center-bg',
      'footer-center-text',
    ];

    colorKeys.forEach((key) => {
      const val = theme[key];
      if (typeof val === 'string' && val.trim()) {
        root.style.setProperty(`--${key}`, val);
      }
    });

    const accent1 = theme['accent-color'] || '#FACC15';
    const accent2 = theme['accent-secondary'] || '#F59E0B';
    root.style.setProperty('--accent-gradient', `linear-gradient(135deg, ${accent1}, ${accent2})`);
    root.style.setProperty(
      '--header-gradient',
      `linear-gradient(135deg, ${theme['header-bg'] || theme['secondary-bg']}, ${theme['primary-bg']})`
    );
    root.style.setProperty(
      '--footer-gradient',
      `linear-gradient(180deg, ${theme['bottom-nav-bg'] || theme['secondary-bg']}, ${theme['sidebar-bg'] || theme['primary-bg']})`
    );
    root.style.setProperty('--card-radius', `${theme.cardRadius ?? 12}px`);

    if (typeof document !== 'undefined') {
      const body = document.body;
      ALL_PRESET_CLASSES.forEach((c) => body.classList.remove(c));
      body.classList.remove(
        'header-style-solid',
        'header-style-gradient',
        'header-style-glass',
        'footer-style-solid',
        'footer-style-floating',
        'footer-style-glass',
        'footer-style-gradient',
        'theme-card-glow'
      );

      if (theme.activePreset && theme.activePreset !== 'custom') {
        body.classList.add(`theme-${theme.activePreset}`);
      }
      body.classList.add(`header-style-${theme.headerStyle || 'glass'}`);
      body.classList.add(`footer-style-${theme.footerStyle || 'solid'}`);
      if (theme.cardGlow) {
        body.classList.add('theme-card-glow');
      }
    }
  };

  useEffect(() => {
    const themeRef = ref(db, 'settings/theme');
    const unsubscribe = onValue(themeRef, (snapshot) => {
      if (snapshot.exists()) {
        const normalized = normalizeThemePayload(snapshot.val());
        setCurrentTheme(normalized);
        applyThemeColors(normalized);
      } else {
        setCurrentTheme(defaultTheme);
        applyThemeColors(defaultTheme);
      }
    });

    return () => unsubscribe();
  }, []);

  const saveTheme = async (colors: ThemeColors) => {
    await set(ref(db, 'settings/theme'), colors);
  };

  const resetTheme = async () => {
    await set(ref(db, 'settings/theme'), defaultTheme);
  };

  const applyPreset = (presetName: string) => {
    const preset = themePresets[presetName] || defaultTheme;
    setCurrentTheme(preset);
    applyThemeColors(preset);
  };

  return (
    <ThemeContext.Provider value={{ currentTheme, saveTheme, resetTheme, applyPreset }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
};
