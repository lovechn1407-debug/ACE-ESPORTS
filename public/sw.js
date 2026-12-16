// Persistent Media Service Worker for instant image & UI asset loading across refreshes and back navigation.
const MEDIA_CACHE = 'ace-esports-media-v1';
const IMAGE_EXT_REGEX = /\.(?:png|jpe?g|webp|gif|svg|avif|ico|woff2?|ttf)(?:\?.*)?$/i;

const CORE_LOCAL_ASSETS = [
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(MEDIA_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_LOCAL_ASSETS.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined)
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('ace-esports-media-') && key !== MEDIA_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

function isMediaRequest(request, url) {
  if (request.method !== 'GET') return false;
  if (request.destination === 'image' || request.destination === 'font') return true;
  if (url.origin === self.location.origin) {
    if (
      url.pathname.startsWith('/api/img') ||
      url.pathname.startsWith('/images/') ||
      url.pathname.startsWith('/buttons/') ||
      url.pathname.startsWith('/voucher_img/') ||
      url.pathname.startsWith('/fonts/')
    ) {
      return true;
    }
    if (url.pathname.startsWith('/assets/') && IMAGE_EXT_REGEX.test(url.pathname)) {
      return true;
    }
  }
  return IMAGE_EXT_REGEX.test(url.pathname);
}

function isCacheableResponse(resp) {
  if (!resp) return false;
  if (resp.type === 'opaque') return true;
  if (!resp.ok) return false;
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) return false;
  return true;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (!isMediaRequest(request, url)) return;

  const isExplicitRetry = url.searchParams.has('_retry');

  event.respondWith(
    caches.open(MEDIA_CACHE).then(async (cache) => {
      const cached = !isExplicitRetry ? await cache.match(request) : null;
      if (cached && isCacheableResponse(cached)) {
        // Stale-while-revalidate in background for non-immutable remote URLs
        if (url.origin !== self.location.origin || url.pathname.startsWith('/api/img')) {
          event.waitUntil(
            fetch(request)
              .then((fresh) => {
                if (isCacheableResponse(fresh)) {
                  return cache.put(request, fresh.clone());
                }
                return undefined;
              })
              .catch(() => undefined)
          );
        }
        return cached;
      }

      try {
        const networkResp = await fetch(request);
        if (isCacheableResponse(networkResp)) {
          cache.put(request, networkResp.clone()).catch(() => undefined);
        }
        return networkResp;
      } catch (err) {
        if (cached) return cached;
        throw err;
      }
    })
  );
});

function parseRoomCredsFromBody(bodyText) {
  if (!bodyText || typeof bodyText !== 'string') return { roomId: '', roomPassword: '' };
  const idMatch = bodyText.match(/Room ID:\s*([^|\n\r]+)/i);
  const passMatch = bodyText.match(/Password:\s*([^|\n\r]+)/i);
  return {
    roomId: idMatch && idMatch[1] ? idMatch[1].trim() : '',
    roomPassword: passMatch && passMatch[1] ? passMatch[1].trim() : '',
  };
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    const rawText = event.data ? event.data.text() : '';
    payload = { notification: { title: 'ACE ESPORTS', body: rawText } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = String(notif.title || data.title || 'ACE ESPORTS').trim();
  const body = String(notif.body || data.body || data.message || '').trim();
  const icon = String(notif.icon || data.icon || '/icons/icon-192.png');
  const badge = String(data.badge || '/icons/icon-192.png');
  const image = notif.image || data.imageUrl || data.image || undefined;
  const targetUrl = String(data.url || data.link || payload?.fcmOptions?.link || '/');
  const tag = String(data.tag || (data.org ? `ace-esports-${data.org}` : 'ace-esports-alert'));
  const parsedCreds = parseRoomCredsFromBody(body);
  const roomId = String(data.roomId || parsedCreds.roomId || '').trim();
  const roomPassword = String(data.roomPassword || parsedCreds.roomPassword || '').trim();

  const actions = [];
  if (roomId) {
    actions.push({ action: 'copy_id', title: 'Copy ID' });
  }
  if (roomPassword) {
    actions.push({ action: 'copy_pass', title: 'Copy Pass' });
  }

  const options = {
    body,
    icon,
    badge,
    tag,
    renotify: true,
    data: {
      url: targetUrl,
      org: data.org || '',
      roomId,
      roomPassword,
    },
  };
  if (actions.length > 0) {
    options.actions = actions.slice(0, 2);
  }
  if (image) {
    options.image = image;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification?.data || {};
  const rawUrl = notifData.url || '/';
  const clickedAction = String(event.action || '');
  const roomId = String(notifData.roomId || '').trim();
  const roomPassword = String(notifData.roomPassword || '').trim();

  let copyLabel = '';
  let copyValue = '';
  if (clickedAction === 'copy_id' && roomId) {
    copyLabel = 'Room ID';
    copyValue = roomId;
  } else if (clickedAction === 'copy_pass' && roomPassword) {
    copyLabel = 'Password';
    copyValue = roomPassword;
  }

  let targetUrlObj;
  try {
    targetUrlObj = new URL(rawUrl, self.location.origin);
  } catch {
    targetUrlObj = new URL('/', self.location.origin);
  }

  const baseTargetUrl = targetUrlObj.toString();
  if (copyValue) {
    targetUrlObj.searchParams.set('pushCopyLabel', copyLabel);
    targetUrlObj.searchParams.set('pushCopyVal', copyValue);
  }
  const openUrl = targetUrlObj.toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const targetPathname = new URL(baseTargetUrl).pathname;
      const matchingClient = windowClients.find((c) => {
        if (!c.url || !c.url.startsWith(self.location.origin)) return false;
        try {
          return new URL(c.url).pathname === targetPathname;
        } catch {
          return false;
        }
      });
      const reusableClient =
        matchingClient ||
        windowClients.find((c) => c.url && c.url.startsWith(self.location.origin));

      if (reusableClient && typeof reusableClient.focus === 'function') {
        const navPromise =
          !matchingClient && typeof reusableClient.navigate === 'function'
            ? reusableClient.navigate(openUrl).catch(() => reusableClient)
            : Promise.resolve(reusableClient);
        return navPromise.then((client) =>
          (client || reusableClient).focus().then((focusedClient) => {
            if (focusedClient && typeof focusedClient.postMessage === 'function') {
              focusedClient.postMessage({
                type: 'ACE_PUSH_CLICK',
                url: baseTargetUrl,
                action: clickedAction,
                copyLabel,
                copyValue,
                roomId,
                roomPassword,
              });
            }
            return focusedClient;
          })
        );
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(openUrl);
      }
      return undefined;
    })
  );
});
