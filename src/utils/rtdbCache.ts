import { getCurrentOrg } from '../firebase-database-wrapper';

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

const MEMORY_PREFIX = 'rtdb_cache_v1';
const memoryStore = new Map<string, CacheEnvelope<unknown>>();

function buildScopedKey(key: string): string {
  const org = getCurrentOrg() || 'root';
  return `${MEMORY_PREFIX}:${org}:${key}`;
}

export function getCachedRtdb<T>(key: string, maxAgeMs = 15 * 60 * 1000): T | null {
  if (getCurrentOrg() === 'demo') return null;
  const scopedKey = buildScopedKey(key);
  const now = Date.now();

  const mem = memoryStore.get(scopedKey) as CacheEnvelope<T> | undefined;
  if (mem && now - mem.ts <= maxAgeMs) {
    return mem.data;
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(scopedKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (now - parsed.ts > maxAgeMs) {
      window.localStorage.removeItem(scopedKey);
      return null;
    }
    memoryStore.set(scopedKey, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedRtdb<T>(key: string, data: T): void {
  if (getCurrentOrg() === 'demo') return;
  const scopedKey = buildScopedKey(key);
  const envelope: CacheEnvelope<T> = { ts: Date.now(), data };
  memoryStore.set(scopedKey, envelope);

  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(envelope);
    // Avoid blowing localStorage quota on unusually large snapshots
    if (serialized.length < 750 * 1024) {
      window.localStorage.setItem(scopedKey, serialized);
    }
  } catch {
    // Ignore storage quota errors cleanly; memoryStore remains active
  }
}

export function invalidateCachedRtdb(key: string): void {
  const scopedKey = buildScopedKey(key);
  memoryStore.delete(scopedKey);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(scopedKey);
    } catch {
      // ignore
    }
  }
}
