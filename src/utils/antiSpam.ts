import { get, push, ref, remove, set } from 'firebase/database';
import { isBanActive } from './banStatus';

export type OtpMethodKey = 'sms' | 'whatsapp' | 'truecaller';

export interface MasterOtpMethodsConfig {
  sms: boolean;
  whatsapp: boolean;
  truecaller: boolean;
}

export interface MasterAntiSpamGlobalConfig {
  globalStickyDisabled?: boolean;
  methods?: Partial<MasterOtpMethodsConfig>;
  updatedAt?: number;
}

export interface MasterOrgAntiSpamConfig {
  stickyDisabled?: boolean;
  updatedAt?: number;
}

export interface BlacklistedNumberRecord {
  phone: string;
  phoneKey: string;
  uid: string;
  displayName: string;
  email: string;
  gameUid?: string;
  photoURL?: string;
  banType?: string;
  blockReason?: string;
  bannedAt?: number;
}

export interface VerifiedNumberRecord {
  phone: string;
  phoneKey: string;
  uid: string;
  displayName: string;
  email: string;
  gameUid?: string;
  photoURL?: string;
  verifiedAt: number;
}

export interface BlacklistedNumberUsageRecord {
  id: string;
  violationType?: 'blacklisted' | 'duplicate';
  suspiciousNumber: string;
  attemptedMethod: string;
  attemptedAt: number;
  status: 'open' | 'reviewed';
  attemptingUser: {
    uid: string;
    displayName: string;
    email: string;
    photoURL?: string;
    gameUid?: string;
    currentMobileNumber?: string | null;
  };
  associatedBannedAccount: {
    uid: string;
    displayName: string;
    email: string;
    photoURL?: string;
    banType?: string;
    blockReason?: string;
    bannedAt?: number;
  };
}

export const OTP_METHOD_META: Array<{
  key: OtpMethodKey;
  label: string;
  subtitle: string;
  iconClass: string;
  implementedNow: boolean;
}> = [
  {
    key: 'sms',
    label: 'OTP on SMS',
    subtitle: 'Receive a 6-digit SMS code on your mobile number',
    iconClass: 'bi-chat-dots-fill',
    implementedNow: true,
  },
  {
    key: 'whatsapp',
    label: 'OTP on WhatsApp',
    subtitle: 'Verify instantly via WhatsApp message',
    iconClass: 'bi-whatsapp',
    implementedNow: false,
  },
  {
    key: 'truecaller',
    label: 'Continue with Truecaller',
    subtitle: 'One-tap verification via Truecaller profile',
    iconClass: 'bi-telephone-forward-fill',
    implementedNow: false,
  },
];

export const DEFAULT_MASTER_OTP_METHODS: MasterOtpMethodsConfig = {
  sms: true,
  whatsapp: true,
  truecaller: true,
};

export function resolveOtpMethods(raw?: Partial<MasterOtpMethodsConfig> | null): MasterOtpMethodsConfig {
  return {
    sms: raw?.sms !== false,
    whatsapp: raw?.whatsapp !== false,
    truecaller: raw?.truecaller !== false,
  };
}

/**
 * Normalizes user-entered mobile numbers into E.164 (defaults 10-digit Indian numbers to +91).
 */
export function normalizePhoneNumber(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

export function isValidPhoneNumber(normalized: string): boolean {
  return /^\+[1-9]\d{9,14}$/.test(normalized);
}

export function phoneToStorageKey(normalized: string): string {
  return normalized.replace(/\D/g, '');
}

/**
 * Syncs a user's mobile number into/out of blacklistedNumbers when banned or unbanned.
 */
export async function syncUserBanBlacklist(
  db: any,
  user: {
    uid: string;
    displayName?: string;
    email?: string;
    gameUid?: string;
    photoURL?: string;
    mobileNumber?: string;
  },
  isBlockedNow: boolean,
  banMeta?: { banType?: string; blockReason?: string; blockedAt?: number }
): Promise<void> {
  const normalized = normalizePhoneNumber(user?.mobileNumber);
  if (!normalized || !isValidPhoneNumber(normalized)) return;

  const phoneKey = phoneToStorageKey(normalized);
  if (!phoneKey) return;

  const blacklistRef = ref(db, `blacklistedNumbers/${phoneKey}`);

  if (isBlockedNow) {
    const payload: BlacklistedNumberRecord = {
      phone: normalized,
      phoneKey,
      uid: user.uid,
      displayName: user.displayName || 'Player',
      email: user.email || '',
      ...(user.gameUid ? { gameUid: user.gameUid } : {}),
      ...(user.photoURL ? { photoURL: user.photoURL } : {}),
      banType: banMeta?.banType || 'permanent',
      blockReason: banMeta?.blockReason || 'Banned by administrator',
      bannedAt: banMeta?.blockedAt || Date.now(),
    };
    await set(blacklistRef, payload);
  } else {
    try {
      const existingSnap = await get(blacklistRef);
      if (existingSnap.exists() && existingSnap.val()?.uid === user.uid) {
        await remove(blacklistRef);
      }
    } catch (err) {
      console.error('Failed to remove unbanned user mobile from blacklist:', err);
    }
  }
}

/**
 * Checks if a normalized mobile number is blacklisted via direct blacklist registry OR any active banned account.
 */
export async function findBlacklistedNumberRecord(
  db: any,
  rawPhone: string,
  excludeUid?: string
): Promise<BlacklistedNumberRecord | null> {
  const normalized = normalizePhoneNumber(rawPhone);
  const phoneKey = phoneToStorageKey(normalized);
  if (!normalized || !phoneKey) return null;

  try {
    const directSnap = await get(ref(db, `blacklistedNumbers/${phoneKey}`));
    if (directSnap.exists()) {
      const val = directSnap.val() as BlacklistedNumberRecord;
      if (!excludeUid || val.uid !== excludeUid) {
        return val;
      }
      // Same banned user checking their own banned number also counts as blacklisted
      return val;
    }
  } catch (err) {
    console.error('Blacklist direct lookup failed:', err);
  }

  // Fallback scan across users node in case the account was banned prior to blacklist sync
  try {
    const usersSnap = await get(ref(db, 'users'));
    if (usersSnap.exists()) {
      const allUsers = usersSnap.val() as Record<string, any>;
      for (const [uid, u] of Object.entries(allUsers)) {
        if (!u || typeof u !== 'object') continue;
        if (!isBanActive(u)) continue;
        const userPhone = normalizePhoneNumber(u.mobileNumber);
        if (userPhone && userPhone === normalized) {
          const fallbackRecord: BlacklistedNumberRecord = {
            phone: normalized,
            phoneKey,
            uid,
            displayName: u.displayName || 'Player',
            email: u.email || '',
            ...(u.gameUid ? { gameUid: u.gameUid } : {}),
            ...(u.photoURL ? { photoURL: u.photoURL } : {}),
            banType: u.banType || 'permanent',
            blockReason: u.blockReason || 'Account banned',
            bannedAt: typeof u.blockedAt === 'number' ? u.blockedAt : Date.now(),
          };
          // Backfill blacklist index opportunistically (ignore failure if non-admin rules apply)
          set(ref(db, `blacklistedNumbers/${phoneKey}`), fallbackRecord).catch(() => {});
          return fallbackRecord;
        }
      }
    }
  } catch (err) {
    console.error('Blacklist fallback user scan failed:', err);
  }

  return null;
}

/**
 * Saves an O(1) lookup index mapping normalized phone number -> verified owner uid in this org.
 */
export async function saveVerifiedNumberIndex(
  db: any,
  user: {
    uid: string;
    displayName?: string;
    email?: string;
    gameUid?: string;
    photoURL?: string;
  },
  rawPhone: string
): Promise<void> {
  const normalized = normalizePhoneNumber(rawPhone);
  const phoneKey = phoneToStorageKey(normalized);
  if (!normalized || !phoneKey || !isValidPhoneNumber(normalized)) return;

  const payload: VerifiedNumberRecord = {
    phone: normalized,
    phoneKey,
    uid: user.uid,
    displayName: user.displayName || 'Player',
    email: user.email || '',
    ...(user.gameUid ? { gameUid: user.gameUid } : {}),
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    verifiedAt: Date.now(),
  };
  await set(ref(db, `verifiedNumbers/${phoneKey}`), payload);
}

/**
 * Removes verifiedNumbers/{phoneKey} when an account is deleted (only if owned by that uid).
 */
export async function removeVerifiedNumberIndex(
  db: any,
  uid: string,
  rawPhone?: string | null
): Promise<void> {
  const normalized = normalizePhoneNumber(rawPhone);
  const phoneKey = phoneToStorageKey(normalized);
  if (!normalized || !phoneKey) return;

  try {
    const idxRef = ref(db, `verifiedNumbers/${phoneKey}`);
    const snap = await get(idxRef);
    if (snap.exists() && snap.val()?.uid === uid) {
      await remove(idxRef);
    }
  } catch (err) {
    console.error('Failed to remove verified number index:', err);
  }
}

/**
 * Checks if a mobile number is already verified/registered to a different account in the same org.
 */
export async function findVerifiedNumberOwner(
  db: any,
  rawPhone: string,
  excludeUid: string
): Promise<VerifiedNumberRecord | null> {
  const normalized = normalizePhoneNumber(rawPhone);
  const phoneKey = phoneToStorageKey(normalized);
  if (!normalized || !phoneKey) return null;

  try {
    const idxRef = ref(db, `verifiedNumbers/${phoneKey}`);
    const directSnap = await get(idxRef);
    if (directSnap.exists()) {
      const val = directSnap.val() as VerifiedNumberRecord;
      if (val.uid && val.uid !== excludeUid) {
        // Confirm user still exists when users/$uid is readable
        try {
          const ownerSnap = await get(ref(db, `users/${val.uid}`));
          if (!ownerSnap.exists()) {
            await remove(idxRef).catch(() => {});
          } else {
            const owner = ownerSnap.val();
            if (owner.status === 'deleted') {
              await remove(idxRef).catch(() => {});
            } else {
              return val;
            }
          }
        } catch {
          return val;
        }
      }
    }
  } catch (err) {
    console.error('Verified number direct lookup failed:', err);
  }

  // Fallback scan across org users in case existing verified accounts predate verifiedNumbers index
  try {
    const usersSnap = await get(ref(db, 'users'));
    if (usersSnap.exists()) {
      const allUsers = usersSnap.val() as Record<string, any>;
      for (const [uid, u] of Object.entries(allUsers)) {
        if (!u || typeof u !== 'object' || uid === excludeUid) continue;
        if (u.status === 'deleted') continue;
        if (!u.mobileVerified && !u.mobileNumber) continue;
        const userPhone = normalizePhoneNumber(u.mobileNumber);
        if (userPhone && userPhone === normalized && u.mobileVerified) {
          const record: VerifiedNumberRecord = {
            phone: normalized,
            phoneKey,
            uid,
            displayName: u.displayName || 'Player',
            email: u.email || '',
            ...(u.gameUid ? { gameUid: u.gameUid } : {}),
            ...(u.photoURL ? { photoURL: u.photoURL } : {}),
            verifiedAt: typeof u.mobileVerifiedAt === 'number' ? u.mobileVerifiedAt : Date.now(),
          };
          set(ref(db, `verifiedNumbers/${phoneKey}`), record).catch(() => {});
          return record;
        }
      }
    }
  } catch (err) {
    console.error('Verified number fallback scan failed:', err);
  }

  return null;
}

/**
 * Logs an attempt by a player to verify using a blacklisted or duplicate mobile number.
 */
export async function logBlacklistedNumberUsage(
  db: any,
  params: {
    violationType?: 'blacklisted' | 'duplicate';
    attemptingUser: {
      uid: string;
      displayName?: string;
      email?: string;
      photoURL?: string;
      gameUid?: string;
      mobileNumber?: string | null;
    };
    suspiciousNumber: string;
    attemptedMethod: OtpMethodKey;
    associatedBannedAccount: {
      uid: string;
      displayName?: string;
      email?: string;
      photoURL?: string;
      banType?: string;
      blockReason?: string;
      bannedAt?: number;
    };
  }
): Promise<void> {
  const listRef = ref(db, 'suspiciousActivity/blacklistedNumberUsage');
  const entryRef = push(listRef);
  const id = entryRef.key;
  if (!id) return;

  const payload: BlacklistedNumberUsageRecord = {
    id,
    violationType: params.violationType || 'blacklisted',
    suspiciousNumber: params.suspiciousNumber,
    attemptedMethod: params.attemptedMethod,
    attemptedAt: Date.now(),
    status: 'open',
    attemptingUser: {
      uid: params.attemptingUser.uid,
      displayName: params.attemptingUser.displayName || 'Player',
      email: params.attemptingUser.email || '',
      ...(params.attemptingUser.photoURL ? { photoURL: params.attemptingUser.photoURL } : {}),
      ...(params.attemptingUser.gameUid ? { gameUid: params.attemptingUser.gameUid } : {}),
      currentMobileNumber: params.attemptingUser.mobileNumber || null,
    },
    associatedBannedAccount: {
      uid: params.associatedBannedAccount.uid,
      displayName: params.associatedBannedAccount.displayName || 'Associated Account',
      email: params.associatedBannedAccount.email || '',
      ...(params.associatedBannedAccount.photoURL
        ? { photoURL: params.associatedBannedAccount.photoURL }
        : {}),
      banType: params.associatedBannedAccount.banType || 'none',
      blockReason: params.associatedBannedAccount.blockReason || '',
      bannedAt: params.associatedBannedAccount.bannedAt || 0,
    },
  };

  await set(entryRef, payload);
}
