export type BanType = 'permanent' | 'temporary';

export interface BanAwareProfile {
  status?: string;
  banType?: BanType | string;
  blockUntil?: number | null;
}

/**
 * Returns true if the account currently has an active ban.
 * Temporary (time-lifting) bans automatically become inactive once Date.now() >= blockUntil.
 */
export const isBanActive = (
  profile?: BanAwareProfile | null,
  nowMs: number = Date.now()
): boolean => {
  if (!profile || profile.status !== 'blocked') return false;
  if (profile.banType === 'temporary' && typeof profile.blockUntil === 'number') {
    return profile.blockUntil > nowMs;
  }
  return true;
};

/**
 * Returns true only when the account is under an active time-lifting ban with a valid future expiry timestamp.
 */
export const isTemporaryBanActive = (
  profile?: BanAwareProfile | null,
  nowMs: number = Date.now()
): boolean => {
  return Boolean(
    profile &&
      profile.status === 'blocked' &&
      profile.banType === 'temporary' &&
      typeof profile.blockUntil === 'number' &&
      profile.blockUntil > nowMs
  );
};

/**
 * Formats remaining ban duration strictly as "n D:HH:MM:SS".
 */
export const formatBanCountdown = (
  blockUntil: number,
  nowMs: number = Date.now()
): string => {
  const diffMs = Math.max(0, blockUntil - nowMs);
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (val: number) => String(val).padStart(2, '0');
  return `${days} D:${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};
