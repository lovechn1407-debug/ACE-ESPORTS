// Vercel Serverless Image Proxy with Edge CDN Caching
// Accelerates slow/flaky third-party image hosts (e.g., i.ibb.co) via Vercel's global Edge CDN.

const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/i,
  /^\[?f[cd][0-9a-f]{2}:/i,
  /\.local$/i,
  /\.internal$/i,
];

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB safety cap

function isPublicImageTarget(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname;
    if (!host || BLOCKED_HOST_PATTERNS.some((rx) => rx.test(host))) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchUpstream(targetUrl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; EsportsImageProxy/1.0)',
        'Accept': 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/*,*/*;q=0.8',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUrl = Array.isArray(req.query?.url) ? req.query.url[0] : req.query?.url;
  const parsed = typeof rawUrl === 'string' ? isPublicImageTarget(rawUrl.trim()) : null;
  if (!parsed) {
    res.status(400).json({ error: 'Invalid or unsupported image URL' });
    return;
  }

  let upstreamResp = null;
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetchUpstream(parsed.toString(), attempt === 0 ? 10000 : 14000);
      if (resp.ok) {
        upstreamResp = resp;
        break;
      }
      if (resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429) {
        upstreamResp = resp;
        break;
      }
      lastError = new Error(`Upstream HTTP ${resp.status}`);
    } catch (err) {
      lastError = err;
    }
  }

  if (!upstreamResp || !upstreamResp.ok) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: lastError?.message || 'Upstream image fetch failed' });
    return;
  }

  const contentType = (upstreamResp.headers.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('image/') && !contentType.startsWith('application/octet-stream')) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(415).json({ error: 'Upstream resource is not an image' });
    return;
  }

  const contentLengthHeader = Number(upstreamResp.headers.get('content-length') || '0');
  if (contentLengthHeader > MAX_BYTES) {
    res.status(413).json({ error: 'Image exceeds maximum allowed size' });
    return;
  }

  const arrayBuffer = await upstreamResp.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_BYTES) {
    res.status(413).json({ error: 'Image exceeds maximum allowed size' });
    return;
  }

  const finalType = contentType.startsWith('image/') ? contentType : 'image/png';
  res.setHeader('Content-Type', finalType);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader(
    'Cache-Control',
    'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800'
  );
  res.setHeader(
    'CDN-Cache-Control',
    'public, s-maxage=2592000, stale-while-revalidate=604800'
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }

  res.status(200).send(Buffer.from(arrayBuffer));
}
