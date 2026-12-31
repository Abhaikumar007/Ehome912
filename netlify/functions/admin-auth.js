const {
  SESSION_COOKIE_NAME,
  signPayload,
  verifyToken,
  safeEqual,
  parseCookies,
  buildSessionCookie,
  buildClearSessionCookie,
  jsonResponse,
  emptyResponse,
} = require('./_auth');

// Basic in-memory per-IP brute-force protection (use Netlify Blobs/Redis for cross-instance persistence)
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const attemptStore = new Map();

function getClientIp(event) {
  const headers = event.headers || {};
  const forwarded = headers['x-nf-client-connection-ip'] || headers['x-forwarded-for'] || '';
  return String(forwarded).split(',')[0].trim() || 'unknown';
}

function checkIpLimit(ip) {
  const now = Date.now();
  const rec = attemptStore.get(ip);
  if (!rec) return { allowed: true };
  if (rec.lockedUntil && now < rec.lockedUntil) {
    return { allowed: false, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (now - rec.lastAttempt > LOCKOUT_MS) {
    attemptStore.delete(ip);
    return { allowed: true };
  }
  return { allowed: true };
}

function recordFailure(ip) {
  const now = Date.now();
  const rec = attemptStore.get(ip) || { count: 0, lastAttempt: now, lockedUntil: 0 };
  rec.count += 1;
  rec.lastAttempt = now;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.lockedUntil = now + LOCKOUT_MS;
  }
  attemptStore.set(ip, rec);
}

function resetFailure(ip) {
  attemptStore.delete(ip);
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return emptyResponse(204);
  }

  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON' });
  }

  const action = body.action || 'login';

  if (action === 'logout') {
    return jsonResponse(
      200,
      { ok: true, loggedOut: true },
      { 'Set-Cookie': buildClearSessionCookie() }
    );
  }

  if (action === 'verify') {
    const cookies = parseCookies(event.headers && (event.headers.cookie || event.headers.Cookie));
    const tokenToVerify = body.token || cookies[SESSION_COOKIE_NAME] || '';
    const res = verifyToken(tokenToVerify);
    if (!res.valid) {
      return jsonResponse(
        401,
        { ok: false, valid: false, reason: res.reason },
        { 'Set-Cookie': buildClearSessionCookie() }
      );
    }
    const remainingSec = Math.max(60, Math.floor((res.payload.expiresAt - Date.now()) / 1000));
    return jsonResponse(
      200,
      {
        ok: true,
        valid: true,
        role: res.payload.role,
        expiresAt: res.payload.expiresAt,
      },
      { 'Set-Cookie': buildSessionCookie(tokenToVerify, remainingSec) }
    );
  }

  if (action === 'login') {
    const ip = getClientIp(event);
    const limit = checkIpLimit(ip);
    if (!limit.allowed) {
      return jsonResponse(429, {
        ok: false,
        error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.`,
      });
    }

    const adminPin = process.env.ADMIN_PIN || '';
    const sessionSecret = process.env.SESSION_SECRET || '';

    if (!adminPin || !sessionSecret) {
      return jsonResponse(500, { ok: false, error: 'Server auth environment variables not configured' });
    }

    const enteredPin = String(body.pin || '').trim();
    if (!enteredPin || !safeEqual(enteredPin, adminPin)) {
      recordFailure(ip);
      return jsonResponse(401, { ok: false, error: 'Invalid PIN' });
    }

    resetFailure(ip);
    const remember = Boolean(body.remember);
    const now = Date.now();
    const durationMs = remember ? 60 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const expiresAt = now + durationMs;

    const payload = {
      role: 'faculty_admin',
      createdAt: now,
      expiresAt,
      remember,
    };

    const token = signPayload(payload, sessionSecret);
    return jsonResponse(
      200,
      {
        ok: true,
        authenticated: true,
        role: 'faculty_admin',
        createdAt: now,
        expiresAt,
        remember,
        token,
      },
      { 'Set-Cookie': buildSessionCookie(token, Math.floor(durationMs / 1000)) }
    );
  }

  return jsonResponse(400, { ok: false, error: 'Unknown action' });
};
