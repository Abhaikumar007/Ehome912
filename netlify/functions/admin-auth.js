const { signPayload, verifyToken, safeEqual, jsonResponse } = require('./_auth');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {});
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

  if (action === 'verify') {
    const res = verifyToken(body.token);
    if (!res.valid) {
      return jsonResponse(401, { ok: false, valid: false, reason: res.reason });
    }
    return jsonResponse(200, {
      ok: true,
      valid: true,
      role: res.payload.role,
      expiresAt: res.payload.expiresAt,
    });
  }

  if (action === 'login') {
    const adminPin = process.env.ADMIN_PIN || '';
    const sessionSecret = process.env.SESSION_SECRET || '';

    if (!adminPin || !sessionSecret) {
      return jsonResponse(500, { ok: false, error: 'Server auth environment variables not configured' });
    }

    const enteredPin = String(body.pin || '').trim();
    if (!enteredPin || !safeEqual(enteredPin, adminPin)) {
      return jsonResponse(401, { ok: false, error: 'Invalid PIN' });
    }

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
    return jsonResponse(200, {
      ok: true,
      authenticated: true,
      role: 'faculty_admin',
      createdAt: now,
      expiresAt,
      remember,
      token,
    });
  }

  return jsonResponse(400, { ok: false, error: 'Unknown action' });
};
