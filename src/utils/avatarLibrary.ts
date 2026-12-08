import { useEffect, useState } from 'react';
import { get, ref } from 'firebase/database';
import { db } from '../firebase';
import { getAllHeadpicAvatars, isOtherSiteAvatarUrl, loadFfItemCatalog } from './ffItemSearch';
import { preloadImages } from './imageCache';
import { getCachedRtdb, setCachedRtdb } from './rtdbCache';

let cachedLibraryUrls: string[] | null = null;
let pendingLibraryFetch: Promise<string[]> | null = null;

// Keeps picked random avatars stable per entity key within the session so lists do not flicker on re-render
const sessionPickedAvatarCache = new Map<string, string>();
let lastPickedIndex = -1;

/**
 * Loads avatar URLs from the admin Image Library (`uploads/avatars`),
 * falling back to the ItemID2 HEADPIC catalog if `uploads/avatars` is empty.
 */
export async function fetchImageLibraryAvatars(): Promise<string[]> {
  if (cachedLibraryUrls && cachedLibraryUrls.length > 0) {
    return cachedLibraryUrls;
  }
  const diskCached = getCachedRtdb<string[]>('uploads_avatars', 60 * 60 * 1000);
  if (diskCached && diskCached.length > 0) {
    cachedLibraryUrls = diskCached;
    preloadImages(diskCached.slice(0, 20));
    return diskCached;
  }
  if (pendingLibraryFetch) return pendingLibraryFetch;

  pendingLibraryFetch = (async () => {
    try {
      const snap = await get(ref(db, 'uploads/avatars'));
      if (snap.exists()) {
        const urls = Object.values(snap.val())
          .map((v) => (typeof v === 'string' ? v : (v as { url?: string })?.url || ''))
          .filter((url) => Boolean(url) && !isOtherSiteAvatarUrl(url));
        if (urls.length > 0) {
          cachedLibraryUrls = urls;
          setCachedRtdb('uploads_avatars', urls);
          preloadImages(urls.slice(0, 20));
          return urls;
        }
      }
    } catch (err) {
      console.error('Failed to fetch uploads/avatars:', err);
    }

    // Fallback to ItemID2 HEADPIC catalog when admin uploads/avatars is empty
    try {
      const catalog = await loadFfItemCatalog();
      const headpics = getAllHeadpicAvatars(catalog)
        .map((item) => item.candidateUrls[0])
        .filter(Boolean);
      if (headpics.length > 0) {
        cachedLibraryUrls = headpics;
        setCachedRtdb('uploads_avatars', headpics);
        preloadImages(headpics.slice(0, 20));
        return headpics;
      }
    } catch (err) {
      console.error('Failed to fetch fallback HEADPIC avatars:', err);
    }

    return [];
  })().finally(() => {
    pendingLibraryFetch = null;
  });

  return pendingLibraryFetch;
}

/**
 * Picks a random avatar URL from the provided library list for a given unique key
 * and caches it for the session so re-renders stay visually consistent.
 */
export function getRandomLibraryAvatar(
  libraryUrls: string[],
  uniqueKey: string,
  fallbackLabel = 'Player'
): string {
  const existing = sessionPickedAvatarCache.get(uniqueKey);
  if (existing) return existing;

  if (libraryUrls.length > 0) {
    let idx = Math.floor(Math.random() * libraryUrls.length);
    if (libraryUrls.length > 1 && idx === lastPickedIndex) {
      idx = (idx + 1) % libraryUrls.length;
    }
    lastPickedIndex = idx;
    const picked = libraryUrls[idx];
    sessionPickedAvatarCache.set(uniqueKey, picked);
    return picked;
  }

  return `https://ui-avatars.com/api/?name=${encodeURIComponent(fallbackLabel || 'P')}&background=1E293B&color=E2E8F0&bold=true&size=64`;
}

/**
 * React hook returning avatar URLs from the image library (`uploads/avatars`).
 */
export function useImageLibraryAvatars(): string[] {
  const [urls, setUrls] = useState<string[]>(() => cachedLibraryUrls || []);

  useEffect(() => {
    let active = true;
    fetchImageLibraryAvatars().then((loaded) => {
      if (active && loaded.length > 0) {
        setUrls(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return urls;
}
