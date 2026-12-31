const { SESSION_COOKIE_NAME, verifyToken, parseCookies, jsonResponse, emptyResponse } = require('./_auth');

const ACTION_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return emptyResponse(204);
  }

  const headers = event.headers || {};
  const authHeader = headers.authorization || headers.Authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookies = parseCookies(headers.cookie || headers.Cookie);
  const token = bearerToken || cookies[SESSION_COOKIE_NAME] || '';
  const auth = verifyToken(token);

  if (!auth.valid) {
    return jsonResponse(401, { ok: false, error: 'Unauthorized' });
  }

  const sheetsUrl = process.env.SHEETS_API_URL || '';
  const sheetsSecret = process.env.SHEETS_SECRET || '';
  if (!sheetsUrl) {
    return jsonResponse(500, { ok: false, error: 'Sheets proxy is not configured' });
  }

  try {
    if (event.httpMethod === 'GET') {
      const action = (event.queryStringParameters && event.queryStringParameters.action) || 'ping';
      if (!ACTION_PATTERN.test(action)) {
        return jsonResponse(400, { ok: false, error: 'Invalid action' });
      }
      const targetUrl = `${sheetsUrl}?action=${encodeURIComponent(action)}&token=${encodeURIComponent(sheetsSecret)}`;
      const res = await fetch(targetUrl);
      const text = await res.text();
      return {
        statusCode: res.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
        body: text,
      };
    }

    if (event.httpMethod === 'POST') {
      let payload;
      try {
        payload = JSON.parse(event.body || '{}');
      } catch {
        return jsonResponse(400, { ok: false, error: 'Invalid JSON' });
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return jsonResponse(400, { ok: false, error: 'Invalid request body' });
      }
      if (payload.action && !ACTION_PATTERN.test(String(payload.action))) {
        return jsonResponse(400, { ok: false, error: 'Invalid action' });
      }
      payload.token = sheetsSecret;
      const res = await fetch(sheetsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      return {
        statusCode: res.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
        body: text,
      };
    }

    return jsonResponse(405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[sheets-proxy] Upstream error:', err);
    return jsonResponse(502, { ok: false, error: 'Upstream sheets service unavailable' });
  }
};
