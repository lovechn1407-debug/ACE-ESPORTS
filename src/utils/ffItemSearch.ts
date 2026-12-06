export interface BannedItem {
  id: string;
  name: string;
  imageUrl: string;
  description?: string;
  itemID?: string;
}

export interface FfCatalogRawItem {
  itemID?: string | number;
  icon?: string;
  description?: string;
  description2?: string;
  itemType?: string;
  collectionType?: string;
  Rare?: string;
  tag?: string;
}

export interface FfSearchResult {
  itemID: string;
  name: string;
  subtitle: string;
  itemType: string;
  rarity: string;
  icon: string;
  candidateUrls: string[];
}

const ITEM_ID2_BASE = 'https://0xme.github.io/ItemID2/assets/data';
const FF_PNG_BASE = 'https://raw.githubusercontent.com/0xme/ff-resources/refs/heads/main/pngs/300x300/';
const FF_PNG_LIST_FALLBACK = `${FF_PNG_BASE}list.json`;
const OBB_SPRITE_BASE = 'https://raw.githubusercontent.com/0xMe/ff-obb-pngs/refs/heads/main/SPRITES/';
const SHAH_ICON_BASE = 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/';

interface CatalogCache {
  items: FfCatalogRawItem[];
  cdnMap: Map<string, string>;
  pngsSet: Set<string>;
}

let cachedCatalog: CatalogCache | null = null;
let pendingPromise: Promise<CatalogCache> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return res.json() as Promise<T>;
}

export async function loadFfItemCatalog(): Promise<CatalogCache> {
  if (cachedCatalog) return cachedCatalog;
  if (pendingPromise) return pendingPromise;

  pendingPromise = (async () => {
    const [itemsRaw, cdnRaw, pngsRaw] = await Promise.all([
      fetchJson<FfCatalogRawItem[]>(`${ITEM_ID2_BASE}/itemData.json`),
      fetchJson<Record<string, string>[]>(`${ITEM_ID2_BASE}/cdn.json`).catch(() => []),
      fetchJson<string[]>(`${ITEM_ID2_BASE}/pngs.json`).catch(() =>
        fetchJson<string[]>(FF_PNG_LIST_FALLBACK).catch(() => [])
      ),
    ]);

    const cdnMap = new Map<string, string>();
    if (Array.isArray(cdnRaw)) {
      for (const bucket of cdnRaw) {
        if (bucket && typeof bucket === 'object') {
          for (const [k, v] of Object.entries(bucket)) {
            if (typeof v === 'string' && v) cdnMap.set(k, v);
          }
        }
      }
    }

    const pngsSet = new Set<string>(Array.isArray(pngsRaw) ? pngsRaw : []);

    cachedCatalog = {
      items: Array.isArray(itemsRaw) ? itemsRaw : [],
      cdnMap,
      pngsSet,
    };
    return cachedCatalog;
  })().catch((err) => {
    pendingPromise = null;
    throw err;
  });

  return pendingPromise;
}

export function resolveItemId2OnlyUrls(
  item: FfCatalogRawItem,
  cdnMap: Map<string, string>,
  pngsSet: Set<string>
): string[] {
  const urls: string[] = [];
  const pushUnique = (u?: string) => {
    if (u && !urls.includes(u)) urls.push(u);
  };

  const itemIdStr = item.itemID != null ? String(item.itemID).trim() : '';
  const icon = (item.icon || '').trim();
  const hasRealIcon = Boolean(icon && icon.toLowerCase() !== 'unname');

  // Strictly 0xme.github.io/ItemID2 sources only (no ff-item.netlify.app / ShahGCreator)
  if (itemIdStr) pushUnique(cdnMap.get(itemIdStr));

  if (hasRealIcon && pngsSet.has(`${icon}.png`)) {
    pushUnique(`${FF_PNG_BASE}${icon}.png`);
  }

  if (hasRealIcon) {
    pushUnique(`${FF_PNG_BASE}${icon}.png`);
    pushUnique(`${OBB_SPRITE_BASE}${icon}.png`);
  }

  return urls;
}

export function isOtherSiteAvatarUrl(url: string): boolean {
  const lower = (url || '').toLowerCase();
  return lower.includes('shahgcreator') || lower.includes('ff-item.netlify.app');
}

export function resolveCandidateUrls(
  item: FfCatalogRawItem,
  cdnMap: Map<string, string>,
  pngsSet: Set<string>
): string[] {
  const urls: string[] = [];
  const pushUnique = (u?: string) => {
    if (u && !urls.includes(u)) urls.push(u);
  };

  const itemIdStr = item.itemID != null ? String(item.itemID).trim() : '';
  const icon = (item.icon || '').trim();
  const hasRealIcon = icon && icon.toLowerCase() !== 'unname';

  // 1. ItemID2 CDN direct mapping
  if (itemIdStr) pushUnique(cdnMap.get(itemIdStr));

  // 2. ff-item.netlify.app primary icon CDN (ShahGCreator)
  if (itemIdStr) pushUnique(`${SHAH_ICON_BASE}${itemIdStr}.png`);

  // 3. ff-resources 300x300 PNG list
  if (hasRealIcon && pngsSet.has(`${icon}.png`)) {
    pushUnique(`${FF_PNG_BASE}${icon}.png`);
  }

  // 4. Direct png / OBB sprite fallbacks when icon key exists
  if (hasRealIcon) {
    pushUnique(`${FF_PNG_BASE}${icon}.png`);
    pushUnique(`${OBB_SPRITE_BASE}${icon}.png`);
  }

  return urls;
}

export function searchFfItems(
  catalog: CatalogCache,
  rawQuery: string,
  limit = 60
): FfSearchResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { score: number; item: FfSearchResult }[] = [];

  for (const raw of catalog.items) {
    const itemID = raw.itemID != null ? String(raw.itemID) : '';
    const name = (raw.description || '').trim();
    const subtitle = (raw.description2 || '').trim();
    const icon = (raw.icon || '').trim();
    const itemType = (raw.itemType || '').trim();
    const collectionType = (raw.collectionType || '').trim();
    const haystack = `${name} ${subtitle} ${itemID} ${icon} ${itemType} ${collectionType}`.toLowerCase();

    let matchesAll = true;
    for (const tk of tokens) {
      if (!haystack.includes(tk)) {
        matchesAll = false;
        break;
      }
    }
    if (!matchesAll) continue;

    // Skip blank unnamed entries unless user searched explicitly by itemID
    if (!name && (!itemID || !itemID.toLowerCase().includes(q))) continue;

    const candidateUrls = resolveItemId2OnlyUrls(raw, catalog.cdnMap, catalog.pngsSet);
    if (candidateUrls.length === 0) continue;

    let score = 0;
    const lowerName = name.toLowerCase();
    if (lowerName === q || itemID.toLowerCase() === q) score += 100;
    else if (lowerName.startsWith(q)) score += 60;
    else if (lowerName.includes(q)) score += 40;
    if (catalog.cdnMap.has(itemID)) score += 15;
    if (icon && catalog.pngsSet.has(`${icon}.png`)) score += 10;

    scored.push({
      score,
      item: {
        itemID,
        name: name || icon || itemID,
        subtitle,
        itemType,
        rarity: raw.Rare || 'NONE',
        icon,
        candidateUrls,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.item);
}

export function getAllHeadpicAvatars(catalog: CatalogCache): FfSearchResult[] {
  const results: FfSearchResult[] = [];
  const seenIds = new Set<string>();

  for (const raw of catalog.items) {
    const itemType = (raw.itemType || '').trim().toUpperCase();
    const collectionType = (raw.collectionType || '').trim().toUpperCase();
    if (itemType !== 'COLLECTION' || collectionType !== 'HEADPIC') continue;

    const itemID = raw.itemID != null ? String(raw.itemID).trim() : '';
    if (!itemID || seenIds.has(itemID)) continue;
    seenIds.add(itemID);

    const icon = (raw.icon || '').trim();
    const hasRealIcon = Boolean(icon && icon.toLowerCase() !== 'unname');
    if (!hasRealIcon && !catalog.cdnMap.has(itemID)) continue;

    const candidateUrls = resolveItemId2OnlyUrls(raw, catalog.cdnMap, catalog.pngsSet);
    if (candidateUrls.length === 0) continue;

    const name = (raw.description || '').trim() || `Avatar ${itemID}`;
    const subtitle = (raw.description2 || '').trim();

    results.push({
      itemID,
      name,
      subtitle,
      itemType,
      rarity: raw.Rare || 'NONE',
      icon,
      candidateUrls,
    });
  }

  return results;
}

export function buildExternalItemSearchUrls(query: string) {
  const encoded = encodeURIComponent(query.trim()).replace(/%20/g, '+');
  const suffix = encoded ? `?q=${encoded}` : '';
  return {
    itemId2Url: `https://0xme.github.io/ItemID2/${suffix}`,
    ffItemUrl: `https://ff-item.netlify.app/${suffix}`,
  };
}
