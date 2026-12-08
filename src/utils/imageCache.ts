// Centralized Image Acceleration, Memory Pinning & Auto-Retry Resilience

const PROXY_HOSTS = [
  'i.ibb.co',
  'ibb.co',
  'raw.githubusercontent.com',
  '0xme.github.io',
  'cdn.jsdelivr.net',
  'telecomtalk.info',
  'pwebassets.paytm.com',
  'ui-avatars.com',
  'placehold.co',
];

const CORE_UI_IMAGES = [
  '/images/profile_card_bg.webp',
  '/images/leaderboard_list_item_bg.webp',
  '/images/list_item_bg.webp',
  '/images/banned_list_item_bg.webp',
  '/images/match_history_item_bg.webp',
  '/images/match_results_item_bg.webp',
  '/images/podium_bg_pink.webp',
  '/images/podium_bg_blue.webp',
  '/images/podium_bg_silver.webp',
  '/images/rank_first.webp',
  '/images/rank_second.webp',
  '/images/rank_third.webp',
  '/images/results_btn_bg.webp',
  '/buttons/FF_UI_HurricaneB_Button01.webp',
  '/buttons/FF_UI_HurricaneB_Button02.webp',
  '/buttons/FF_UI_HurricaneB_Team_Button01.webp',
  '/buttons/UI_btn_GemConfirm.webp',
];

const MAX_PINNED_IMAGES = 240;
const pinnedImageMap = new Map<string, HTMLImageElement>();
const inflightPreloads = new Map<string, Promise<void>>();

let proxySupportState: 'unknown' | 'supported' | 'unsupported' = 'unknown';
let proxyProbeStarted = false;
let resilienceInstalled = false;

export function makeSvgPlaceholder(label = 'Match', width = 400, height = 225): string {
  const safeLabel = (label || 'IMG').replace(/[<>&"']/g, '').slice(0, 24);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="system-ui,sans-serif" font-size="16" font-weight="700">${safeLabel}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function isProxyEndpointLikelyAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  if (proxySupportState === 'supported') return true;
  if (proxySupportState === 'unsupported') return false;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return false;
  }
  return true;
}

function probeProxySupportOnce() {
  if (proxyProbeStarted || typeof window === 'undefined') return;
  proxyProbeStarted = true;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    proxySupportState = 'unsupported';
    return;
  }
  const probeUrl = '/api/img?url=' + encodeURIComponent('https://ui-avatars.com/api/?name=A&size=16');
  fetch(probeUrl, { method: 'HEAD' })
    .then((resp) => {
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      proxySupportState = resp.ok && ct.startsWith('image/') ? 'supported' : 'unsupported';
    })
    .catch(() => {
      proxySupportState = 'unsupported';
    });
}

export function isProxiedUrl(src: string): boolean {
  return Boolean(src && (src.startsWith('/api/img?') || src.includes('/api/img?url=')));
}

export function getDirectImageUrl(src: string): string {
  if (!src) return '';
  if (!isProxiedUrl(src)) return src;
  try {
    const qIndex = src.indexOf('url=');
    if (qIndex === -1) return src;
    const rawParam = src.slice(qIndex + 4).split('&')[0];
    return decodeURIComponent(rawParam);
  } catch {
    return src;
  }
}

function shouldProxyHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return PROXY_HOSTS.some((h) => lower === h || lower.endsWith(`.${h}`));
}

/**
 * Resolves dead placeholder hosts into instant inline SVGs and routes external CDN
 * images through Vercel's Edge CDN proxy when available, with automatic fallback.
 */
export function resolveFastImageUrl(rawUrl?: string | null, fallbackLabel?: string): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';

  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('/')) {
    return url;
  }

  // Upgrade unreliable via.placeholder.com links cleanly
  if (url.includes('via.placeholder.com')) {
    return makeSvgPlaceholder(fallbackLabel || 'Esports');
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return url;
    if (isProxyEndpointLikelyAvailable() && shouldProxyHost(parsed.hostname)) {
      return `/api/img?url=${encodeURIComponent(url)}`;
    }
    return url;
  } catch {
    return url;
  }
}

function keepPinnedImage(key: string, img: HTMLImageElement) {
  if (pinnedImageMap.has(key)) {
    pinnedImageMap.delete(key);
  }
  pinnedImageMap.set(key, img);
  while (pinnedImageMap.size > MAX_PINNED_IMAGES) {
    const oldestKey = pinnedImageMap.keys().next().value;
    if (oldestKey) pinnedImageMap.delete(oldestKey);
    else break;
  }
}

export function preloadImage(rawUrl?: string | null): Promise<void> {
  const raw = (rawUrl || '').trim();
  if (!raw || raw.startsWith('data:') || typeof window === 'undefined') {
    return Promise.resolve();
  }

  const resolved = resolveFastImageUrl(raw);
  if (pinnedImageMap.has(resolved) || pinnedImageMap.has(raw)) {
    return Promise.resolve();
  }

  const existing = inflightPreloads.get(resolved);
  if (existing) return existing;

  const p = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';

    let triedDirect = resolved === raw;
    const finish = () => {
      inflightPreloads.delete(resolved);
      resolve();
    };

    img.onload = () => {
      keepPinnedImage(resolved, img);
      keepPinnedImage(raw, img);
      finish();
    };
    img.onerror = () => {
      if (!triedDirect) {
        triedDirect = true;
        img.src = raw;
        return;
      }
      finish();
    };
    img.src = resolved;
  });

  inflightPreloads.set(resolved, p);
  return p;
}

export function preloadImages(urls: Array<string | null | undefined>): void {
  const unique = Array.from(new Set(urls.filter((u): u is string => Boolean(u && u.trim()))));
  unique.slice(0, 40).forEach((u) => {
    void preloadImage(u);
  });
}

function upgradeExternalImgAttributes(img: HTMLImageElement) {
  if (!img) return;
  if (!img.getAttribute('decoding')) {
    img.decoding = 'async';
  }
  if (!img.getAttribute('referrerpolicy')) {
    img.referrerPolicy = 'no-referrer';
  }
  const attrSrc = img.getAttribute('src') || '';
  if (!attrSrc) return;

  // Automatically swap slow direct URLs to fast Edge proxy when not already attempted
  if (
    !img.dataset.noRetry &&
    attrSrc.startsWith('http') &&
    img.dataset.ffLastRawSrc !== attrSrc
  ) {
    delete img.dataset.ffRetryCount;
    delete img.dataset.ffExhausted;
    img.dataset.ffLastRawSrc = attrSrc;
    img.dataset.ffOriginalSrc = attrSrc;
    const fast = resolveFastImageUrl(attrSrc);
    if (fast && fast !== attrSrc) {
      img.src = fast;
    }
  }
}

/**
 * Installs app-wide image hardening:
 * - Auto-applies no-referrer & async decoding
 * - Preloads core UI WebP textures so navigation never flashes/vanishes
 * - Retries failed <img> elements automatically (falling back between CDN proxy and direct source)
 */
export function installGlobalImageResilience(): void {
  if (resilienceInstalled || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  resilienceInstalled = true;

  probeProxySupportOnce();

  // Warm core static textures cleanly once idle
  const warmCore = () => preloadImages(CORE_UI_IMAGES);
  const idleCb = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (typeof idleCb === 'function') {
    idleCb(warmCore);
  } else {
    globalThis.setTimeout(warmCore, 150);
  }

  // Apply resilience attributes to initial and dynamically mounted <img> tags
  const scanImages = (root: ParentNode) => {
    const imgs = root.querySelectorAll?.('img');
    imgs?.forEach((node) => upgradeExternalImgAttributes(node as HTMLImageElement));
  };

  if (document.body) {
    scanImages(document.body);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.target instanceof HTMLImageElement) {
          upgradeExternalImgAttributes(m.target);
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((node) => {
            if (node instanceof HTMLImageElement) {
              upgradeExternalImgAttributes(node);
            } else if (node instanceof Element) {
              scanImages(node);
            }
          });
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }

  // Capture-phase retry handler for any flaky image load across the whole portal
  window.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      if (target.dataset.noRetry === 'true') return;

      const currentSrc = target.currentSrc || target.getAttribute('src') || '';
      if (!currentSrc || currentSrc.startsWith('data:') || currentSrc.startsWith('blob:')) return;

      const retries = Number(target.dataset.ffRetryCount || '0');
      const originalSrc = target.dataset.ffOriginalSrc || getDirectImageUrl(currentSrc);

      if (retries >= 3) {
        target.dataset.ffExhausted = '1';
        return;
      }

      // Prevent component onError fallbacks from prematurely hiding during automatic recovery
      if (retries === 0) {
        event.stopImmediatePropagation();
      }

      const nextRetry = retries + 1;
      target.dataset.ffRetryCount = String(nextRetry);
      const delayMs = nextRetry === 1 ? 250 : nextRetry === 2 ? 1000 : 2200;

      window.setTimeout(() => {
        if (!target.isConnected) return;
        target.referrerPolicy = 'no-referrer';
        if (isProxiedUrl(currentSrc) && nextRetry === 1) {
          // Instant fallback to direct upstream URL if proxy failed/404'd
          target.src = originalSrc;
          return;
        }
        const base = nextRetry === 1 && isProxyEndpointLikelyAvailable()
          ? `/api/img?url=${encodeURIComponent(originalSrc)}`
          : originalSrc;
        const sep = base.includes('?') ? '&' : '?';
        target.src = `${base}${sep}_retry=${nextRetry}`;
      }, delayMs);
    },
    true
  );

  // When load succeeds, pin decoded image in RAM so tab back navigation is instant
  window.addEventListener(
    'load',
    (event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement && target.src && !target.src.startsWith('data:')) {
        delete target.dataset.ffExhausted;
        keepPinnedImage(target.src, target);
      }
    },
    true
  );
}
