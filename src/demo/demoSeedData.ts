import { getSpinResetPeriodKey } from '../utils/spinReset';
import { defaultTheme } from '../contexts/ThemeContext';

export const DEMO_UID = 'demo-player-001';

export const DEFAULT_ORG_LOGO =
  'https://i.ibb.co/mrK15Tmx/0f5b3f1a8dc07b9b74dd7f5b980b18d5.jpg';

export const DEFAULT_QR_URL =
  'https://i.ibb.co/mVKy2j0T/1754387057836.png';

// Real avatar portraits from root /uploads/avatars
const REAL_AVATARS = [
  'https://i.ibb.co/kVf7xdR6/Icon-face-Bloodmoonmk2-FP.png',
  'https://i.ibb.co/7xh60GmW/Icon-face-female-head-sc-Made-Man-A-B.png',
  'https://i.ibb.co/9k3YpHyN/Icon-face-Rank12.png',
  'https://i.ibb.co/wNgYQ4k2/Icon-face-fire-pass.png',
  'https://i.ibb.co/99ZYdVmn/Icon-face-VN-CW.png',
  'https://i.ibb.co/2Dw9cRt/Icon-face-16-Manual-02.png',
  'https://i.ibb.co/7tgRyKfC/Icon-face-rank-match.png',
  'https://i.ibb.co/JWXSnLhk/Icon-face-16-Manual-01.png',
  'https://i.ibb.co/zTsX1ZCK/Icon-face-male-head-sc-hayato-B.png',
  'https://i.ibb.co/kVh2KqQb/Icon-face-cny2019.png',
  'https://i.ibb.co/JWk5Rr8j/Icon-face-male-head-sc-monkeygod-B.png',
  'https://i.ibb.co/DPPr3hDg/Icon-face-male-head-sc-foodieboy-B.png',
  'https://i.ibb.co/KpCnr84X/Icon-face-female-head-sc-racergirl-B.png',
  'https://i.ibb.co/39ggVLFV/Icon-face-female-head-sc-bodyguard-B.png',
  'https://i.ibb.co/HDw96Vww/Icon-face-male-head-sc-seaman-B.png',
  'https://i.ibb.co/3Ysz5zyW/Icon-face-female-head-sc-runner-B.png',
  'https://i.ibb.co/hqbGGyR/Icon-face-normal.png',
  'https://i.ibb.co/MDcH5NbV/Icon-face-male04-head-B.png',
  'https://i.ibb.co/pjC0VrQg/Icon-face-female01-head-B.png',
  'https://i.ibb.co/kgwXqQfK/Icon-face-male-head-sc-cop-B.png',
  'https://i.ibb.co/20Ty3pgb/icon-7.png',
  'https://i.ibb.co/2L82ZRd/icon-6.png',
  'https://i.ibb.co/RpmmRmD7/icon-4.png',
  'https://i.ibb.co/7tp9x0f2/icon-5.png',
];

// Master & /uploads/banners profile banner library
const MASTER_PROFILE_BANNERS: Record<string, string> = {
  '-OXY0NGlfqdVSoPfB7l0': 'https://i.ibb.co/2w7LHDn/IMG-20250813-160210.jpg',
  '-OXY0UzGtpvGam7zwLHY': 'https://i.ibb.co/jvZXRtH5/IMG-20250813-155510.jpg',
  '-OXY0ZwjZcuXsZN55eP4': 'https://i.ibb.co/zV6mC0BN/IMG-20250813-155448.jpg',
  '-OXY0dMFiKIz4-mJdgJO': 'https://i.ibb.co/qL4JZxc0/IMG-20250813-155427.jpg',
  '-OXY0jNCC80yq46KHiNX': 'https://i.ibb.co/j9TTxHQJ/IMG-20250813-155414.jpg',
  '-OXY0o88-D9C74GWjhxR': 'https://i.ibb.co/MLtchKd/IMG-20250813-155358.jpg',
  '-OXY0wTBHTBlosM9UGrd': 'https://i.ibb.co/Fqm6yN6S/IMG-20250813-160750.jpg',
  '-OXY1-d7Wu-spWb5o5uo': 'https://i.ibb.co/SDd7wDqV/IMG-20250813-155636.jpg',
  '-OXY13wj2mKSpS2Zdjzk': 'https://i.ibb.co/7tsDFvcS/IMG-20250813-155622.jpg',
  '-OXY17c12nHPoVC1Pj2p': 'https://i.ibb.co/Xfw9SN6R/IMG-20250813-155611.jpg',
  '-OXY1BJJ_o_ulaRK9XFh': 'https://i.ibb.co/0jKNh1fF/IMG-20250813-155551.jpg',
  '-OXY1FXh3TprgDhZ16qY': 'https://i.ibb.co/yBgXqNNZ/IMG-20250813-155540.jpg',
  '-OXY1KFJp9CVa36oAthe': 'https://i.ibb.co/nsWjmhTK/IMG-20250813-155530.jpg',
  '-OXY1OZ7Qm_n80WGMvB5': 'https://i.ibb.co/sp1tfXjr/IMG-20250813-155520.jpg',
  '-OXY1hx9rCKvOP4J9b7p': 'https://i.ibb.co/kg48RfNf/IMG-20250813-155327.jpg',
  '-OXfttVMqVlZU-rHwkPe': 'https://i.ibb.co/S74s2RHc/IMG-20250814-094626.jpg',
  '-OXftvhElRUCUH0J4zOf': 'https://i.ibb.co/zWqV4GMK/IMG-20250814-094611.jpg',
  '-OXftyCdZHNvKNpuAWyV': 'https://i.ibb.co/x82mQWjQ/IMG-20250814-094603.jpg',
  '-OXfu-2ATQF14dnxG8je': 'https://i.ibb.co/qL29cNZS/IMG-20250814-094548.jpg',
};

const PROFILE_BANNER_URLS = Object.values(MASTER_PROFILE_BANNERS);

// Real masterLibrary matchBanners + /default tournament banners
const MASTER_MATCH_BANNERS = [
  'https://i.ibb.co/CZYb576/blob.webp',
  'https://i.ibb.co/DDBXJDpM/blob.webp',
  'https://i.ibb.co/YFFxjwd3/blob.webp',
  'https://i.ibb.co/ZR0d27zs/blob.webp',
  'https://i.ibb.co/vvj5tVj9/blob.webp',
  'https://i.ibb.co/gLZ8gmRs/IMG-20250806-191932.jpg',
  'https://i.ibb.co/3VL5xgZ/IMG-20250806-192641.jpg',
  'https://i.ibb.co/XxTdpxkw/IMG-20250806-191932.jpg',
  'https://i.ibb.co/rGx3cXnM/20250803-225018.jpg',
  'https://i.ibb.co/0RrH1xyK/IMG-20250813-160601.jpg',
];

// Real /uploads/badges
const REAL_BADGES = {
  '-OWyRuLi4ou3Wr7D0bc7': {
    imageUrl: 'https://i.ibb.co/4nyP3yBY/hq720-3-removebg-preview.png',
    name: 'ADMIN MAX',
    effect: 'light-sweep',
    effectColor: '#fe1616',
  },
  '-OWzEMYhzqBXyN22Oo6E': {
    imageUrl: 'https://i.ibb.co/WpnCSN5y/hq720-4-removebg-preview.png',
    name: 'MODERATOR',
    effect: 'glow',
    effectColor: '#38BDF8',
  },
  '-OWzEQBArA5f5NJVM00v': {
    imageUrl: 'https://i.ibb.co/twFF1sBk/hq720-1-removebg-preview.png',
    name: 'SPECIAL PLAYER',
    effect: 'sparkle',
    effectColor: '#C084FC',
  },
  '-OWzETBd0rp2GVS-PQ8g': {
    imageUrl: 'https://i.ibb.co/4wGTWZ3q/hq720-2-removebg-preview.png',
    name: 'VERIFIED',
    effect: 'glow',
    effectColor: '#10B981',
  },
  '-OWzEW_YS_JZ_sKu1C8h': {
    imageUrl: 'https://i.ibb.co/213sZ3MX/hq720-5-removebg-preview.png',
    name: 'LEADERBOARD',
    effect: 'light-sweep',
    effectColor: '#FACC15',
  },
  '-OXTsSggaxnssQRy9O7g': {
    imageUrl: 'https://i.ibb.co/C5FF515K/FF-SHORT-LOGO-PNG-2.png',
    name: 'FF LOGO',
    effect: 'none',
    effectColor: '#FFFFFF',
  },
};

export const DEMO_BADGE_LIBRARY = Object.values(REAL_BADGES);
const BADGE_LIST = DEMO_BADGE_LIBRARY;

// Real /default banned items
const DEFAULT_BANNED_ITEMS = [
  {
    id: '1796480155449_x0270',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/900000011.png',
    itemID: '900000011',
    name: 'All Vehicles',
  },
  {
    id: '1796480187603_7rl6i',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/900000019.png',
    itemID: '900000019',
    name: 'Horse',
  },
  {
    id: '1796480238464_a3rsj',
    description: 'All types of Double Vector',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/907102935.png',
    itemID: '907102935',
    name: 'Double Vector',
  },
];

// Realistic player roster pool (56 active players + 6 banned players)
const ROSTER_NAMES = [
  'ACE|ADARSH',
  'RUDRA_FF',
  'SHADOW_X9',
  'APEX_ARJUN',
  'VIPER_777',
  'TIGER_OP',
  'KAIZEN_FF',
  'ACE_INSIDER',
  'PHOENIX_IN',
  'COBRA_GG',
  'REAPER_X',
  'RUDRA_OP',
  'LOVE_OP',
  'SIMRAN_JI',
  'CREX_ESP',
  'DEVIL_RJ',
  'VENOM_PK',
  'GHOST_007',
  'RAIDEN_GG',
  'STORM_FF',
  'NOVA_ARYA',
  'ZEUS_OP',
  'KRONOS_77',
  'FLASH_VD',
  'ALPHA_RK',
  'SCORPIO_X',
  'HUNTER_99',
  'TITAN_SK',
  'STRIKER_BM',
  'ORION_FF',
  'FALCON_9',
  'CYBER_AK',
  'DRAKE_OP',
  'JOKER_IND',
  'NINJA_VV',
  'ROLEX_FF',
  'RAVAN_444',
  'MAFIA_X1',
  'BLAZE_KP',
  'SPECTRE_7',
  'ROGUE_NK',
  'VORTEX_55',
  'RONIN_GG',
  'DAGGER_IN',
  'SNIPER_AJ',
  'PANTHER_Z',
  'SPARTA_FF',
  'WOLF_101',
  'ARES_XPRO',
  'HAVOC_OP',
  'KOBRA_99',
  'YODHA_IND',
  'BADSHAH_FF',
  'GARUDA_GG',
  'LEGEND_01',
  'WARLORD_X',
];

const TEAMMATE_POOL = [
  'ACE_CREXX',
  'BV_SAHIL',
  'ZEX_AMAN',
  'FF_ROHIT',
  'KIRA_SHIVA',
  'NX_PRATIK',
  'OP_HARSH',
  'GG_VISHAL',
  'X_KARAN',
  'PRO_MAYANK',
  'TG_YASH',
  'RV_DEEPAK',
  'FF_SUMIT',
  'AK_GAURAV',
  'SK_ANKIT',
  'BM_SURAJ',
  'IN_MANISH',
  'VIP_TUSHAR',
  'KR_NITIN',
  'AR_LOKESH',
  'GT_PIYUSH',
  'VD_RISHABH',
  'NK_ABHAY',
  'DK_CHIRAG',
  'PM_SHUBHAM',
  'SR_TARUN',
  'AS_RAVI',
  'HK_PREM',
  'VR_SAGAR',
  'NP_HIMANSHU',
  'KS_KUNAL',
  'AJ_MONU',
  'RJ_GOLU',
  'VK_ASHISH',
  'MN_PANKAJ',
  'BK_VIVEK',
  'DS_MOHIT',
  'PK_SONU',
  'RK_NEERAJ',
  'MK_SANDEEP',
  'LN_DINESH',
  'SN_VARUN',
  'YK_PARTH',
  'RN_KARTIK',
  'TN_ARNAV',
  'GN_DHRUV',
  'HN_AYUSH',
  'JN_DEV',
  'CN_RAHUL',
  'PN_KAPIL',
  'QN_OM',
  'WN_RAM',
  'EN_SHIVAM',
  'ZN_KESHAV',
  'BN_LUCKY',
  'FN_AMAN',
];

export const DEMO_AUTH_USER = {
  uid: DEMO_UID,
  email: 'demo@pheonixesports.gg',
  displayName: 'ACE|ADARSH',
  emailVerified: true,
  photoURL: REAL_AVATARS[0],
  providerData: [{ providerId: 'google.com' }],
};

export function createDemoSeedData() {
  const now = Date.now();
  const periodKey = getSpinResetPeriodKey('00:00', now);

  // Build 56 active players + 6 banned players
  const users: Record<string, any> = {};
  const playerProfiles: any[] = [];

  for (let i = 0; i < ROSTER_NAMES.length; i++) {
    const isDemoUser = i === 0;
    const uid = isDemoUser ? DEMO_UID : `demo-p${String(i + 1).padStart(2, '0')}`;
    const name = ROSTER_NAMES[i];
    const avatar = REAL_AVATARS[i % REAL_AVATARS.length];
    const banner = PROFILE_BANNER_URLS[i % PROFILE_BANNER_URLS.length];
    const badge = BADGE_LIST[i % BADGE_LIST.length];
    const earnings = isDemoUser ? 94850 : Math.max(2400, 92000 - i * 1550);
    const totalMatches = isDemoUser ? 164 : Math.max(12, 158 - i * 2);
    const wonMatches = isDemoUser ? 48 : Math.max(2, Math.round(totalMatches * 0.28));

    const profileObj: any = {
      uid,
      displayName: name,
      inGameUsername: name,
      email: isDemoUser ? 'demo@pheonixesports.gg' : `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}@pheonixesports.demo`,
      gameUid: String(248910000 + i * 1379),
      balance: isDemoUser ? 143380 : Math.max(350, 12500 - i * 190),
      winningCash: isDemoUser ? 68380 : Math.max(150, 6800 - i * 100),
      bonusCash: isDemoUser ? 25000 : 250,
      totalEarnings: earnings,
      referralEarnings: isDemoUser ? 4200 : Math.max(0, 1500 - i * 25),
      referralCode: isDemoUser ? 'BVESPDEMO' : `BV${100 + i}`,
      totalMatches,
      wonMatches,
      leaderboardRank: i + 1,
      leaderboardDisplayEarnings: earnings,
      tierLevel: i < 5 ? 1 : i < 15 ? 2 : 3,
      status: 'active',
      isAdmin: false,
      notificationsEnabled: true,
      lastCheckedNotifications: now - 30 * 60 * 1000,
      photoURL: avatar,
      bannerURL: banner,
      appliedBadgeUrl: i < 20 ? badge.imageUrl : '',
      appliedBadgeEffect: i < 20 ? badge.effect : 'none',
      appliedBadgeColor: i < 20 ? badge.effectColor : '#FFFFFF',
      createdAt: now - (30 - (i % 25)) * 86400000,
      lastLogin: now - i * 600000,
    };

    users[uid] = profileObj;
    playerProfiles.push(profileObj);
  }

  // Add 6 Banned Players (mirroring /default banned player style)
  const bannedSpecs = [
    {
      uid: 'demo-banned-01',
      displayName: 'Raj',
      gameUid: '9389102931',
      reason: 'Using Cheats and Panels',
      banType: 'permanent',
      daysAgo: 2,
    },
    {
      uid: 'demo-banned-02',
      displayName: 'HACKER_ZEX',
      gameUid: '991188220',
      reason: 'Aimbot & Wallhack Auto-Headshot Panel Detected',
      banType: 'permanent',
      daysAgo: 3,
    },
    {
      uid: 'demo-banned-03',
      displayName: 'VECTOR_KING',
      gameUid: '774411220',
      reason: 'Use of Restricted Items : Double Vector in Clash Squad',
      banType: 'permanent',
      daysAgo: 4,
    },
    {
      uid: 'demo-banned-04',
      displayName: 'MACRO_BOT99',
      gameUid: '882277331',
      reason: 'Emulator Bypass & Config File Manipulation',
      banType: 'permanent',
      daysAgo: 6,
    },
    {
      uid: 'demo-banned-05',
      displayName: 'TEAMER_AKASH',
      gameUid: '663355441',
      reason: 'Cross-Team Collaboration in Bermuda Solo Lobby #14',
      banType: 'temporary',
      daysAgo: 1,
    },
    {
      uid: 'demo-banned-06',
      displayName: 'GHOST_SPOOF',
      gameUid: '551199332',
      reason: 'Stream Sniping & Fake Screenshot Submission',
      banType: 'permanent',
      daysAgo: 8,
    },
  ];

  bannedSpecs.forEach((b, idx) => {
    users[b.uid] = {
      uid: b.uid,
      displayName: b.displayName,
      email: `${b.displayName.toLowerCase()}@banned.demo`,
      gameUid: b.gameUid,
      balance: 10,
      winningCash: 0,
      bonusCash: 10,
      totalEarnings: 0,
      totalMatches: 4 + idx,
      wonMatches: 0,
      status: 'blocked',
      banType: b.banType,
      blockUntil: b.banType === 'temporary' ? now + 5 * 86400000 : null,
      blockReason: b.reason,
      blockedAt: now - b.daysAgo * 86400000,
      photoURL: REAL_AVATARS[(idx + 12) % REAL_AVATARS.length],
      bannerURL: PROFILE_BANNER_URLS[(idx + 5) % PROFILE_BANNER_URLS.length],
      appliedBadgeUrl: REAL_BADGES['-OWyRuLi4ou3Wr7D0bc7'].imageUrl,
      appliedBadgeEffect: 'light-sweep',
      appliedBadgeColor: '#fe1616',
      createdAt: now - 25 * 86400000,
      lastLogin: now - b.daysAgo * 86400000,
    };
  });

  // Helper: Generate FULL registeredPlayers for Solo / Duo / Squad
  const buildRegisteredPlayers = (
    mode: 'Solo' | 'Duo' | 'Squad',
    count: number,
    entryFee: number,
    includeDemoUser: boolean
  ) => {
    const regs: Record<string, any> = {};
    const selected: any[] = [];

    if (includeDemoUser) {
      selected.push(playerProfiles[0]);
    }
    let idx = includeDemoUser ? 1 : 0;
    while (selected.length < count) {
      const p = playerProfiles[idx % playerProfiles.length];
      if (!selected.some((s) => s.uid === p.uid)) {
        selected.push(p);
      } else {
        // Fallback synthetic UID if count > pool
        const extraIdx = selected.length + 100;
        selected.push({
          uid: `demo-fill-${extraIdx}`,
          displayName: `PLAYER_${extraIdx}`,
          inGameUsername: `PLAYER_${extraIdx}`,
          gameUid: String(310000000 + extraIdx),
          photoURL: REAL_AVATARS[extraIdx % REAL_AVATARS.length],
        });
      }
      idx++;
    }

    selected.forEach((p, slotIdx) => {
      const base: any = {
        amountPaid: entryFee,
        gameUid: p.gameUid,
        joinedAt: now - (count - slotIdx) * 60000,
        username: p.displayName,
      };
      if (mode === 'Duo') {
        base.teammateUsername = TEAMMATE_POOL[(slotIdx * 2) % TEAMMATE_POOL.length];
        base.teammateGameUid = String(420000000 + slotIdx * 17);
      } else if (mode === 'Squad') {
        base.teammateUsername = TEAMMATE_POOL[(slotIdx * 3) % TEAMMATE_POOL.length];
        base.teammateGameUid = String(430000000 + slotIdx * 17);
        base.teammate2Username = TEAMMATE_POOL[(slotIdx * 3 + 1) % TEAMMATE_POOL.length];
        base.teammate2GameUid = String(440000000 + slotIdx * 19);
        base.teammate3Username = TEAMMATE_POOL[(slotIdx * 3 + 2) % TEAMMATE_POOL.length];
        base.teammate3GameUid = String(450000000 + slotIdx * 23);
      }
      regs[p.uid] = base;
    });

    return { regs, selected };
  };

  // Helper: Generate FULL fullResults matching /default schema for Solo, Duo & Squad
  const buildFullResults = (
    mode: 'Solo' | 'Duo' | 'Squad',
    participants: any[],
    regs: Record<string, any>,
    perKillPrize: number,
    prizeDistribution: (number | null)[]
  ) => {
    // Sort so DEMO_UID appears near top (#1, #2 or #3)
    const ordered = [...participants];
    return ordered.map((p, idx) => {
      const rank = idx + 1;
      const posPrize = prizeDistribution[rank] || 0;
      const reg = regs[p.uid] || {};

      if (mode === 'Solo') {
        const kills = rank === 1 ? 12 : rank === 2 ? 9 : rank === 3 ? 7 : Math.max(0, 6 - (rank % 6));
        return {
          uid: p.uid,
          displayName: p.displayName,
          inGameUsername: reg.username || p.displayName,
          photoURL: p.photoURL || REAL_AVATARS[idx % REAL_AVATARS.length],
          appliedBadgeUrl: p.appliedBadgeUrl || '',
          appliedBadgeEffect: p.appliedBadgeEffect || 'none',
          appliedBadgeColor: p.appliedBadgeColor || '#FFFFFF',
          rank,
          kills,
          extraAmount: posPrize,
          winnings: posPrize + kills * perKillPrize,
        };
      }

      if (mode === 'Duo') {
        const leaderKills = rank === 1 ? 8 : rank === 2 ? 6 : Math.max(0, 4 - (rank % 4));
        const tm1Kills = rank === 1 ? 7 : rank === 2 ? 5 : Math.max(0, 3 - (rank % 3));
        const totalKills = leaderKills + tm1Kills;
        return {
          uid: p.uid,
          displayName: p.displayName,
          inGameUsername: reg.username || p.displayName,
          photoURL: p.photoURL || REAL_AVATARS[idx % REAL_AVATARS.length],
          appliedBadgeUrl: p.appliedBadgeUrl || '',
          appliedBadgeEffect: p.appliedBadgeEffect || 'none',
          appliedBadgeColor: p.appliedBadgeColor || '#FFFFFF',
          rank,
          leaderKills,
          teammateKills: tm1Kills,
          kills: totalKills,
          teammates: [
            {
              username: reg.teammateUsername || TEAMMATE_POOL[idx % TEAMMATE_POOL.length],
              gameUid: reg.teammateGameUid || String(420000000 + idx),
              kills: tm1Kills,
            },
          ],
          extraAmount: posPrize,
          winnings: posPrize + totalKills * perKillPrize,
        };
      }

      // Squad mode
      const leaderKills = rank === 1 ? 9 : rank === 2 ? 7 : Math.max(0, 5 - (rank % 4));
      const t1Kills = rank === 1 ? 6 : Math.max(0, 4 - (rank % 3));
      const t2Kills = rank === 1 ? 5 : Math.max(0, 3 - (rank % 3));
      const t3Kills = rank === 1 ? 4 : Math.max(0, 2 - (rank % 2));
      const totalKills = leaderKills + t1Kills + t2Kills + t3Kills;
      return {
        uid: p.uid,
        displayName: p.displayName,
        inGameUsername: reg.username || p.displayName,
        photoURL: p.photoURL || REAL_AVATARS[idx % REAL_AVATARS.length],
        appliedBadgeUrl: p.appliedBadgeUrl || '',
        appliedBadgeEffect: p.appliedBadgeEffect || 'none',
        appliedBadgeColor: p.appliedBadgeColor || '#FFFFFF',
        rank,
        leaderKills,
        teammateKills: t1Kills,
        teammate2Kills: t2Kills,
        teammate3Kills: t3Kills,
        kills: totalKills,
        teammates: [
          {
            username: reg.teammateUsername || TEAMMATE_POOL[(idx * 3) % TEAMMATE_POOL.length],
            gameUid: reg.teammateGameUid || String(430000000 + idx),
            kills: t1Kills,
          },
          {
            username: reg.teammate2Username || TEAMMATE_POOL[(idx * 3 + 1) % TEAMMATE_POOL.length],
            gameUid: reg.teammate2GameUid || String(440000000 + idx),
            kills: t2Kills,
          },
          {
            username: reg.teammate3Username || TEAMMATE_POOL[(idx * 3 + 2) % TEAMMATE_POOL.length],
            gameUid: reg.teammate3GameUid || String(450000000 + idx),
            kills: t3Kills,
          },
        ],
        extraAmount: posPrize,
        winnings: posPrize + totalKills * perKillPrize,
      };
    });
  };

  // Exact /default games (Esport Arenas)
  const games = {
    '-OWlF-qyri6yhiNegGo9': {
      createdAt: 1754246680316,
      imageUrl: 'https://i.ibb.co/nsCLfYpZ/IMG-20250804-131051.jpg',
      name: 'FF | KILL TO WIN',
      order: 0,
    },
    '-OWlGBIzsmDwEePZmgjb': {
      createdAt: 1754246989492,
      imageUrl: 'https://i.ibb.co/dJLwCsTR/Booyah-war-nav.jpg',
      name: 'FF | BOOYAH WAR',
      order: 1,
    },
    '-OXOibgJcFqvxwzRg4fb': {
      createdAt: 1754925792384,
      imageUrl: 'https://i.ibb.co/XxDp7kGV/IMG-20250811-205303.jpg',
      name: 'FF | TOP 10 RANK',
      order: 2,
    },
    '-OWnyv37bEE98HE6FEZs': {
      createdAt: 1754292531934,
      imageUrl: 'https://i.ibb.co/nNBcMBzh/bgmi-kill-to-win-nav.jpg',
      name: 'BGMI | KILL TO WIN',
      order: 3,
    },
    '-OWnyzvjyxPSEg8zMYXu': {
      createdAt: 1754292551799,
      imageUrl: 'https://i.ibb.co/Qvz4RCCG/bgmi-booyah-war-nav.jpg',
      name: 'BGMI | WINNER WAR',
      order: 4,
    },
    '-P8640XUhz_Hm64Zb1kk': {
      createdAt: 1796488829487,
      imageUrl: 'https://i.ibb.co/spGS8cMh/Gemini-Generated-Image-qw473fqw473fqw47-1.webp',
      name: 'FF | LONE WOLF',
      order: 5,
    },
    '-P867nhZL3KRPOqUPyQU': {
      createdAt: 1796489821411,
      imageUrl: 'https://i.ibb.co/67mmnmdn/Gemini-Generated-Image-ff02fff02fff02ff-1.webp',
      name: 'FF | CLASH SQUAD',
      order: 6,
    },
  };

  // Build rich tournaments across ALL 7 games & ALL modes (Solo, Duo, Squad) with FULL rosters!
  interface TourneySpec {
    id: string;
    gameId: string;
    name: string;
    mode: 'Solo' | 'Duo' | 'Squad';
    map: string;
    status: 'upcoming' | 'ongoing' | 'result';
    entryFee: number;
    prizePool: number;
    perKillPrize: number;
    maxPlayers: number;
    filledCount: number;
    includeDemo: boolean;
    bannerIdx: number;
    offsetMs: number;
    roomId?: string;
    roomPass?: string;
    tags: string[];
    prizeDistribution: (number | null)[];
  }

  const specs: TourneySpec[] = [
    // 1. FF | KILL TO WIN (-OWlF-qyri6yhiNegGo9)
    // Top upcoming match: Squad, full 12/12 squads (48 players), ACE|ADARSH already joined + room chat active
    {
      id: 'tourney-ff-ktw-top-squad-joined',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Bermuda Squad Kill To Win #101',
      mode: 'Squad',
      map: 'Bermuda',
      status: 'upcoming',
      entryFee: 80,
      prizePool: 2400,
      perKillPrize: 25,
      maxPlayers: 12,
      filledCount: 12,
      includeDemo: true,
      bannerIdx: 0,
      offsetMs: 12 * 60000,
      roomId: '88492014',
      roomPass: 'PHX26',
      tags: ['Squad', 'Full Lobby', 'Joined'],
      prizeDistribution: [null, 1000, 600, 350],
    },
    // Ongoing Solo inside FF | KILL TO WIN
    {
      id: 'tourney-ff-ktw-ongoing-solo',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Bermuda Kill To Win LIVE #100',
      mode: 'Solo',
      map: 'Bermuda',
      status: 'ongoing',
      entryFee: 20,
      prizePool: 800,
      perKillPrize: 15,
      maxPlayers: 48,
      filledCount: 48,
      includeDemo: true,
      bannerIdx: 4,
      offsetMs: -10 * 60000,
      roomId: '55192831',
      roomPass: 'LIVE99',
      tags: ['Solo', 'Ongoing'],
      prizeDistribution: [null, 250, 150, 100],
    },
    {
      id: 'tourney-ff-ktw-up-solo-full',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Purgatory Rush Solo #102',
      mode: 'Solo',
      map: 'Purgatory',
      status: 'upcoming',
      entryFee: 25,
      prizePool: 1000,
      perKillPrize: 18,
      maxPlayers: 48,
      filledCount: 48,
      includeDemo: false,
      bannerIdx: 1,
      offsetMs: 45 * 60000,
      tags: ['Mobile', 'Full Lobby'],
      prizeDistribution: [null, 350, 200, 120],
    },
    {
      id: 'tourney-ff-ktw-up-duo',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Nexterra Duo Hunters #44',
      mode: 'Duo',
      map: 'Nexterra',
      status: 'upcoming',
      entryFee: 40,
      prizePool: 1200,
      perKillPrize: 20,
      maxPlayers: 24,
      filledCount: 24,
      includeDemo: true,
      bannerIdx: 2,
      offsetMs: 90 * 60000,
      roomId: '99124805',
      roomPass: 'DUO88',
      tags: ['Duo', 'Classic'],
      prizeDistribution: [null, 450, 250, 150],
    },
    {
      id: 'tourney-ff-ktw-up-squad-open',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Kalahari Squad Slaughter #72',
      mode: 'Squad',
      map: 'Kalahari',
      status: 'upcoming',
      entryFee: 80,
      prizePool: 1800,
      perKillPrize: 20,
      maxPlayers: 12,
      filledCount: 11,
      includeDemo: false,
      bannerIdx: 3,
      offsetMs: 140 * 60000,
      tags: ['Squad', 'Esports'],
      prizeDistribution: [null, 700, 400, 200],
    },
    {
      id: 'tourney-ff-ktw-res-solo',
      gameId: '-OWlF-qyri6yhiNegGo9',
      name: 'Bermuda Pro Scrims Solo #98',
      mode: 'Solo',
      map: 'Bermuda',
      status: 'result',
      entryFee: 20,
      prizePool: 900,
      perKillPrize: 15,
      maxPlayers: 48,
      filledCount: 48,
      includeDemo: true,
      bannerIdx: 5,
      offsetMs: -1 * 86400000,
      tags: ['Mobile', 'Solo'],
      prizeDistribution: [null, 300, 180, 100],
    },

    // 2. FF | BOOYAH WAR (-OWlGBIzsmDwEePZmgjb)
    {
      id: 'tourney-ff-bw-live-squad',
      gameId: '-OWlGBIzsmDwEePZmgjb',
      name: 'Booyah War Squad Finale #31',
      mode: 'Squad',
      map: 'Bermuda',
      status: 'ongoing',
      entryFee: 100,
      prizePool: 2500,
      perKillPrize: 25,
      maxPlayers: 12,
      filledCount: 12,
      includeDemo: true,
      bannerIdx: 4,
      offsetMs: -15 * 60000,
      roomId: '77410293',
      roomPass: 'BW999',
      tags: ['Squad', 'Ongoing'],
      prizeDistribution: [null, 1000, 600, 350],
    },
    {
      id: 'tourney-ff-bw-up-solo-open',
      gameId: '-OWlGBIzsmDwEePZmgjb',
      name: 'Solara Booyah Challenge #32',
      mode: 'Solo',
      map: 'Solara',
      status: 'upcoming',
      entryFee: 30,
      prizePool: 1100,
      perKillPrize: 10,
      maxPlayers: 48,
      filledCount: 46,
      includeDemo: false,
      bannerIdx: 6,
      offsetMs: 65 * 60000,
      tags: ['Mobile', 'Booyah'],
      prizeDistribution: [null, 500, 300, 150],
    },
    // Most recent completed match (-2h) -> Squad shows FIRST in Match History with full 12 squads (48 players)
    {
      id: 'tourney-ff-bw-res-squad',
      gameId: '-OWlGBIzsmDwEePZmgjb',
      name: 'Booyah War Championship Squad #29',
      mode: 'Squad',
      map: 'Purgatory',
      status: 'result',
      entryFee: 80,
      prizePool: 2200,
      perKillPrize: 20,
      maxPlayers: 12,
      filledCount: 12,
      includeDemo: true,
      bannerIdx: 7,
      offsetMs: -2 * 3600000,
      tags: ['Squad', 'Championship'],
      prizeDistribution: [null, 900, 500, 250],
    },

    // 3. FF | TOP 10 RANK (-OXOibgJcFqvxwzRg4fb)
    {
      id: 'tourney-ff-top10-ongoing-duo',
      gameId: '-OXOibgJcFqvxwzRg4fb',
      name: 'Bermuda Top 10 Duo LIVE #18',
      mode: 'Duo',
      map: 'Bermuda',
      status: 'ongoing',
      entryFee: 50,
      prizePool: 1500,
      perKillPrize: 10,
      maxPlayers: 24,
      filledCount: 24,
      includeDemo: true,
      bannerIdx: 8,
      offsetMs: -8 * 60000,
      roomId: '66418201',
      roomPass: 'TOP10',
      tags: ['Duo', 'Ongoing'],
      prizeDistribution: [null, 400, 250, 180, 120, 90],
    },
    {
      id: 'tourney-ff-top10-up-solo',
      gameId: '-OXOibgJcFqvxwzRg4fb',
      name: 'Bermuda Top 10 Survival #19',
      mode: 'Solo',
      map: 'Bermuda',
      status: 'upcoming',
      entryFee: 25,
      prizePool: 1250,
      perKillPrize: 5,
      maxPlayers: 48,
      filledCount: 48,
      includeDemo: false,
      bannerIdx: 8,
      offsetMs: 80 * 60000,
      tags: ['Top 10 Payout', 'Mobile'],
      prizeDistribution: [null, 250, 180, 140, 100, 90, 80, 70, 60, 50, 40],
    },
    {
      id: 'tourney-ff-top10-up-duo-open',
      gameId: '-OXOibgJcFqvxwzRg4fb',
      name: 'Kalahari Top 10 Duo #20',
      mode: 'Duo',
      map: 'Kalahari',
      status: 'upcoming',
      entryFee: 50,
      prizePool: 1400,
      perKillPrize: 10,
      maxPlayers: 24,
      filledCount: 22,
      includeDemo: false,
      bannerIdx: 9,
      offsetMs: 125 * 60000,
      tags: ['Duo', 'Survival'],
      prizeDistribution: [null, 400, 250, 180, 120, 90],
    },
    {
      id: 'tourney-ff-top10-res-duo',
      gameId: '-OXOibgJcFqvxwzRg4fb',
      name: 'Bermuda Duo Survival League #15',
      mode: 'Duo',
      map: 'Bermuda',
      status: 'result',
      entryFee: 50,
      prizePool: 1500,
      perKillPrize: 15,
      maxPlayers: 24,
      filledCount: 24,
      includeDemo: true,
      bannerIdx: 0,
      offsetMs: -3 * 86400000,
      tags: ['Duo', 'Rank'],
      prizeDistribution: [null, 500, 300, 200, 100, 80],
    },

    // 4. BGMI | KILL TO WIN (-OWnyv37bEE98HE6FEZs)
    {
      id: 'tourney-bgmi-ktw-ongoing-squad',
      gameId: '-OWnyv37bEE98HE6FEZs',
      name: 'Erangel Kill To Win LIVE #50',
      mode: 'Squad',
      map: 'Erangel',
      status: 'ongoing',
      entryFee: 100,
      prizePool: 3200,
      perKillPrize: 30,
      maxPlayers: 16,
      filledCount: 16,
      includeDemo: true,
      bannerIdx: 1,
      offsetMs: -14 * 60000,
      roomId: '33910421',
      roomPass: 'BGMI16',
      tags: ['BGMI', 'Squad', 'Ongoing'],
      prizeDistribution: [null, 1200, 700, 400],
    },
    {
      id: 'tourney-bgmi-ktw-up-squad',
      gameId: '-OWnyv37bEE98HE6FEZs',
      name: 'Erangel Kill To Win Squad #51',
      mode: 'Squad',
      map: 'Erangel',
      status: 'upcoming',
      entryFee: 100,
      prizePool: 3200,
      perKillPrize: 30,
      maxPlayers: 16,
      filledCount: 16,
      includeDemo: false,
      bannerIdx: 1,
      offsetMs: 105 * 60000,
      tags: ['BGMI', 'Squad'],
      prizeDistribution: [null, 1200, 700, 400],
    },
    {
      id: 'tourney-bgmi-ktw-up-solo-open',
      gameId: '-OWnyv37bEE98HE6FEZs',
      name: 'Livik Solo Hotdrop #52',
      mode: 'Solo',
      map: 'Livik',
      status: 'upcoming',
      entryFee: 30,
      prizePool: 1400,
      perKillPrize: 20,
      maxPlayers: 48,
      filledCount: 45,
      includeDemo: false,
      bannerIdx: 2,
      offsetMs: 160 * 60000,
      tags: ['BGMI', 'Solo'],
      prizeDistribution: [null, 400, 250, 150],
    },
    {
      id: 'tourney-bgmi-ktw-res-squad',
      gameId: '-OWnyv37bEE98HE6FEZs',
      name: 'Sanhok BGMI Bootcamp Squad #48',
      mode: 'Squad',
      map: 'Sanhok',
      status: 'result',
      entryFee: 100,
      prizePool: 3000,
      perKillPrize: 25,
      maxPlayers: 16,
      filledCount: 16,
      includeDemo: true,
      bannerIdx: 3,
      offsetMs: -4 * 86400000,
      tags: ['BGMI', 'Squad'],
      prizeDistribution: [null, 1100, 650, 350],
    },

    // 5. BGMI | WINNER WAR (-OWnyzvjyxPSEg8zMYXu)
    {
      id: 'tourney-bgmi-ww-up-duo',
      gameId: '-OWnyzvjyxPSEg8zMYXu',
      name: 'Miramar Chicken Dinner Duo #24',
      mode: 'Duo',
      map: 'Miramar',
      status: 'upcoming',
      entryFee: 60,
      prizePool: 1800,
      perKillPrize: 20,
      maxPlayers: 24,
      filledCount: 24,
      includeDemo: false,
      bannerIdx: 4,
      offsetMs: 190 * 60000,
      tags: ['BGMI', 'Duo'],
      prizeDistribution: [null, 750, 450, 250],
    },
    {
      id: 'tourney-bgmi-ww-up-squad-open',
      gameId: '-OWnyzvjyxPSEg8zMYXu',
      name: 'Erangel Winner War Squad #25',
      mode: 'Squad',
      map: 'Erangel',
      status: 'upcoming',
      entryFee: 120,
      prizePool: 4000,
      perKillPrize: 25,
      maxPlayers: 16,
      filledCount: 14,
      includeDemo: false,
      bannerIdx: 5,
      offsetMs: 220 * 60000,
      tags: ['BGMI', 'Chicken Dinner'],
      prizeDistribution: [null, 1800, 900, 500],
    },
    {
      id: 'tourney-bgmi-ww-res-solo',
      gameId: '-OWnyzvjyxPSEg8zMYXu',
      name: 'Vikendi Winner War Solo #21',
      mode: 'Solo',
      map: 'Vikendi',
      status: 'result',
      entryFee: 40,
      prizePool: 1600,
      perKillPrize: 15,
      maxPlayers: 48,
      filledCount: 48,
      includeDemo: true,
      bannerIdx: 6,
      offsetMs: -5 * 86400000,
      tags: ['BGMI', 'Solo'],
      prizeDistribution: [null, 650, 350, 200],
    },

    // 6. FF | LONE WOLF (-P8640XUhz_Hm64Zb1kk)
    {
      id: 'tourney-ff-lw-up-solo-full',
      gameId: '-P8640XUhz_Hm64Zb1kk',
      name: 'Iron Cage 1v1 Headshot #61',
      mode: 'Solo',
      map: 'Iron Cage',
      status: 'upcoming',
      entryFee: 50,
      prizePool: 90,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 2,
      includeDemo: false,
      bannerIdx: 7,
      offsetMs: 35 * 60000,
      tags: ['1v1', 'Desert Eagle'],
      prizeDistribution: [null, 90],
    },
    {
      id: 'tourney-ff-lw-up-duo-open',
      gameId: '-P8640XUhz_Hm64Zb1kk',
      name: 'Lone Wolf 2v2 Showdown #62',
      mode: 'Duo',
      map: 'Iron Cage',
      status: 'upcoming',
      entryFee: 100,
      prizePool: 180,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 1,
      includeDemo: false,
      bannerIdx: 8,
      offsetMs: 75 * 60000,
      tags: ['2v2', 'No Grenade'],
      prizeDistribution: [null, 180],
    },
    {
      id: 'tourney-ff-lw-res-solo',
      gameId: '-P8640XUhz_Hm64Zb1kk',
      name: 'Lone Wolf Pro 1v1 #58',
      mode: 'Solo',
      map: 'Iron Cage',
      status: 'result',
      entryFee: 50,
      prizePool: 90,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 2,
      includeDemo: true,
      bannerIdx: 9,
      offsetMs: -2 * 86400000,
      tags: ['1v1', 'Completed'],
      prizeDistribution: [null, 90],
    },

    // 7. FF | CLASH SQUAD (-P867nhZL3KRPOqUPyQU)
    {
      id: 'tourney-ff-cs-up-squad-full',
      gameId: '-P867nhZL3KRPOqUPyQU',
      name: 'Clash Squad 4v4 Unlimited Ammo #81',
      mode: 'Squad',
      map: 'Bermuda CS',
      status: 'upcoming',
      entryFee: 200,
      prizePool: 360,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 2,
      includeDemo: false,
      bannerIdx: 0,
      offsetMs: 50 * 60000,
      tags: ['4v4', 'Unlimited Gloo'],
      prizeDistribution: [null, 360],
    },
    {
      id: 'tourney-ff-cs-up-squad-open',
      gameId: '-P867nhZL3KRPOqUPyQU',
      name: 'Clash Squad 4v4 Limited Room #82',
      mode: 'Squad',
      map: 'Clock Tower CS',
      status: 'upcoming',
      entryFee: 160,
      prizePool: 290,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 1,
      includeDemo: false,
      bannerIdx: 1,
      offsetMs: 110 * 60000,
      tags: ['4v4', 'No Gun Property'],
      prizeDistribution: [null, 290],
    },
    {
      id: 'tourney-ff-cs-res-squad',
      gameId: '-P867nhZL3KRPOqUPyQU',
      name: 'Clash Squad Titans 4v4 #77',
      mode: 'Squad',
      map: 'Factory CS',
      status: 'result',
      entryFee: 200,
      prizePool: 360,
      perKillPrize: 0,
      maxPlayers: 2,
      filledCount: 2,
      includeDemo: true,
      bannerIdx: 2,
      offsetMs: -1 * 86400000,
      tags: ['4v4', 'Completed'],
      prizeDistribution: [null, 360],
    },
  ];

  const tournaments: Record<string, any> = {};
  const joinedTournaments: Record<string, boolean> = {};
  const matchHistory: Record<string, any> = {};

  specs.forEach((s) => {
    const { regs, selected } = buildRegisteredPlayers(
      s.mode,
      s.filledCount,
      s.entryFee,
      s.includeDemo
    );

    if (s.includeDemo) {
      joinedTournaments[s.id] = true;
    }

    const tObj: any = {
      name: s.name,
      gameId: s.gameId,
      mode: s.mode,
      map: s.map,
      bannerUrl: MASTER_MATCH_BANNERS[s.bannerIdx % MASTER_MATCH_BANNERS.length],
      entryFee: s.entryFee,
      prizePool: s.prizePool,
      perKillPrize: s.perKillPrize,
      prizeDistribution: s.prizeDistribution,
      maxPlayers: s.maxPlayers,
      status: s.status,
      startTime: now + s.offsetMs,
      createdAt: now - 5 * 86400000,
      description:
        '1. Hacker/Cheaters are permanently banned.\n2. Teaming or emulator bypass leads to disqualification.\n3. Take screenshot of your match result.\n4. Join room 10 mins before start time.',
      tags: s.tags,
      bannedItems: DEFAULT_BANNED_ITEMS,
      showIdPass: Boolean(s.roomId),
      registeredPlayers: regs,
    };

    if (s.roomId) {
      tObj.roomId = s.roomId;
      tObj.roomPass = s.roomPass || '';
    }

    if (s.status === 'result') {
      const results = buildFullResults(s.mode, selected, regs, s.perKillPrize, s.prizeDistribution);
      tObj.fullResults = results;
      tObj.completedAt = now + s.offsetMs + 40 * 60000;

      const demoRes = results.find((r) => r.uid === DEMO_UID);
      if (demoRes) {
        matchHistory[s.id] = {
          tournamentId: s.id,
          tournamentName: `${s.name} (${s.mode})`,
          rank: demoRes.rank,
          kills: demoRes.kills,
          earnings: demoRes.winnings,
          date: now + s.offsetMs,
        };
      }
    }

    tournaments[s.id] = tObj;
  });

  // Assign joinedTournaments + Solo/Duo/Squad matchHistory + Earning Zone tracking to DEMO_UID
  users[DEMO_UID].joinedTournaments = joinedTournaments;
  users[DEMO_UID].matchHistory = matchHistory;
  users[DEMO_UID].earningZoneTracking = {
    [periodKey]: { adsCount: 0, spinsCount: 0 },
  };
  users[DEMO_UID].totalSpinsCounter = 2;
  users[DEMO_UID].claimedMilestones = {
    withdraw_200: true,
    deposit_500: true,
    matches_10: true,
    wins_5: true,
  };
  users[DEMO_UID].claimedMissions = {};

  const orgData = {
    settings: {
      appName: 'PHEONIX ESPORTS',
      supportContact: '9876543210',
      minWithdraw: 50,
      signupBonus: 10,
      referralBonus: 5,
      currencySymbol: 'rupee',
      upiDetails: '8383090874@fa',
      qrCodeUrl: DEFAULT_QR_URL,
      logoUrl: DEFAULT_ORG_LOGO,
      announcementText: 'Welcome to PHEONIX ESPORTS',
      headline: {
        isActive: true,
        speed: 10,
        content: {
          '-OXXejOIHkUk1krj7Vyo': 'PHEONIX ESPORTS · LIVE DEMO SANDBOX · BALANCE ₹1,43,380',
          '-OXXfNaTFI8i7spxLrO-':
            'ALL MODES ACTIVE: SOLO · DUO · SQUAD · CLASH SQUAD · LONE WOLF · SPIN & WIN',
        },
      },
      registrationMode: 'manual',
      maintenanceMode: false,
      maintenance: {
        isActive: false,
        template: 'maintenance',
        title: 'Scheduled Maintenance',
        description:
          '<p>We are performing <b>scheduled system maintenance</b> to improve performance and stability.</p><p>Thank you for your patience — we will be back shortly.</p>',
        showTimer: true,
        endTime: now + 60 * 60 * 1000,
        updatedAt: now,
      },
      policyPrivacy:
        'At BUDH VIHAR ESPORTS, we are committed to protecting your privacy. We collect only the necessary information such as your name, contact details, and game-related data to ensure smooth registration, tournament participation, and communication.',
      policyTerms:
        'By registering or participating in any tournament through BUDH VIHAR ESPORTS, you agree to comply with fair gameplay rules, anti-cheat guidelines, and match entry terms.',
      policyRefund:
        'If a tournament is cancelled by the organizers due to technical issues or low participation, a full refund of the entry fee will be issued automatically to your wallet.',
      policyFairPlay:
        'Zero tolerance for hacks, scripts, teaming, or ghosting. All players must play on official mobile clients.',
      theme: {
        ...defaultTheme,
        footerStyle: 'solid',
        headerStyle: 'glass',
      },
      updateConfig: {
        forceUpdate: false,
        appVersion: '2.4.0',
        appLink: 'https://google.com',
        lastHardRefresh: 0,
      },
    },

    adminConfig: {
      adminUid: 'demo-admin-001',
      adminEmail: 'admin@budhviharesports.demo',
    },

    users,
    games,
    tournaments,

    // Exact /default promotions + Master promo banner
    promotions: {
      '-OWtZbXh0OewJ0BdzZTn': {
        createdAt: 1754386299481,
        imageUrl: 'https://i.ibb.co/bgpdpW2j/IMG-20250805-073608.jpg',
        title: 'Budh Vihar Esports Main Arena',
        actionType: 'none',
      },
      '-OXRKkwoAMqNhabePLo4': {
        createdAt: 1754969608316,
        imageUrl: 'https://i.ibb.co/9mW1wjgw/IMG-20250812-090251.jpg',
        title: 'Daily Tournaments & Spin Rewards',
        actionType: 'none',
      },
      '-O_NG67BCPMZb_RMGWYd': {
        createdAt: 1758122505095,
        imageUrl: 'https://i.ibb.co/B9gJpxy/IMG-20250917-205024.jpg',
        title: 'BGMI & Free Fire Pro Series',
        actionType: 'none',
      },
    },

    uploads: {
      profileBanners: MASTER_PROFILE_BANNERS,
      banners: MASTER_PROFILE_BANNERS,
      avatars: Object.fromEntries(REAL_AVATARS.map((url, idx) => [`avatar-${idx + 1}`, url])),
      badges: REAL_BADGES,
    },

    // Wallet transactions & history
    transactions: {
      [DEMO_UID]: {
        'tx-1': {
          type: 'deposit',
          amount: 50000,
          balanceAfter: 141150,
          description: 'UPI Deposit Approved (UTR: 519284710293)',
          timestamp: now - 3 * 86400000,
        },
        'tx-2': {
          type: 'winning',
          amount: 1680,
          balanceAfter: 142830,
          description: 'Won Booyah War Championship Squad #29',
          timestamp: now - 2 * 86400000,
        },
        'tx-3': {
          type: 'winning',
          amount: 650,
          balanceAfter: 143480,
          description: 'Won Bermuda Pro Scrims Solo #98 (Rank #1, 12 Kills)',
          timestamp: now - 1 * 86400000,
        },
        'tx-4': {
          type: 'entry_fee',
          amount: -100,
          balanceAfter: 143380,
          description: 'Joined Booyah War Squad Finale #31',
          timestamp: now - 45 * 60000,
        },
      },
    },

    deposits: {
      'dep-1': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        userEmail: 'demo@pheonixesports.gg',
        amount: 1000,
        utr: '529384710928',
        paymentMethod: 'GPay',
        upiId: '8383090874@fa',
        status: 'pending',
        timestamp: now - 20 * 60000,
      },
      'dep-2': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        userEmail: 'demo@pheonixesports.gg',
        amount: 50000,
        utr: '519284710293',
        paymentMethod: 'PhonePe',
        upiId: '8383090874@fa',
        status: 'completed',
        timestamp: now - 3 * 86400000,
        processedAt: now - 3 * 86400000 + 180000,
      },
    },

    withdrawals: {
      'wd-1': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        userEmail: 'demo@pheonixesports.gg',
        amount: 500,
        methodDetails: { methodName: 'UPI', accountInfo: 'adarsh@fam' },
        status: 'pending',
        requestTimestamp: now - 35 * 60000,
      },
      'wd-2': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        userEmail: 'demo@pheonixesports.gg',
        amount: 2500,
        methodDetails: { methodName: 'UPI', accountInfo: 'adarsh@fam' },
        status: 'completed',
        adminNote: 'Instant Demo Payout',
        requestTimestamp: now - 4 * 86400000,
        processedAt: now - 4 * 86400000 + 240000,
      },
    },

    // Exact /default coupons
    coupons: {
      BB: {
        code: 'BB',
        discountType: 'flat',
        discountValue: 20,
        minEntryFee: 30,
        maxUses: 100,
        timesUsed: 1,
        status: 'active',
        createdAt: 1754397901164,
      },
      TEST50: {
        code: 'TEST50',
        discountType: 'flat',
        discountValue: 20,
        minEntryFee: 30,
        maxUses: 100,
        timesUsed: 1,
        status: 'active',
        createdAt: 1754370373404,
      },
      DHAR: {
        code: 'DHAR',
        discountType: 'flat',
        discountValue: 20,
        minEntryFee: 10,
        maxUses: 100,
        timesUsed: 1,
        status: 'active',
        createdAt: 1754400004827,
      },
      PANDU: {
        code: 'PANDU',
        discountType: 'percentage',
        discountValue: 5,
        minEntryFee: 30,
        maxUses: 100,
        timesUsed: 1,
        status: 'active',
        createdAt: 1754400898017,
      },
    },

    chats: {
      'tourney-ff-ktw-top-squad-joined': {
        'c-1': {
          senderUid: 'demo-p02',
          senderName: 'RUDRA_FF',
          message: 'All 12 squads full in Bermuda Squad #101! Room ID & Pass unlocked.',
          timestamp: now - 11 * 60000,
        },
        'c-2': {
          senderUid: 'demo-p03',
          senderName: 'SHADOW_X9',
          message: 'Clock Tower drop booked guys, all players ready!',
          timestamp: now - 8 * 60000,
        },
        'c-3': {
          senderUid: DEMO_UID,
          senderName: 'ACE|ADARSH',
          message: 'Our squad joined slot #1 — GG everyone, see you in Peak!',
          timestamp: now - 5 * 60000,
        },
        'c-4': {
          senderUid: 'demo-p04',
          senderName: 'APEX_ARJUN',
          message: 'No Double Vector / No Vehicle guys, check Banned Items.',
          timestamp: now - 2 * 60000,
        },
      },
      'tourney-ff-ktw-ongoing-solo': {
        'c-1': {
          senderUid: 'demo-p02',
          senderName: 'RUDRA_FF',
          message: 'Match is live right now, 48/48 players landed!',
          timestamp: now - 6 * 60000,
        },
        'c-2': {
          senderUid: DEMO_UID,
          senderName: 'ACE|ADARSH',
          message: 'GLHF lobby! 6 kills already in Zone 2.',
          timestamp: now - 2 * 60000,
        },
      },
      'tourney-ff-bw-live-squad': {
        'c-1': {
          senderUid: 'demo-p04',
          senderName: 'APEX_ARJUN',
          message: 'All 12 squads ongoing in room #31.',
          timestamp: now - 4 * 60000,
        },
      },
    },

    // Exact /default earningZoneConfig 8 wheelSectors + full milestones & missions
    earningZoneConfig: {
      wheelEnabled: true,
      dailySpinLimit: 100,
      adCountRequired: 3,
      spinCoinCost: 10,
      dailyResetTime: '00:00',
      wheelSectors: {
        '-Oww78_R8HbbGou1IWZl': {
          dailyLimit: 100,
          imageUrl: 'https://i.ibb.co/JRsrrs23/i-Phone-17-PNG-Pic.png',
          isShowpiece: false,
          label: 'IPhone 17 Pro Max',
          type: 'custom',
          value: 0,
        },
        '-P8ZP6DBV1hLBnhQqRk8': {
          dailyLimit: 100,
          imageUrl: '/images/lucky_wheel/coin.png',
          isShowpiece: false,
          label: '50 COINS',
          type: 'coin',
          value: 50,
        },
        '-P8ZRw09hIACVVxPFSTq': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xMe/ff-obb-pngs/refs/heads/main/SPRITES/FF_CommonRewards_Coin.png',
          isShowpiece: false,
          label: '5 Coins',
          type: 'coin',
          value: 5,
        },
        '-P8ZSIu05XCgrFWuA74i': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xme/ff-resources/refs/heads/main/pngs/300x300/Icon_Signin_Diamond_big.png',
          isShowpiece: false,
          label: '50 Diamonds',
          type: 'diamond',
          value: 0,
        },
        '-P8ZSQU7ADZ3-EUU8PpX': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xme/ff-resources/refs/heads/main/pngs/300x300/Icon_MP40_Cobra2.png',
          isShowpiece: false,
          label: 'MP40 Cobra Gun Skin',
          type: 'custom',
          value: 0,
        },
        '-P8ZSVjmosFKsK2n4JK6': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xme/ff-resources/refs/heads/main/pngs/300x300/Icon_Emote_Asianoni.png',
          isShowpiece: false,
          label: 'Legendary Emote',
          type: 'custom',
          value: 0,
        },
        '-P8ZSbsU1WGrlAs8Po33': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xme/ff-resources/refs/heads/main/pngs/300x300/Icon_bundle_Diamond_5_37.png',
          isShowpiece: false,
          label: 'Elite Diamond Bundle',
          type: 'custom',
          value: 0,
        },
        '-P8ZSj8gG2Tgkms5YHPB': {
          dailyLimit: 100,
          imageUrl:
            'https://raw.githubusercontent.com/0xMe/ff-obb-pngs/refs/heads/main/SPRITES/FF_CommonRewards_Coin.png',
          isShowpiece: false,
          label: '10 Coins',
          type: 'coin',
          value: 10,
        },
      },
      dailyMissions: {
        match1: { enabled: true, target: 1, reward: 15, label: 'Play 1 Tournament Today' },
        match3: { enabled: true, target: 3, reward: 40, label: 'Play 3 Tournaments Today' },
        kill5: { enabled: true, target: 5, reward: 30, label: 'Score 5 Eliminations' },
        win1: { enabled: true, target: 1, reward: 50, label: 'Win 1 Match Today' },
      },
      milestones: {
        withdraw: {
          '200': { type: 'amazon', label: 'Amazon Voucher', value: 500 },
          '5000': { type: 'myntra', label: 'Myntra Voucher', value: 799 },
        },
        deposit: {
          '500': { type: 'redeem_code', label: 'Google Play ₹100', value: 100 },
          '2500': { type: 'amazon', label: 'Amazon ₹350 Card', value: 350 },
        },
        matches: {
          '10': { type: 'cash', label: 'Bonus Cash', value: 120 },
          '50': { type: 'redeem_code', label: 'Elite Redeem Pack', value: 500 },
        },
        wins: {
          '5': { type: 'cash', label: 'Booyah Cash', value: 250 },
          '25': { type: 'amazon', label: 'Champion Gift Card', value: 1000 },
        },
      },
    },

    earningZoneClaims: {
      'claim-1': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        label: '50 Diamonds Pack',
        type: 'diamond',
        value: 50,
        status: 'pending',
        timestamp: now - 3600000,
      },
      'claim-2': {
        userId: DEMO_UID,
        userName: 'ACE|ADARSH',
        label: 'Amazon ₹500 Voucher',
        type: 'amazon',
        value: 500,
        redeemCode: 'AMZN-PHX9-K882-DEMO',
        status: 'approved',
        timestamp: now - 2 * 86400000,
      },
    },

    notifications: {
      'notif-1': {
        title: 'PHEONIX ESPORTS Demo Ready',
        message: '₹1,43,380 wallet balance loaded. Solo, Duo & Squad full lobbies are live.',
        timestamp: now - 15 * 60 * 1000,
      },
      'notif-2': {
        title: 'Room ID & Pass Released',
        message: 'Bermuda Squad #101 & Kill To Win LIVE #100 room IDs are live in My Battles.',
        imageUrl: MASTER_MATCH_BANNERS[0],
        timestamp: now - 5 * 60 * 1000,
      },
    },

    reports: {
      'rep-1': {
        tournamentId: 'tourney-ff-ktw-res-solo',
        tournamentName: 'Bermuda Pro Scrims Solo #98',
        reporterUid: DEMO_UID,
        reporterName: 'ACE|ADARSH',
        accusedUid: 'demo-banned-02',
        accusedName: 'HACKER_ZEX',
        reason: 'Suspected aimbot panel usage',
        status: 'resolved',
        timestamp: now - 86400000,
      },
    },
  };

  return {
    orgs: { demo: orgData },
    organisations: {
      demo: {
        name: 'PHEONIX ESPORTS',
        subClosed: false,
        subExpiry: now + 365 * 86400000,
        masterMaintenance: { enabled: false, title: '', description: '' },
      },
    },
    masterLibrary: {
      profileBanners: MASTER_PROFILE_BANNERS,
      matchBanners: {
        '-P8LKhqpdix0TV6r4n43': { url: 'https://i.ibb.co/CZYb576/blob.webp', label: 'bermuda', lockedByMaster: true },
        '-P8LLnPMaqi8R9R0rk6C': { url: 'https://i.ibb.co/DDBXJDpM/blob.webp', label: 'kalahari', lockedByMaster: true },
        '-P8LLqHmQqNJsWWwpT-H': { url: 'https://i.ibb.co/YFFxjwd3/blob.webp', label: 'nexterra', lockedByMaster: true },
        '-P8LLvUEz6KimBNamcF3': { url: 'https://i.ibb.co/ZR0d27zs/blob.webp', label: 'purgatory', lockedByMaster: true },
        '-P8LLygYmCRFjooMingo': { url: 'https://i.ibb.co/vvj5tVj9/blob.webp', label: 'solara', lockedByMaster: true },
      },
      promotions: {
        '-P8PBClQq-w64KCZgy9G': {
          imageUrl: 'https://i.ibb.co/Q3NKWRgJ/blob.webp',
          url: 'https://i.ibb.co/Q3NKWRgJ/blob.webp',
          label: 'Update',
          lockedByMaster: true,
          createdAt: 1796809484820,
        },
      },
    },
    uploads: {
      avatars: Object.fromEntries(REAL_AVATARS.map((url, idx) => [`avatar-${idx + 1}`, url])),
      banners: MASTER_PROFILE_BANNERS,
      profileBanners: MASTER_PROFILE_BANNERS,
      badges: REAL_BADGES,
    },
    lanTournaments: {
      'lan-bv-1': {
        name: 'Budh Vihar LAN Championship 2026',
        game: 'FREE FIRE',
        teamType: 'Squad',
        fee: 100,
        showFee: true,
        timeSlots: 'ROUND 1: 2:00 PM - 6:00 PM IST',
        description: 'Official 12-team LAN stage bracket with live room allocation and points table.',
        imageUrl: MASTER_MATCH_BANNERS[0],
        isLocked: false,
        isCompleted: false,
        createdAt: now - 3 * 86400000,
        matches: {
          'lan-m-1': {
            name: 'Group Stage Match 1 — Bermuda',
            map: 'Bermuda',
            time: now + 2 * 86400000,
            details: '12 Qualified Squads · LAN Stage Main Lobby',
            participants: 'lan-team-1 lan-team-2',
          },
        },
      },
      'lan-bv-2': {
        name: 'BGMI Erangel LAN Showdown',
        game: 'BGMI',
        teamType: 'Duo',
        fee: 50,
        showFee: true,
        timeSlots: 'FINALS: 7:00 PM IST',
        description: 'Top 24 Duo squads competing across Erangel & Miramar.',
        imageUrl: 'https://i.ibb.co/Qvz4RCCG/bgmi-booyah-war-nav.jpg',
        isLocked: false,
        isCompleted: false,
        createdAt: now - 2 * 86400000,
      },
    },
    lanTeams: {
      'lan-bv-1': {
        'lan-team-1': { teamName: 'PHEONIX ALPHA', leaderUid: DEMO_UID, leaderName: 'ACE|ADARSH' },
        'lan-team-2': { teamName: 'CREX ESPORTS', leaderUid: 'demo-p02', leaderName: 'RUDRA_FF' },
      },
    },
    lanPoints: {
      'lan-m-1': {
        'lan-team-1': { teamName: 'PHEONIX ALPHA', rank: 1, kills: 18, totalPoints: 30 },
        'lan-team-2': { teamName: 'CREX ESPORTS', rank: 2, kills: 14, totalPoints: 24 },
      },
    },
    globalUserOrgs: {},
  };
}
