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

    // Deduplicate identical tokens
    const seenTokens = new Set();
    const uniqueTargets = targets.filter((t) => {
      if (seenTokens.has(t.token)) return false;
      seenTokens.add(t.token);
      return true;
    });

    if (uniqueTargets.length === 0) {
      res.status(200).json({ ok: true, configured: true, sentCount: 0, totalDevices: 0 });
      return;
    }

    let sentCount = 0;
    let failedCount = 0;
    const staleDeletes = [];
    const BATCH_SIZE = 15;

    for (let i = 0; i < uniqueTargets.length; i += BATCH_SIZE) {
      const batch = uniqueTargets.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map((t) =>
          sendFcmSingle(sa.projectId, accessToken, t, {
            title,
            body: messageBody,
            imageUrl,
            url: typeof body.url === 'string' && body.url ? body.url : `/${t.org}`,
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

    res.status(200).json({
      ok: true,
      configured: true,
      sentCount,
      failedCount,
      cleanedCount: staleDeletes.length,
      totalDevices: uniqueTargets.length,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err?.message || 'Failed to dispatch FCM push notifications.',
    });
  }
}
