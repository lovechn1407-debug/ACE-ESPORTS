import crypto from 'node:crypto';

const TEXTBEE_SEND_SMS_URL = 'https://api.textbee.dev/api/v1/gateway/send-sms';
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_DAILY_OTPS_PER_USER = 5;

function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

function isValidE164(phone) {
  return /^\+[1-9]\d{9,14}$/.test(phone);
}

function getSigningSecret(apiKey) {
  const custom = (process.env.OTP_SIGNING_SECRET || process.env.OTP_SECRET || '').trim();
  if (custom) return custom;
  return crypto.createHash('sha256').update(`ace-otp:${apiKey}`).digest('hex');
}

function signPayload(secret, payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function getTodayDateKey() {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function verifyCooldownToken(secret, token, uid) {
  if (!token || typeof token !== 'string') {
    return { lastSentAt: 0, count: 0, dateKey: getTodayDateKey() };
  }
  const parts = token.split('.');
  if (parts.length !== 4) {
    return { lastSentAt: 0, count: 0, dateKey: getTodayDateKey() };
  }
  const [dateKey, lastSentStr, countStr, sig] = parts;
  const payload = `${uid}|${dateKey}|${lastSentStr}|${countStr}`;
  const expected = signPayload(secret, payload);
  if (!safeEqualHex(sig, expected)) {
    return { lastSentAt: 0, count: 0, dateKey: getTodayDateKey() };
  }
  const today = getTodayDateKey();
  if (dateKey !== today) {
    return { lastSentAt: 0, count: 0, dateKey: today };
  }
  return {
    dateKey,
    lastSentAt: Number(lastSentStr) || 0,
    count: Number(countStr) || 0,
  };
}

function createCooldownToken(secret, uid, count) {
  const now = Date.now();
  const dateKey = getTodayDateKey();
  const payload = `${uid}|${dateKey}|${now}|${count}`;
  const sig = signPayload(secret, payload);
  return `${dateKey}.${now}.${count}.${sig}`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
  }
  body = body && typeof body === 'object' ? body : {};

  const action = String(body.action || '').trim();
  const apiKey = (process.env.TEXTBEE_API_KEY || '').trim();
  const deviceId = (process.env.TEXTBEE_DEVICE_ID || '').trim();
  const rawSimSlot = process.env.TEXTBEE_SIM_SLOT;
  const parsedSimSlot =
    rawSimSlot !== undefined && rawSimSlot !== '' && !Number.isNaN(Number(rawSimSlot))
      ? Number(rawSimSlot)
      : undefined;

  if (action === 'status') {
    res.status(200).json({
      ok: true,
      configured: Boolean(apiKey),
      hasDeviceId: Boolean(deviceId),
      simSlotConfigured: parsedSimSlot !== undefined,
    });
    return;
  }

  if (!apiKey) {
    res.status(503).json({
      error:
        'TextBee SMS gateway is not configured on the server yet. Add TEXTBEE_API_KEY in Vercel environment variables.',
    });
    return;
  }

  const secret = getSigningSecret(apiKey);
  const uid = String(body.uid || '').trim();
  const org = String(body.org || 'default').trim() || 'default';
  const normalizedPhone = normalizePhone(String(body.phone || ''));

  if (!uid) {
    res.status(400).json({ error: 'Missing user identifier.' });
    return;
  }

  if (!isValidE164(normalizedPhone)) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number or include country code.' });
    return;
  }

  if (action === 'send') {
    const prevRate = verifyCooldownToken(secret, body.cooldownToken, uid);
    const elapsedMs = Date.now() - prevRate.lastSentAt;

    if (prevRate.lastSentAt > 0 && elapsedMs < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another OTP.`,
        retryAfterSeconds: waitSec,
      });
      return;
    }

    if (prevRate.count >= MAX_DAILY_OTPS_PER_USER) {
      res.status(429).json({
        error: 'Daily OTP limit reached for your account. Please try again tomorrow.',
      });
      return;
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const expiresAt = Date.now() + OTP_TTL_MS;
    const challengePayload = `${uid}|${normalizedPhone}|${otpCode}|${expiresAt}|${org}`;
    const challengeSig = signPayload(secret, challengePayload);
    const challengeToken = `${expiresAt}.${challengeSig}`;

    const orgLabel = String(body.orgName || 'Ace Esports').trim().slice(0, 40) || 'Ace Esports';
    const message = `${otpCode} is your verification OTP for ${orgLabel}. Valid for 5 minutes. Do not share this code with anyone.`;

    const smsPayload = {
      recipients: [normalizedPhone],
      message,
      ...(deviceId ? { deviceId } : {}),
      ...(parsedSimSlot !== undefined ? { simSlotIndex: parsedSimSlot } : {}),
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      let textbeeResp;
      try {
        textbeeResp = await fetch(TEXTBEE_SEND_SMS_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
          },
          body: JSON.stringify(smsPayload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      const respText = await textbeeResp.text();
      let respJson = null;
      try {
        respJson = respText ? JSON.parse(respText) : null;
      } catch {
        respJson = null;
      }

      if (!textbeeResp.ok) {
        const msg =
          respJson?.message ||
          respJson?.error ||
          `TextBee gateway rejected request (${textbeeResp.status}).`;
        res.status(502).json({ error: msg });
        return;
      }

      const nextCooldownToken = createCooldownToken(secret, uid, prevRate.count + 1);
      res.status(200).json({
        ok: true,
        phone: normalizedPhone,
        challengeToken,
        cooldownToken: nextCooldownToken,
        expiresAt,
        cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      });
      return;
    } catch (err) {
      res.status(502).json({
        error:
          err?.name === 'AbortError'
            ? 'TextBee SMS gateway timed out. Check if your Android phone is online.'
            : err?.message || 'Failed to contact TextBee SMS gateway.',
      });
      return;
    }
  }

  if (action === 'verify') {
    const otpInput = String(body.otp || '').replace(/\D/g, '');
    const challengeToken = String(body.challengeToken || '');

    if (otpInput.length !== 6) {
      res.status(400).json({ error: 'Enter the 6-digit OTP code.' });
      return;
    }

    const tokenParts = challengeToken.split('.');
    if (tokenParts.length !== 2) {
      res.status(400).json({ error: 'OTP session expired or invalid. Please request a new OTP.' });
      return;
    }

    const [expiresAtStr, sigHex] = tokenParts;
    const expiresAt = Number(expiresAtStr);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
      return;
    }

    const expectedPayload = `${uid}|${normalizedPhone}|${otpInput}|${expiresAt}|${org}`;
    const expectedSig = signPayload(secret, expectedPayload);

    if (!safeEqualHex(sigHex, expectedSig)) {
      res.status(400).json({ error: 'Incorrect OTP. Please check the SMS and try again.' });
      return;
    }

    res.status(200).json({
      ok: true,
      verified: true,
      phone: normalizedPhone,
    });
    return;
  }

  res.status(400).json({ error: 'Unsupported OTP action.' });
}
