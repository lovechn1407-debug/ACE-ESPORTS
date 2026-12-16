import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import app, { auth, db } from '../firebase';
import {
  get,
  getCurrentOrg,
  isDemoMode,
  rawRef,
  ref,
  remove,
  serverTimestamp,
  update,
} from '../firebase-database-wrapper';

const STORAGE_TOKEN_KEY = 'ace_push_token_key_v1';

let cachedVapidKey: string | null | undefined;
let cachedMessagingSupport: boolean | null = null;

export interface ForegroundPushPayload {
  title: string;
  body: string;
  imageUrl?: string;
  url?: string;
  roomId?: string;
  roomPassword?: string;
}

export function extractRoomCredsFromText(text?: string): {
  roomId?: string;
  roomPassword?: string;
} {
  if (!text) return {};
  const idMatch = text.match(/Room ID:\s*([^|\n\r]+)/i);
  const passMatch = text.match(/Password:\s*([^|\n\r]+)/i);
  const roomId = idMatch?.[1]?.trim() || undefined;
  const roomPassword = passMatch?.[1]?.trim() || undefined;
  return {
    ...(roomId ? { roomId } : {}),
    ...(roomPassword ? { roomPassword } : {}),
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text || typeof navigator === 'undefined') return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below when triggered during a user gesture
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return Boolean(copied);
    } catch {
      return false;
    }
  }
  return false;
}

export interface PushDispatchResult {
  ok: boolean;
  configured: boolean;
  sentCount: number;
  failedCount?: number;
  totalDevices?: number;
  skippedDemo?: boolean;
  message?: string;
}

function hashTokenKey(token: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `tok_${part1}_${part2}`;
}

export async function checkPushMessagingSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || isDemoMode()) return false;
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return false;
  if (cachedMessagingSupport !== null) return cachedMessagingSupport;
  try {
    cachedMessagingSupport = await isSupported();
  } catch {
    cachedMessagingSupport = false;
  }
  return cachedMessagingSupport;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window) || isDemoMode()) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function resolveVapidPublicKey(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedVapidKey !== undefined) {
    return cachedVapidKey;
  }

  const envKey = String(import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  if (envKey) {
    cachedVapidKey = envKey;
    return cachedVapidKey;
  }

  try {
    const dbSnap = await get(rawRef(db, 'masterLibrary/pushConfig/vapidKey'));
    const val = dbSnap.exists() ? String(dbSnap.val() || '').trim() : '';
    if (val) {
      cachedVapidKey = val;
      return cachedVapidKey;
    }
  } catch {
    // Ignore RTDB read error and try status endpoint
  }

  try {
    const resp = await fetch('/api/push?action=status');
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      const apiKey = data?.vapidKey ? String(data.vapidKey).trim() : '';
      if (apiKey) {
        cachedVapidKey = apiKey;
        return cachedVapidKey;
      }
    }
  } catch {
    // Ignore network error
  }

  cachedVapidKey = null;
  return null;
}

export function clearCachedVapidKey(): void {
  cachedVapidKey = undefined;
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function syncPushTokenForUser(
  uid: string,
  requestPermissionIfDefault = false
): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  reason?: string;
}> {
  if (!uid || isDemoMode()) {
    return { ok: false, permission: 'unsupported' };
  }

  const supported = await checkPushMessagingSupported();
  if (!supported) {
    return { ok: false, permission: 'unsupported', reason: 'Push notifications are not supported on this device/browser.' };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'denied') {
    return {
      ok: false,
      permission: 'denied',
      reason: 'Notifications are blocked in your browser or app settings.',
    };
  }

  if (permission === 'default') {
    if (!requestPermissionIfDefault) {
      return { ok: false, permission: 'default' };
    }
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { ok: false, permission: 'default', reason: 'Could not open notification permission prompt.' };
    }
  }

  if (permission !== 'granted') {
    return { ok: false, permission };
  }

  const vapidKey = await resolveVapidPublicKey();
  if (!vapidKey) {
    return {
      ok: false,
      permission: 'granted',
      reason: 'Push VAPID public key is not configured yet.',
    };
  }

  try {
    const swReg = await getSwRegistration();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      ...(swReg ? { serviceWorkerRegistration: swReg } : {}),
    });

    if (!token) {
      return { ok: false, permission: 'granted', reason: 'Failed to obtain device push token.' };
    }

    const tokenKey = hashTokenKey(token);
    try {
      window.localStorage.setItem(STORAGE_TOKEN_KEY, tokenKey);
    } catch {
      // Ignore storage errors
    }

    await update(ref(db, `users/${uid}/pushTokens/${tokenKey}`), {
      token,
      org: getCurrentOrg() || 'default',
      updatedAt: serverTimestamp(),
      platform: /android/i.test(navigator.userAgent)
        ? 'android'
        : /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? 'ios'
        : 'web',
    });

    return { ok: true, permission: 'granted' };
  } catch (err: any) {
    return {
      ok: false,
      permission: 'granted',
      reason: err?.message || 'Unable to register device for push alerts.',
    };
  }
}

export async function disablePushTokenForUser(uid: string): Promise<void> {
  if (!uid || isDemoMode()) return;
  try {
    let tokenKey = '';
    try {
      tokenKey = window.localStorage.getItem(STORAGE_TOKEN_KEY) || '';
    } catch {
      tokenKey = '';
    }

    if (!tokenKey) {
      const supported = await checkPushMessagingSupported();
      const vapidKey = supported ? await resolveVapidPublicKey() : null;
      if (supported && vapidKey && Notification.permission === 'granted') {
        const swReg = await getSwRegistration();
        const messaging = getMessaging(app);
        const token = await getToken(messaging, {
          vapidKey,
          ...(swReg ? { serviceWorkerRegistration: swReg } : {}),
        }).catch(() => '');
        if (token) tokenKey = hashTokenKey(token);
      }
    }

    if (tokenKey) {
      await remove(ref(db, `users/${uid}/pushTokens/${tokenKey}`)).catch(() => undefined);
    }
  } catch {
    // Ignore cleanup failures
  }
}

export function subscribeForegroundPushMessages(
  onReceive: (payload: ForegroundPushPayload) => void
): () => void {
  let active = true;
  let unsubscribe = () => {};

  checkPushMessagingSupported().then((supported) => {
    if (!active || !supported) return;
    try {
      const messaging = getMessaging(app);
      unsubscribe = onMessage(messaging, (payload) => {
        if (!active) return;
        const title = String(
          payload?.notification?.title || payload?.data?.title || 'ACE ESPORTS'
        ).trim();
        const body = String(
          payload?.notification?.body || payload?.data?.body || payload?.data?.message || ''
        ).trim();
        const imageUrl =
          payload?.notification?.image || payload?.data?.imageUrl || payload?.data?.image || undefined;
        const url = payload?.data?.url || payload?.fcmOptions?.link || undefined;
        const parsed = extractRoomCredsFromText(body);
        const roomId = String(payload?.data?.roomId || parsed.roomId || '').trim() || undefined;
        const roomPassword =
          String(payload?.data?.roomPassword || parsed.roomPassword || '').trim() || undefined;
        if (title || body) {
          onReceive({ title, body, imageUrl, url, roomId, roomPassword });
        }
      });
    } catch {
      // Ignore foreground listener setup failures
    }
  });

  return () => {
    active = false;
    unsubscribe();
  };
}

export async function dispatchServerPushNotification(params: {
  targetType: 'org' | 'user' | 'multiOrg' | 'tournamentPlayers';
  org?: string;
  targetUid?: string;
  targetOrgs?: string[];
  tournamentId?: string;
  title: string;
  body: string;
  imageUrl?: string;
  url?: string;
  roomId?: string;
  roomPassword?: string;
}): Promise<PushDispatchResult> {
  if (isDemoMode() || params.org === 'demo') {
    return { ok: true, configured: true, sentCount: 0, skippedDemo: true };
  }

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const resp = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        action: 'send',
        ...params,
      }),
    });

    const data = await resp.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return { ok: false, configured: false, sentCount: 0, message: 'Invalid push server response.' };
    }
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      sentCount: Number(data.sentCount) || 0,
      failedCount: Number(data.failedCount) || 0,
      totalDevices: Number(data.totalDevices) || 0,
      message: typeof data.message === 'string' ? data.message : data.error,
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: false,
      sentCount: 0,
      message: err?.message || 'Push request failed.',
    };
  }
}

let lastSchedulePingMs = 0;

export async function triggerScheduledPushCheck(
  org?: string,
  force = false
): Promise<{
  ok: boolean;
  roomUnlockedCount?: number;
  startNotifiedCount?: number;
  pushSentCount?: number;
}> {
  if (typeof window === 'undefined' || isDemoMode() || org === 'demo') {
    return { ok: false };
  }
  const now = Date.now();
  if (!force && now - lastSchedulePingMs < 20000) {
    return { ok: false };
  }
  lastSchedulePingMs = now;
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const qs = org ? `?action=processScheduled&org=${encodeURIComponent(org)}` : '?action=processScheduled';
    const resp = await fetch(`/api/push${qs}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ action: 'processScheduled', ...(org ? { org } : {}) }),
    });
    if (!resp.ok) return { ok: false };
    return (await resp.json().catch(() => ({ ok: false }))) || { ok: false };
  } catch {
    return { ok: false };
  }
}
