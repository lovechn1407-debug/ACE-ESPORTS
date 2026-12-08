import React from 'react';

export const SpinWheel3DIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="sw_rim" cx="35%" cy="25%" r="75%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </radialGradient>
      <linearGradient id="sw_base" x1="24" y1="6" x2="24" y2="45" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#581C87" />
        <stop offset="100%" stopColor="#1E1B4B" />
      </linearGradient>
      <linearGradient id="sw_p1" x1="24" y1="7" x2="40" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E879F9" />
        <stop offset="100%" stopColor="#9333EA" />
      </linearGradient>
      <linearGradient id="sw_p2" x1="24" y1="24" x2="40" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="sw_p3" x1="8" y1="24" x2="24" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
      <linearGradient id="sw_p4" x1="8" y1="7" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#C084FC" />
        <stop offset="100%" stopColor="#6D28D9" />
      </linearGradient>
      <radialGradient id="sw_gloss" cx="38%" cy="25%" r="65%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
        <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
      </radialGradient>
      <filter id="sw_shadow" x="-15%" y="-10%" width="130%" height="135%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#7E22CE" floodOpacity="0.45" />
      </filter>
    </defs>

    {/* 3D Cylinder Extrusion */}
    <ellipse cx="24" cy="27.5" rx="18" ry="17" fill="url(#sw_base)" />
    <g filter="url(#sw_shadow)">
      {/* Outer Gold Bezel */}
      <circle cx="24" cy="24" r="18" fill="url(#sw_rim)" />
      <circle cx="24" cy="24" r="15.2" fill="#1E1B4B" />

      {/* 4 Vibrant Glossy Wedges */}
      <path d="M24 24 L24 9 A15 15 0 0 1 39 24 Z" fill="url(#sw_p1)" />
      <path d="M24 24 L39 24 A15 15 0 0 1 24 39 Z" fill="url(#sw_p2)" />
      <path d="M24 24 L24 39 A15 15 0 0 1 9 24 Z" fill="url(#sw_p3)" />
      <path d="M24 24 L9 24 A15 15 0 0 1 24 9 Z" fill="url(#sw_p4)" />

      {/* Divider Spokes */}
      <path d="M24 9V39M9 24H39" stroke="#FEF08A" strokeWidth="1.2" strokeOpacity="0.65" />

      {/* Spherical Gloss Sheen */}
      <circle cx="24" cy="24" r="15" fill="url(#sw_gloss)" />

      {/* 3D Center Hub */}
      <circle cx="24" cy="24.8" r="5" fill="#78350F" />
      <circle cx="24" cy="24" r="5" fill="url(#sw_rim)" />
      <circle cx="23" cy="22.8" r="1.8" fill="#FEF9C3" opacity="0.85" />

      {/* Top Ruby Pointer */}
      <path d="M20.5 6.5 L27.5 6.5 L24 13 Z" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1" strokeLinejoin="round" />
    </g>
  </svg>
);

export const WalletDeposit3DIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="wd_coin" x1="16" y1="6" x2="34" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="wd_body_back" x1="8" y1="14" x2="40" y2="39" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#047857" />
        <stop offset="100%" stopColor="#022C22" />
      </linearGradient>
      <linearGradient id="wd_body" x1="7" y1="16" x2="39" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34D399" />
        <stop offset="48%" stopColor="#10B981" />
        <stop offset="100%" stopColor="#065F46" />
      </linearGradient>
      <linearGradient id="wd_flap" x1="25" y1="22" x2="42" y2="33" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#A7F3D0" />
        <stop offset="55%" stopColor="#10B981" />
        <stop offset="100%" stopColor="#047857" />
      </linearGradient>
      <filter id="wd_shadow" x="-15%" y="-10%" width="130%" height="135%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#059669" floodOpacity="0.45" />
      </filter>
    </defs>

    <g filter="url(#wd_shadow)">
      {/* 3D Peeking Gold Coins */}
      <circle cx="29" cy="15" r="7.5" fill="#B45309" />
      <circle cx="29" cy="13.5" r="7.5" fill="url(#wd_coin)" />
      <circle cx="29" cy="13.5" r="5.2" stroke="#FEF9C3" strokeWidth="0.9" strokeOpacity="0.65" />

      <circle cx="20" cy="17.5" r="7" fill="#B45309" />
      <circle cx="20" cy="16" r="7" fill="url(#wd_coin)" />
      <circle cx="20" cy="16" r="4.8" stroke="#FEF9C3" strokeWidth="0.9" strokeOpacity="0.65" />

      {/* Back Depth Shell */}
      <rect x="7" y="17.5" width="33" height="23.5" rx="6" fill="url(#wd_body_back)" />

      {/* Front Glossy Wallet Face */}
      <rect x="6" y="16" width="33" height="23" rx="6" fill="url(#wd_body)" />
      <path d="M9 17.2H36" stroke="#D1FAE5" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.7" />

      {/* 3D Clasp Strap */}
      <rect x="27" y="23" width="14" height="9" rx="4.5" fill="#064E3B" />
      <rect x="27" y="22" width="14" height="8.5" rx="4.25" fill="url(#wd_flap)" />
      <circle cx="31.5" cy="26.2" r="2.2" fill="#FEF08A" />
      <circle cx="31" cy="25.6" r="0.8" fill="#FFFFFF" />
    </g>
  </svg>
);

export const BlockedLock3DIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="bl_body" x1="12" y1="20" x2="36" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FCA5A5" />
        <stop offset="45%" stopColor="#EF4444" />
        <stop offset="100%" stopColor="#991B1B" />
      </linearGradient>
      <linearGradient id="bl_shackle" x1="16" y1="7" x2="32" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
    </defs>
    <path d="M16 21V15C16 10.6 19.6 7 24 7C28.4 7 32 10.6 32 15V21" stroke="url(#bl_shackle)" strokeWidth="4.2" strokeLinecap="round" />
    <rect x="11" y="21" width="26" height="21" rx="5.5" fill="#7F1D1D" />
    <rect x="11" y="19.5" width="26" height="20.5" rx="5.5" fill="url(#bl_body)" />
    <circle cx="24" cy="28" r="2.7" fill="#FEF2F2" />
    <rect x="22.7" y="29" width="2.6" height="5" rx="1.3" fill="#FEF2F2" />
  </svg>
);

export const TrophyCup3DIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="tr_gold" x1="12" y1="8" x2="36" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF9C3" />
        <stop offset="35%" stopColor="#FACC15" />
        <stop offset="78%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
      <linearGradient id="tr_highlight" x1="18" y1="9" x2="25" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="tr_base" x1="15" y1="36" x2="33" y2="43" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="50%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <filter id="tr_shadow" x="-15%" y="-10%" width="130%" height="135%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#2563EB" floodOpacity="0.45" />
      </filter>
    </defs>

    <g filter="url(#tr_shadow)">
      {/* 3D Side Handles */}
      <path d="M14 12H9.5C7.8 12 6.8 13.5 7.2 15.2C8 19 10.8 22 15 22.5" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M34 12H38.5C40.2 12 41.2 13.5 40.8 15.2C40 19 37.2 22 33 22.5" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />

      {/* Cup Stem */}
      <rect x="21" y="26" width="6" height="9" fill="#B45309" />
      <rect x="21.5" y="26" width="5" height="9" fill="url(#tr_gold)" />

      {/* Stepped 3D Pedestal */}
      <rect x="14" y="38.5" width="20" height="4.5" rx="2" fill="#1E3A8A" />
      <rect x="14" y="36.5" width="20" height="4.5" rx="2" fill="url(#tr_base)" />
      <rect x="17" y="33.8" width="14" height="3.2" rx="1.4" fill="url(#tr_gold)" />

      {/* Cup Bowl */}
      <path d="M13 8.5H35V18.5C35 24.5 30.2 28.5 24 28.5C17.8 28.5 13 24.5 13 18.5V8.5Z" fill="url(#tr_gold)" />
      <ellipse cx="24" cy="8.5" rx="11" ry="2.2" fill="#FEF08A" />
      <path d="M15.5 10.5H21.5V19C21.5 22.8 19.5 25 18 26C16.3 24.2 15.5 21.6 15.5 19V10.5Z" fill="url(#tr_highlight)" />

      {/* Center Star */}
      <path d="M24 13.5L25.4 16.4L28.6 16.8L26.3 19L26.9 22.2L24 20.7L21.1 22.2L21.7 19L19.4 16.8L22.6 16.4L24 13.5Z" fill="#FEF9C3" />
    </g>
  </svg>
);

export const ReferralCoins3DIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="rf_back_person" x1="12" y1="10" x2="27" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDBA74" />
        <stop offset="55%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#9A3412" />
      </linearGradient>
      <linearGradient id="rf_front_person" x1="18" y1="14" x2="34" y2="39" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FED7AA" />
        <stop offset="45%" stopColor="#FB923C" />
        <stop offset="100%" stopColor="#C2410C" />
      </linearGradient>
      <linearGradient id="rf_coin" x1="27" y1="22" x2="41" y2="39" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <filter id="rf_shadow" x="-15%" y="-10%" width="130%" height="135%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#EA580C" floodOpacity="0.45" />
      </filter>
    </defs>

    <g filter="url(#rf_shadow)">
      {/* Secondary 3D Figure (Back Left) */}
      <circle cx="16.5" cy="14" r="5" fill="url(#rf_back_person)" />
      <path d="M8 31C8 25.5 11.8 22 16.5 22C21.2 22 25 25.5 25 31V32.5H8V31Z" fill="url(#rf_back_person)" />

      {/* Primary 3D Figure (Foreground) */}
      <circle cx="24" cy="17.5" r="5.6" fill="#7C2D12" />
      <circle cx="24" cy="16.5" r="5.6" fill="url(#rf_front_person)" />
      <circle cx="22.4" cy="14.8" r="1.8" fill="#FFEDD5" opacity="0.7" />
      <path d="M13.5 36.5C13.5 30 18 26 24 26C30 26 34.5 30 34.5 36.5V38.5H13.5V36.5Z" fill="#7C2D12" />
      <path d="M13.5 35.5C13.5 29 18 25 24 25C30 25 34.5 29 34.5 35.5V37.5H13.5V35.5Z" fill="url(#rf_front_person)" />

      {/* 3D Floating Bonus Coin (Right) */}
      <circle cx="34.5" cy="33" r="8" fill="#92400E" />
      <circle cx="34.5" cy="31.5" r="8" fill="url(#rf_coin)" />
      <circle cx="34.5" cy="31.5" r="5.8" stroke="#FEF9C3" strokeWidth="1" strokeOpacity="0.7" />
      <text
        x="34.5"
        y="34.8"
        textAnchor="middle"
        fill="#78350F"
        fontSize="9.5"
        fontWeight="900"
        fontFamily="Poppins, sans-serif"
      >
        ₹
      </text>
    </g>
  </svg>
);
