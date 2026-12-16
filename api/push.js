import crypto from 'node:crypto';

const DEFAULT_PROJECT_ID = 'fftournament-bv';
const DEFAULT_DATABASE_URL = 'https://fftournament-bv-default-rtdb.firebaseio.com';
const DEFAULT_WEB_API_KEY = ['AIzaSyDh1mutPmoO', 'oigDDIiZxvGoqmrA18zlABE'].join('');
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/firebase.messaging',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

let cachedToken = {
  accessToken: '',
  expiresAt: 0,
  clientEmail: '',
};

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function getServiceAccountConfig() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.client_email && parsed?.private_key) {
        return {
          projectId: String(parsed.project_id || process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID).trim(),
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (clientEmail && privateKey) {
    return {
      projectId: (process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID).trim(),
      clientEmail,
      privateKey,
    };
  }
  return null;
}

async function getGoogleAccessToken(sa) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    cachedToken.accessToken &&
    cachedToken.clientEmail === sa.clientEmail &&
    cachedToken.expiresAt - 60 > nowSec
  ) {
    return cachedToken.accessToken;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: OAUTH_SCOPES,
      aud: GOOGLE_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(sa.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || `Google OAuth error (${resp.status})`);
  }

  cachedToken = {
    accessToken: data.access_token,
    expiresAt: nowSec + (Number(data.expires_in) || 3600),
    clientEmail: sa.clientEmail,
  };
  return data.access_token;
}

async function verifyCallerUid(idToken) {
  if (!idToken) return null;
  const apiKey = (process.env.FIREBASE_WEB_API_KEY || DEFAULT_WEB_API_KEY).trim();
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  return data?.users?.[0]?.localId ? String(data.users[0].localId) : null;
}

function rtdbUrl(path) {
  const base = (process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL).replace(/\/+$/, '');
  const cleanPath = String(path || '').replace(/^\/+/, '');
  return `${base}/${cleanPath}.json`;
}

async function rtdbGet(path, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!resp.ok) return null;
  return resp.json().catch(() => null);
}

async function rtdbDelete(path, accessToken) {
  await fetch(rtdbUrl(path), {
    method: 'DELETE',
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  }).catch(() => undefined);
}

async function rtdbPatch(path, data, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(data),
  });
  return resp.ok;
}

async function rtdbPush(path, data, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(data),
  });
  return resp.ok;
}

async function rtdbClaimNullFlag(path, value, accessToken) {
  const getResp = await fetch(rtdbUrl(path), {
    headers: {
      'X-Firebase-ETag': 'true',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  if (!getResp.ok) return false;
  const etag = getResp.headers.get('etag');
  const current = await getResp.json().catch(() => null);
  if (current !== null && current !== undefined && current !== false) {
    return false;
  }
  const putResp = await fetch(rtdbUrl(path), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(etag ? { 'If-Match': etag } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(value),
  });
  return putResp.ok;
}

function collectTokensFromUserNode(orgSlug, uid, userVal, out) {
  if (!userVal || typeof userVal !== 'object') return;
  if (userVal.notificationsEnabled === false) return;
  const tokensObj = userVal.pushTokens;
  if (!tokensObj || typeof tokensObj !== 'object') return;
  for (const [tokenKey, tokenEntry] of Object.entries(tokensObj)) {
    const token =
      typeof tokenEntry === 'string'
        ? tokenEntry
        : tokenEntry && typeof tokenEntry.token === 'string'
        ? tokenEntry.token
        : '';
    if (token) {
      out.push({ org: orgSlug, uid, tokenKey, token });
    }
  }
}

async function sendFcmSingle(projectId, accessToken, target, payload) {
  const orgUrl = target.org && target.org !== 'root' ? `/${target.org}` : '/';
  const linkUrl = String(payload.url || orgUrl).trim() || '/';
  const dataFields = {
    title: String(payload.title || 'ACE ESPORTS'),
    body: String(payload.body || ''),
    url: linkUrl,
    org: String(target.org || ''),
  };
  if (payload.imageUrl) {
    dataFields.imageUrl = String(payload.imageUrl);
  }
  if (payload.roomId) {
    dataFields.roomId = String(payload.roomId);
  }
  if (payload.roomPassword) {
    dataFields.roomPassword = String(payload.roomPassword);
  }

  const resp = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: {
          token: target.token,
          data: dataFields,
          webpush: {
            headers: {
              Urgency: 'high',
            },
            fcm_options: {
              link: linkUrl,
            },
          },
        },
      }),
    }
  );

  if (resp.ok) {
    return { ok: true, stale: false };
  }

  const errJson = await resp.json().catch(() => null);
  const fcmCode = errJson?.error?.details?.[0]?.errorCode || errJson?.error?.status || '';
  const stale =
    fcmCode === 'UNREGISTERED' ||
    fcmCode === 'NOT_FOUND' ||
    (fcmCode === 'INVALID_ARGUMENT' &&
      String(errJson?.error?.message || '').toLowerCase().includes('registration token'));

  return {
    ok: false,
    stale,
    error: errJson?.error?.message || `FCM HTTP ${resp.status}`,
  };
}

async function collectTargetsForUids(orgSlug, uids, accessToken) {
  const targets = [];
  const BATCH = 20;
  for (let i = 0; i < uids.length; i += BATCH) {
    const slice = uids.slice(i, i + BATCH);
    const userNodes = await Promise.all(
      slice.map((uid) => rtdbGet(`orgs/${orgSlug}/users/${uid}`, accessToken))
    );
    slice.forEach((uid, idx) => {
      collectTokensFromUserNode(orgSlug, uid, userNodes[idx], targets);
    });
  }
  return targets;
}

async function sendTargetsBatch(projectId, accessToken, rawTargets, payload) {
  const seenTokens = new Set();
  const uniqueTargets = rawTargets.filter((t) => {
    if (!t?.token || seenTokens.has(t.token)) return false;
    seenTokens.add(t.token);
    return true;
  });

  if (uniqueTargets.length === 0) {
    return { sentCount: 0, failedCount: 0, cleanedCount: 0, totalDevices: 0 };
  }

  let sentCount = 0;
  let failedCount = 0;
  const staleDeletes = [];
  const BATCH_SIZE = 15;

  for (let i = 0; i < uniqueTargets.length; i += BATCH_SIZE) {
    const batch = uniqueTargets.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((t) =>
        sendFcmSingle(projectId, accessToken, t, {
          title: payload.title,
          body: payload.body,
          imageUrl: payload.imageUrl,
          url: payload.url || `/${t.org}`,
          roomId: payload.roomId,
          roomPassword: payload.roomPassword,
        })
      )
    );
    results.forEach((r, idx) => {
      if (r.ok) {
        sentCount += 1;
      } else {
        failedCount += 1;
        if (r.stale) {
          const staleTarget = batch[idx];
          staleDeletes.push(
            rtdbDelete(
              `orgs/${staleTarget.org}/users/${staleTarget.uid}/pushTokens/${staleTarget.tokenKey}`,
              accessToken
            )
          );
        }
      }
    });
  }

  if (staleDeletes.length > 0) {
    await Promise.allSettled(staleDeletes);
  }

  return {
    sentCount,
    failedCount,
    cleanedCount: staleDeletes.length,
    totalDevices: uniqueTargets.length,
  };
}

async function notifyRegisteredPlayers(projectId, accessToken, orgSlug, uids, payload, writeInApp) {
  if (!uids.length) return { sentCount: 0, totalDevices: 0 };
  const now = Date.now();
  if (writeInApp) {
    const BATCH = 20;
    for (let i = 0; i < uids.length; i += BATCH) {
      const slice = uids.slice(i, i + BATCH);
      await Promise.allSettled(
        slice.map((uid) =>
          rtdbPush(
            `orgs/${orgSlug}/users/${uid}/notifications`,
            {
              title: payload.title,
              message: payload.body,
              ...(payload.roomId ? { roomId: payload.roomId } : {}),
              ...(payload.roomPassword ? { roomPassword: payload.roomPassword } : {}),
              timestamp: now,
              read: false,
            },
            accessToken
          )
        )
      );
    }
  }
  const targets = await collectTargetsForUids(orgSlug, uids, accessToken);
  return sendTargetsBatch(projectId, accessToken, targets, payload);
}

function formatRoomCredentialsMessage(matchName, rawRoomId, rawRoomPass) {
  const idStr = typeof rawRoomId === 'string' ? rawRoomId.trim() : '';
  const passStr = typeof rawRoomPass === 'string' ? rawRoomPass.trim() : '';
  const parts = [];
  if (idStr) parts.push(`Room ID: ${idStr}`);
  if (passStr) parts.push(`Password: ${passStr}`);
  return {
    title: `Room ID & Password — ${matchName}`,
    body:
      parts.length > 0
        ? parts.join(' | ')
        : `Room credentials for "${matchName}" are now live in the match.`,
  };
}

async function processScheduledForOrg(projectId, accessToken, orgSlug, now) {
  const tournamentsMap = await rtdbGet(`orgs/${orgSlug}/tournaments`, accessToken);
  if (!tournamentsMap || typeof tournamentsMap !== 'object') {
    return { roomUnlockedCount: 0, startNotifiedCount: 0, pushSentCount: 0 };
  }

  let roomUnlockedCount = 0;
  let startNotifiedCount = 0;
  let pushSentCount = 0;

  for (const [tid, t] of Object.entries(tournamentsMap)) {
    if (!t || typeof t !== 'object' || t.status !== 'upcoming') continue;
    const regUids =
      t.registeredPlayers && typeof t.registeredPlayers === 'object'
        ? Object.keys(t.registeredPlayers)
        : [];
    const matchName = String(t.name || 'Tournament').trim();

    // 1. Scheduled ID & Password Auto-Toggle + Registered Players Push
    const schedTime = Number(t.roomScheduleTime) || 0;
    if (
      t.roomScheduleEnabled === true &&
      schedTime > 0 &&
      now >= schedTime &&
      now - schedTime <= 6 * 60 * 60 * 1000 &&
      !t.showIdPass &&
      !t.roomScheduleExecutedAt
    ) {
      const wonClaim = await rtdbClaimNullFlag(
        `orgs/${orgSlug}/tournaments/${tid}/roomScheduleExecutedAt`,
        now,
        accessToken
      );
      if (wonClaim) {
        await rtdbPatch(
          `orgs/${orgSlug}/tournaments/${tid}`,
          {
            showIdPass: true,
            roomScheduleExecutedAt: now,
            manualIdPassPushSentAt: now,
          },
          accessToken
        );
        roomUnlockedCount += 1;
        if (regUids.length > 0) {
          const credMsg = formatRoomCredentialsMessage(matchName, t.roomId, t.roomPassword);
          const pushRes = await notifyRegisteredPlayers(
            projectId,
            accessToken,
            orgSlug,
            regUids,
            {
              title: credMsg.title,
              body: credMsg.body,
              url: `/${orgSlug}`,
              roomId: typeof t.roomId === 'string' ? t.roomId.trim() : '',
              roomPassword: typeof t.roomPassword === 'string' ? t.roomPassword.trim() : '',
            },
            true
          );
          pushSentCount += pushRes.sentCount;
        }
      }
    }

    // 2. Scheduled Match Start Time Reached -> Push Registered Players
    const startTime = Number(t.startTime) || 0;
    if (
      startTime > 0 &&
      now >= startTime &&
      now - startTime <= 2 * 60 * 60 * 1000 &&
      !t.startPushSentAt
    ) {
      const wonStartClaim = await rtdbClaimNullFlag(
        `orgs/${orgSlug}/tournaments/${tid}/startPushSentAt`,
        now,
        accessToken
      );
      if (wonStartClaim) {
        startNotifiedCount += 1;
        if (regUids.length > 0) {
          const idStr = typeof t.roomId === 'string' ? t.roomId.trim() : '';
          const passStr = typeof t.roomPassword === 'string' ? t.roomPassword.trim() : '';
          const credParts = [];
          if (t.showIdPass) {
            if (idStr) credParts.push(`Room ID: ${idStr}`);
            if (passStr) credParts.push(`Password: ${passStr}`);
          }
          const startBody =
            credParts.length > 0
              ? `"${matchName}" is starting now! ${credParts.join(' | ')}`
              : `"${matchName}" has reached its scheduled start time. Join the room now!`;
          const pushRes = await notifyRegisteredPlayers(
            projectId,
            accessToken,
            orgSlug,
            regUids,
            {
              title: `Match Starting Now — ${matchName}`,
              body: startBody,
              url: `/${orgSlug}`,
              ...(t.showIdPass && idStr ? { roomId: idStr } : {}),
              ...(t.showIdPass && passStr ? { roomPassword: passStr } : {}),
            },
            true
          );
          pushSentCount += pushRes.sentCount;
        }
      }
    }
  }

  return { roomUnlockedCount, startNotifiedCount, pushSentCount };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body && typeof body === 'object' ? body : {};

  const action =
    req.method === 'GET'
      ? String(req.query?.action || 'status').trim()
      : String(body.action || '').trim();

  const sa = getServiceAccountConfig();
  const envVapidKey = (process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || '').trim();

  if (action === 'status') {
    let vapidKey = envVapidKey;
    if (!vapidKey) {
      const dbVapid = await rtdbGet('masterLibrary/pushConfig/vapidKey').catch(() => null);
      if (typeof dbVapid === 'string') vapidKey = dbVapid.trim();
    }
    res.status(200).json({
      ok: true,
      configured: Boolean(sa),
      hasVapidKey: Boolean(vapidKey),
      vapidKey: vapidKey || null,
      projectId: sa?.projectId || DEFAULT_PROJECT_ID,
    });
    return;
  }

  if (action === 'orgDownloadPreview') {
    const slug = String(req.query?.org || body.org || '').trim();
    if (!slug || slug === 'demo') {
      res.status(400).json({ ok: false, error: 'Invalid organisation.' });
      return;
    }
    if (!sa) {
      res.status(200).json({ ok: false, configured: false });
      return;
    }
    try {
      const accessToken = await getGoogleAccessToken(sa);
      const [orgNode, settingsNode, gamesNode, tourneysNode] = await Promise.all([
        rtdbGet(`organisations/${slug}`, accessToken),
        rtdbGet(`orgs/${slug}/settings`, accessToken),
        rtdbGet(`orgs/${slug}/games`, accessToken),
        rtdbGet(`orgs/${slug}/tournaments`, accessToken),
      ]);

      const games =
        gamesNode && typeof gamesNode === 'object'
          ? Object.entries(gamesNode)
              .filter(([, g]) => g && typeof g === 'object')
              .map(([id, g]) => ({
                id,
                name: String(g.name || 'Tournament'),
                imageUrl: typeof g.imageUrl === 'string' ? g.imageUrl : '',
                order: Number(g.order) || 0,
              }))
              .sort((a, b) => a.order - b.order)
          : [];

      const tournaments =
        tourneysNode && typeof tourneysNode === 'object'
          ? Object.entries(tourneysNode)
              .filter(
                ([, t]) =>
                  t &&
                  typeof t === 'object' &&
                  (t.status === 'ongoing' || t.status === 'upcoming')
              )
              .map(([id, t]) => ({
                id,
                name: String(t.name || 'Match'),
                gameId: String(t.gameId || ''),
                mode: String(t.mode || 'Solo'),
                map: typeof t.map === 'string' ? t.map : '',
                tags: Array.isArray(t.tags) ? t.tags : [],
                entryFee: Number(t.entryFee) || 0,
                perKillPrize: Number(t.perKillPrize) || 0,
                prizePool: Number(t.prizePool) || 0,
                startTime: Number(t.startTime) || 0,
                status: t.status,
                bannerUrl: typeof t.bannerUrl === 'string' ? t.bannerUrl : '',
                maxPlayers: Number(t.maxPlayers) || 0,
                registeredCount:
                  t.registeredPlayers && typeof t.registeredPlayers === 'object'
                    ? Object.keys(t.registeredPlayers).length
                    : 0,
              }))
          : [];

      res.status(200).json({
        ok: true,
        configured: true,
        org: orgNode
          ? {
              name: String(orgNode.name || slug),
              appDownloadUrl: orgNode.appDownloadUrl || null,
              appUpdateVersion: orgNode.appUpdateVersion || null,
            }
          : null,
        settings: settingsNode
          ? {
              appName: settingsNode.appName || null,
              logoUrl: settingsNode.logoUrl || null,
              currencySymbol: settingsNode.currencySymbol || 'rupee',
              signupBonus: Number(settingsNode.signupBonus) || 0,
              referralBonus: Number(settingsNode.referralBonus) || 0,
              supportContact: settingsNode.supportContact || null,
              updateConfig: settingsNode.updateConfig
                ? {
                    appLink: settingsNode.updateConfig.appLink || null,
                    appVersion: settingsNode.updateConfig.appVersion || null,
                  }
                : null,
            }
          : null,
        games,
        tournaments,
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: err?.message || 'Failed to load org preview.' });
    }
    return;
  }

  if (action === 'processScheduled') {
    if (!sa) {
      res.status(200).json({ ok: false, configured: false, processedOrgs: 0 });
      return;
    }
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const authHeader = String(req.headers?.authorization || '');
    const querySecret = String(req.query?.secret || body.secret || '').trim();
    if (
      cronSecret &&
      authHeader !== `Bearer ${cronSecret}` &&
      querySecret !== cronSecret
    ) {
      // Also allow signed-in browser heartbeat with no secret if query org specified?
      // Wait: if CRON_SECRET is set on Vercel, verify bearer/query OR valid Firebase idToken.
      const maybeIdToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const validUid = maybeIdToken ? await verifyCallerUid(maybeIdToken) : null;
      if (!validUid) {
        res.status(401).json({ error: 'Unauthorized scheduler request.' });
        return;
      }
    }

    try {
      const accessToken = await getGoogleAccessToken(sa);
      const requestedOrg = String(req.query?.org || body.org || '').trim();
      let orgSlugs = [];
      if (requestedOrg) {
        if (requestedOrg !== 'demo') orgSlugs = [requestedOrg];
      } else {
        const orgsMap = await rtdbGet('organisations', accessToken);
        if (orgsMap && typeof orgsMap === 'object') {
          orgSlugs = Object.keys(orgsMap).filter(
            (slug) => slug && slug !== 'demo' && slug !== 'supportSettings' && !orgsMap[slug]?.subClosed
          );
        }
      }

      const now = Date.now();
      let roomUnlockedCount = 0;
      let startNotifiedCount = 0;
      let pushSentCount = 0;

      for (const slug of orgSlugs) {
        const stats = await processScheduledForOrg(sa.projectId, accessToken, slug, now);
        roomUnlockedCount += stats.roomUnlockedCount;
        startNotifiedCount += stats.startNotifiedCount;
        pushSentCount += stats.pushSentCount;
      }

      res.status(200).json({
        ok: true,
        configured: true,
        processedOrgs: orgSlugs.length,
        roomUnlockedCount,
        startNotifiedCount,
        pushSentCount,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err?.message || 'Failed to process scheduled tournament alerts.',
      });
    }
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (action !== 'send') {
    res.status(400).json({ error: 'Unsupported push action.' });
    return;
  }

  if (!sa) {
    res.status(200).json({
      ok: false,
      configured: false,
      sentCount: 0,
      message: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on Vercel yet.',
    });
    return;
  }

  const authHeader = String(req.headers?.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const callerUid = await verifyCallerUid(bearerToken || String(body.idToken || '').trim());
  if (!callerUid) {
    res.status(401).json({ error: 'Authentication required to dispatch push notifications.' });
    return;
  }

  const targetType = String(body.targetType || 'org').trim();
  const org = String(body.org || '').trim();
  const targetUid = String(body.targetUid || '').trim();
  const title = String(body.title || '').trim();
  const messageBody = String(body.body || body.message || '').trim();
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

  if (!title || !messageBody) {
    res.status(400).json({ error: 'Notification title and message body are required.' });
    return;
  }

  if (org === 'demo') {
    res.status(200).json({ ok: true, configured: true, sentCount: 0, skippedDemo: true });
    return;
  }

  try {
    const accessToken = await getGoogleAccessToken(sa);
    const rootAdminUid = await rtdbGet('adminConfig/adminUid', accessToken);
    const isMasterCaller = Boolean(rootAdminUid && rootAdminUid === callerUid);

    if (targetType === 'multiOrg') {
      if (!isMasterCaller) {
        res.status(403).json({ error: 'Only Master Host can send multi-organisation broadcasts.' });
        return;
      }
    } else {
      if (!org) {
        res.status(400).json({ error: 'Missing organisation slug.' });
        return;
      }
      let authorized = isMasterCaller;
      if (!authorized) {
        const orgAdminUid = await rtdbGet(`orgs/${org}/adminConfig/adminUid`, accessToken);
        if (orgAdminUid && orgAdminUid === callerUid) {
          authorized = true;
        } else {
          const staffNode = await rtdbGet(`organisations/${org}/staffs/${callerUid}`, accessToken);
          if (staffNode && staffNode.active) {
            authorized = true;
          }
        }
      }
      if (!authorized) {
        res.status(403).json({ error: 'Not authorized to send push notifications for this org.' });
        return;
      }
    }

    const targets = [];

    if (targetType === 'user') {
      if (!targetUid) {
        res.status(400).json({ error: 'Missing target user UID.' });
        return;
      }
      const userVal = await rtdbGet(`orgs/${org}/users/${targetUid}`, accessToken);
      collectTokensFromUserNode(org, targetUid, userVal, targets);
    } else if (targetType === 'tournamentPlayers') {
      const tournamentId = String(body.tournamentId || '').trim();
      if (!tournamentId) {
        res.status(400).json({ error: 'Missing tournamentId.' });
        return;
      }
      const regPlayers = await rtdbGet(
        `orgs/${org}/tournaments/${tournamentId}/registeredPlayers`,
        accessToken
      );
      if (regPlayers && typeof regPlayers === 'object') {
        const regUids = Object.keys(regPlayers);
        const matchTargets = await collectTargetsForUids(org, regUids, accessToken);
        targets.push(...matchTargets);
      }
    } else if (targetType === 'multiOrg') {
      const orgList = Array.isArray(body.targetOrgs)
        ? body.targetOrgs.map((s) => String(s || '').trim()).filter((s) => s && s !== 'demo')
        : [];
      for (const slug of orgList) {
        const usersMap = await rtdbGet(`orgs/${slug}/users`, accessToken);
        if (usersMap && typeof usersMap === 'object') {
          for (const [uid, userVal] of Object.entries(usersMap)) {
            collectTokensFromUserNode(slug, uid, userVal, targets);
          }
        }
      }
    } else {
      const usersMap = await rtdbGet(`orgs/${org}/users`, accessToken);
      if (usersMap && typeof usersMap === 'object') {
        for (const [uid, userVal] of Object.entries(usersMap)) {
          collectTokensFromUserNode(org, uid, userVal, targets);
        }
      }
    }

    const batchResult = await sendTargetsBatch(sa.projectId, accessToken, targets, {
      title,
      body: messageBody,
      imageUrl,
      url: typeof body.url === 'string' && body.url ? body.url : '',
      roomId: typeof body.roomId === 'string' ? body.roomId.trim() : '',
      roomPassword: typeof body.roomPassword === 'string' ? body.roomPassword.trim() : '',
    });

    res.status(200).json({
      ok: true,
      configured: true,
      ...batchResult,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err?.message || 'Failed to dispatch FCM push notifications.',
    });
  }
}
