import crypto from 'node:crypto';

const DEFAULT_PROJECT_ID = 'fftournament-bv';
const DEFAULT_DATABASE_URL = 'https://fftournament-bv-default-rtdb.firebaseio.com';
const DEFAULT_WEB_API_KEY = ['AIzaSyDh1mutPmoO', 'oigDDIiZxvGoqmrA18zlABE'].join('');
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CASHFREE_API_VERSION = '2023-08-01';
const MIN_DEPOSIT_AMOUNT = 10;
const MAX_DEPOSIT_AMOUNT = 1999;

const OAUTH_SCOPES = [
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

function getCashfreeConfig() {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const rawEnv = (process.env.CASHFREE_ENV || 'sandbox').trim().toLowerCase();
  const env = rawEnv === 'production' || rawEnv === 'prod' || rawEnv === 'live' ? 'production' : 'sandbox';
  const baseUrl =
    env === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  return { appId, secretKey, env, baseUrl, configured: Boolean(appId && secretKey) };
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
  const assertion = `${signingInput}.${base64UrlEncode(signer.sign(sa.privateKey))}`;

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

async function verifyCallerUser(idToken) {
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
  const u = data?.users?.[0];
  return u?.localId ? { uid: String(u.localId), email: String(u.email || '') } : null;
}

function rtdbUrl(path) {
  const base = (process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL).replace(/\/+$/, '');
  return `${base}/${String(path || '').replace(/^\/+/, '')}.json`;
}

async function rtdbGet(path, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!resp.ok) return null;
  return resp.json().catch(() => null);
}

async function rtdbPut(path, value, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(value),
  });
  return resp.ok;
}

async function rtdbPatch(path, value, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(value),
  });
  return resp.ok;
}

async function rtdbPush(path, value, accessToken) {
  const resp = await fetch(rtdbUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(value),
  });
  if (!resp.ok) return null;
  const json = await resp.json().catch(() => null);
  return json?.name || null;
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

async function rtdbIncrement(path, delta, accessToken, initialValue = 0) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const getResp = await fetch(rtdbUrl(path), {
      headers: {
        'X-Firebase-ETag': 'true',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (!getResp.ok) throw new Error('Failed to read database counter.');
    const etag = getResp.headers.get('etag');
    const raw = await getResp.json().catch(() => null);
    const current = raw === null || raw === undefined ? initialValue : Number(raw) || 0;
    const next = current + delta;
    const putResp = await fetch(rtdbUrl(path), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(etag ? { 'If-Match': etag } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(next),
    });
    if (putResp.ok) return next;
    if (putResp.status !== 412) throw new Error('Database increment failed.');
  }
  throw new Error('Could not complete atomic balance update. Please retry.');
}

function getTodayDateKey() {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function sanitizeOrgSlugForOrder(raw) {
  return String(raw || 'org')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 18) || 'org';
}

function normalizeTenDigitPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return '9999999999';
}

function verifyCashfreeWebhookSignature(signatureHeader, timestampHeader, rawBody, secretKey) {
  if (!signatureHeader || !timestampHeader || !rawBody || !secretKey) return false;
  try {
    const computed = crypto
      .createHmac('sha256', secretKey)
      .update(`${timestampHeader}${rawBody}`)
      .digest('base64');
    const a = Buffer.from(computed);
    const b = Buffer.from(signatureHeader);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function readRawRequestBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length > 0) return Buffer.concat(chunks).toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return '';
}

async function fetchCashfreeOrder(cf, orderId) {
  const resp = await fetch(`${cf.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      'x-client-id': cf.appId,
      'x-client-secret': cf.secretKey,
      'x-api-version': CASHFREE_API_VERSION,
    },
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(data?.message || `Cashfree order lookup failed (${resp.status})`);
  }
  return data;
}

async function fetchCashfreePayments(cf, orderId) {
  const resp = await fetch(`${cf.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
    method: 'GET',
    headers: {
      'x-client-id': cf.appId,
      'x-client-secret': cf.secretKey,
      'x-api-version': CASHFREE_API_VERSION,
    },
  });
  if (!resp.ok) return [];
  const data = await resp.json().catch(() => null);
  return Array.isArray(data) ? data : [];
}

async function creditPaidOrder(accessToken, orgSlug, orderId, cfOrder, cfPayment) {
  const orderPath = `orgs/${orgSlug}/cashfreeOrders/${orderId}`;
  const orderRecord = await rtdbGet(orderPath, accessToken);
  if (!orderRecord) {
    return { credited: false, invoice: null };
  }

  const now = Date.now();
  const amount = Number(orderRecord.amount) || Number(cfOrder?.order_amount) || 0;
  const uid = String(orderRecord.userId || '').trim();
  const paymentId = String(cfPayment?.cf_payment_id || orderRecord.paymentId || '').trim();
  const paymentGroup = String(cfPayment?.payment_group || orderRecord.paymentGroup || 'UPI/Card').trim();
  const dateKey = String(orderRecord.dateKey || getTodayDateKey());

  // Atomic idempotency claim so webhook + verifyOrder never double-credit
  const wonCreditClaim = await rtdbClaimNullFlag(`${orderPath}/creditedAt`, now, accessToken);
  if (!wonCreditClaim) {
    const refreshed = await rtdbGet(orderPath, accessToken);
    return { credited: false, alreadyCredited: true, invoice: refreshed || orderRecord };
  }

  const newBalance = await rtdbIncrement(
    `orgs/${orgSlug}/users/${uid}/balance`,
    amount,
    accessToken,
    0
  );

  await rtdbPush(
    `orgs/${orgSlug}/deposits`,
    {
      userId: uid,
      userEmail: orderRecord.userEmail || '',
      userName: orderRecord.userName || 'Player',
      amount,
      paymentMethod: 'Cashfree Gateway',
      upiId: 'CASHFREE_GATEWAY',
      utr: orderId,
      gatewayOrderId: orderId,
      gatewayPaymentId: paymentId || null,
      feeAbsorbed: true,
      autoApproved: true,
      status: 'approved',
      timestamp: now,
      approvedAt: now,
    },
    accessToken
  );

  await rtdbPush(
    `orgs/${orgSlug}/transactions/${uid}`,
    {
      type: 'cashfree_deposit',
      amount,
      balanceAfter: newBalance,
      orderId,
      paymentId: paymentId || null,
      paymentGroup,
      description: `Cashfree Deposit (${orderId})`,
      timestamp: now,
    },
    accessToken
  );

  await rtdbIncrement(`orgs/${orgSlug}/cashfreeDaily/${dateKey}/totalAmount`, amount, accessToken, 0);
  await rtdbIncrement(`orgs/${orgSlug}/cashfreeDaily/${dateKey}/orderCount`, 1, accessToken, 0);
  await rtdbPatch(
    `orgs/${orgSlug}/cashfreeDaily/${dateKey}`,
    {
      orgSlug,
      dateKey,
      updatedAt: now,
    },
    accessToken
  );

  const patchData = {
    status: 'PAID',
    paidAt: now,
    creditedAt: now,
    paymentId: paymentId || null,
    paymentGroup,
    balanceAfter: newBalance,
  };
  await rtdbPatch(orderPath, patchData, accessToken);

  return {
    credited: true,
    invoice: {
      ...orderRecord,
      ...patchData,
    },
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const cf = getCashfreeConfig();
  const sa = getServiceAccountConfig();
  const queryAction = String(req.query?.action || '').trim();

  if (req.method === 'GET' && (!queryAction || queryAction === 'status')) {
    res.status(200).json({
      ok: true,
      configured: cf.configured,
      env: cf.env,
      firebaseConfigured: Boolean(sa),
      minAmount: MIN_DEPOSIT_AMOUNT,
      maxAmount: MAX_DEPOSIT_AMOUNT,
    });
    return;
  }

  // Webhook must verify raw body before parsing JSON
  if (req.method === 'POST' && queryAction === 'webhook') {
    if (!cf.configured || !sa) {
      res.status(503).json({ ok: false, error: 'Cashfree or Firebase server env not configured.' });
      return;
    }

    const rawBody = await readRawRequestBody(req);
    const sig = String(req.headers['x-webhook-signature'] || '');
    const ts = String(req.headers['x-webhook-timestamp'] || '');

    if (!verifyCashfreeWebhookSignature(sig, ts, rawBody, cf.secretKey)) {
      res.status(401).json({ ok: false, error: 'Invalid Cashfree webhook signature.' });
      return;
    }

    let event = null;
    try {
      event = JSON.parse(rawBody);
    } catch {
      res.status(400).json({ ok: false, error: 'Malformed webhook payload.' });
      return;
    }

    const eventType = String(event?.type || '').trim();
    const orderId = String(event?.data?.order?.order_id || '').trim();
    if (!orderId) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    try {
      const accessToken = await getGoogleAccessToken(sa);
      const cfOrder = await fetchCashfreeOrder(cf, orderId);
      const orgSlug =
        String(cfOrder?.order_tags?.org || event?.data?.order?.order_tags?.org || '').trim();
      if (!orgSlug) {
        res.status(200).json({ ok: true, ignored: 'missing_org' });
        return;
      }

      if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' || cfOrder?.order_status === 'PAID') {
        const cfPayment = event?.data?.payment || null;
        await creditPaidOrder(accessToken, orgSlug, orderId, cfOrder, cfPayment);
      } else if (
        eventType === 'PAYMENT_FAILED_WEBHOOK' ||
        eventType === 'PAYMENT_USER_DROPPED_WEBHOOK'
      ) {
        await rtdbPatch(
          `orgs/${orgSlug}/cashfreeOrders/${orderId}`,
          {
            status: eventType === 'PAYMENT_FAILED_WEBHOOK' ? 'FAILED' : 'DROPPED',
            updatedAt: Date.now(),
          },
          accessToken
        );
      }
      res.status(200).json({ ok: true });
    } catch (err) {
      res.status(502).json({ ok: false, error: err?.message || 'Webhook processing failed.' });
    }
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body && typeof body === 'object' ? body : {};
  const action = String(body.action || queryAction || '').trim();

  if (action === 'status') {
    res.status(200).json({
      ok: true,
      configured: cf.configured,
      env: cf.env,
      firebaseConfigured: Boolean(sa),
      minAmount: MIN_DEPOSIT_AMOUNT,
      maxAmount: MAX_DEPOSIT_AMOUNT,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!cf.configured) {
    res.status(503).json({
      ok: false,
      error: 'Cashfree gateway keys are not configured on Vercel yet.',
    });
    return;
  }
  if (!sa) {
    res.status(503).json({
      ok: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON is required for secure Cashfree auto-credit.',
    });
    return;
  }

  const authHeader = String(req.headers?.authorization || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const caller = await verifyCallerUser(idToken);
  if (!caller) {
    res.status(401).json({ ok: false, error: 'Please sign in again to continue payment.' });
    return;
  }

  const orgSlug = String(body.org || 'default').trim() || 'default';
  if (orgSlug === 'demo') {
    res.status(400).json({ ok: false, error: 'Cashfree live payments are disabled in Demo mode.' });
    return;
  }

  try {
    const accessToken = await getGoogleAccessToken(sa);

    if (action === 'createOrder') {
      const amount = Math.round(Number(body.amount));
      if (!Number.isFinite(amount) || amount < MIN_DEPOSIT_AMOUNT || amount > MAX_DEPOSIT_AMOUNT) {
        res.status(400).json({
          ok: false,
          error: `Deposit amount must be between ₹${MIN_DEPOSIT_AMOUNT} and ₹${MAX_DEPOSIT_AMOUNT}.`,
        });
        return;
      }

      const [orgNode, settingsNode, globalSupportNode, userNode] = await Promise.all([
        rtdbGet(`organisations/${orgSlug}`, accessToken),
        rtdbGet(`orgs/${orgSlug}/settings`, accessToken),
        rtdbGet('organisations/supportSettings', accessToken),
        rtdbGet(`orgs/${orgSlug}/users/${caller.uid}`, accessToken),
      ]);

      if (!orgNode || orgNode.subClosed) {
        res.status(403).json({ ok: false, error: 'This organisation portal is currently unavailable.' });
        return;
      }
      if (orgNode.masterCashfreeEnabled === false) {
        res.status(403).json({
          ok: false,
          error: 'Cashfree gateway has been disabled for this organisation by the platform host.',
        });
        return;
      }
      if (settingsNode?.paymentMode !== 'cashfree') {
        res.status(400).json({
          ok: false,
          error: 'This organisation is currently using Manual QR deposits.',
        });
        return;
      }
      if (userNode?.status === 'blocked') {
        res.status(403).json({ ok: false, error: 'Blocked accounts cannot add funds.' });
        return;
      }

      const orgDisplayName = String(settingsNode?.appName || orgNode?.name || orgSlug).trim();
      const orgPhone = normalizeTenDigitPhone(
        settingsNode?.supportContact ||
          globalSupportNode?.mobile ||
          globalSupportNode?.whatsapp ||
          '9999999999'
      );

      const orderNumber = await rtdbIncrement(
        `orgs/${orgSlug}/cashfreeOrderSeq`,
        1,
        accessToken,
        1000
      );
      const safeOrgForId = sanitizeOrgSlugForOrder(orgSlug);
      const orderId = `ace_${safeOrgForId}_${orderNumber}`;
      const customerName = String(userNode?.displayName || body.customerName || 'Player')
        .trim()
        .slice(0, 60);
      const customerEmail = String(userNode?.email || caller.email || `${caller.uid}@ace-esports.app`)
        .trim()
        .slice(0, 80);

      const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'ace-esp.vercel.app');
      const proto = host.startsWith('localhost') ? 'http' : 'https';
      const returnUrl = `${proto}://${host}/${encodeURIComponent(orgSlug)}?cf_order_id={order_id}`;
      const notifyUrl = `${proto}://${host}/api/cashfree?action=webhook`;

      const cfResp = await fetch(`${cf.baseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': cf.appId,
          'x-client-secret': cf.secretKey,
          'x-api-version': CASHFREE_API_VERSION,
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: amount,
          order_currency: 'INR',
          customer_details: {
            customer_id: caller.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'player',
            customer_name: customerName,
            customer_email: customerEmail,
            customer_phone: orgPhone,
          },
          order_meta: {
            return_url: returnUrl,
            notify_url: notifyUrl,
          },
          order_note: `${orgDisplayName} wallet recharge (fee absorbed)`,
          order_tags: {
            org: orgSlug,
            uid: caller.uid,
            order_number: String(orderNumber),
          },
        }),
      });

      const cfData = await cfResp.json().catch(() => null);
      if (!cfResp.ok || !cfData?.payment_session_id) {
        res.status(502).json({
          ok: false,
          error: cfData?.message || `Cashfree rejected order creation (${cfResp.status}).`,
        });
        return;
      }

      const now = Date.now();
      const dateKey = getTodayDateKey();
      const pendingOrder = {
        orderId,
        orderNumber,
        orgSlug,
        orgName: orgDisplayName,
        orgLogoUrl: String(settingsNode?.logoUrl || ''),
        orgPhone,
        userId: caller.uid,
        userName: customerName,
        userEmail: customerEmail,
        amount,
        coins: amount,
        currency: 'INR',
        feeAbsorbed: true,
        paymentMethod: 'Cashfree Gateway',
        status: 'PENDING',
        env: cf.env,
        dateKey,
        createdAt: now,
      };
      await rtdbPut(`orgs/${orgSlug}/cashfreeOrders/${orderId}`, pendingOrder, accessToken);

      res.status(200).json({
        ok: true,
        orderId,
        orderNumber,
        paymentSessionId: cfData.payment_session_id,
        env: cf.env,
        amount,
        customerPhone: orgPhone,
      });
      return;
    }

    if (action === 'verifyOrder') {
      const orderId = String(body.orderId || '').trim();
      if (!orderId) {
        res.status(400).json({ ok: false, error: 'Missing orderId.' });
        return;
      }

      const existingOrder = await rtdbGet(`orgs/${orgSlug}/cashfreeOrders/${orderId}`, accessToken);
      if (!existingOrder || existingOrder.userId !== caller.uid) {
        res.status(404).json({ ok: false, error: 'Payment order not found.' });
        return;
      }

      const cfOrder = await fetchCashfreeOrder(cf, orderId);
      const cfStatus = String(cfOrder?.order_status || 'PENDING').toUpperCase();

      if (cfStatus === 'PAID') {
        const payments = await fetchCashfreePayments(cf, orderId);
        const successPayment =
          payments.find((p) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS') ||
          payments[0] ||
          null;
        const result = await creditPaidOrder(accessToken, orgSlug, orderId, cfOrder, successPayment);
        res.status(200).json({
          ok: true,
          status: 'PAID',
          credited: result.credited,
          invoice: result.invoice,
        });
        return;
      }

      if (cfStatus === 'EXPIRED' || cfStatus === 'TERMINATED') {
        await rtdbPatch(
          `orgs/${orgSlug}/cashfreeOrders/${orderId}`,
          { status: cfStatus, updatedAt: Date.now() },
          accessToken
        );
      }

      res.status(200).json({
        ok: true,
        status: cfStatus,
        credited: false,
        invoice: existingOrder,
      });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unsupported Cashfree action.' });
  } catch (err) {
    res.status(502).json({ ok: false, error: err?.message || 'Cashfree server error.' });
  }
}
