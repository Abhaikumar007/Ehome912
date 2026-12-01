const { verifyToken, jsonResponse } = require('./_auth');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {});
  }

  const authHeader = event.headers.authorization || event.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const auth = verifyToken(token);

  if (!auth.valid) {
    return jsonResponse(401, { ok: false, error: 'Unauthorized: ' + auth.reason });
  }

  const sheetsUrl = process.env.SHEETS_API_URL || '';
  const sheetsSecret = process.env.SHEETS_SECRET || '';
  if (!sheetsUrl) {
    return jsonResponse(500, { ok: false, error: 'SHEETS_API_URL is not configured' });
  }

  try {
    if (event.httpMethod === 'GET') {
      const action = (event.queryStringParameters && event.queryStringParameters.action) || 'ping';
      const targetUrl = `${sheetsUrl}?action=${encodeURIComponent(action)}&token=${encodeURIComponent(sheetsSecret)}`;
      const res = await fetch(targetUrl);
      const text = await res.text();
      return {
        statusCode: res.status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: text,
      };
    }

    if (event.httpMethod === 'POST') {
      const payload = JSON.parse(event.body || '{}');
      payload.token = sheetsSecret;
      const res = await fetch(sheetsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      return {
        statusCode: res.status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: text,
      };
    }

    return jsonResponse(405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return jsonResponse(502, { ok: false, error: 'Sheets proxy error: ' + err.message });
  }
};
