// netlify/edge-functions/protect-private.js
// Server-side cryptographic gate for /private/* on Netlify Edge.
// Unauthenticated requests NEVER receive protected admin HTML or JS files.

const SESSION_COOKIE_NAME = 'eduHome_session';

// Minimal assets required to display /private/login.html safely
function isPublicLoginAsset(pathname) {
  const norm = pathname.toLowerCase().replace(/\/+$/, '');
  if (
    norm === '/private/login.html' ||
    norm === '/private/login' ||
    norm === '/private/access_denied.html' ||
    norm === '/private/access_denied' ||
    norm === '/private/js/config.js'
  ) {
    return true;
  }
  // Allow CSS stylesheets only (never JS/HTML/SQL/JSON data)
  if (norm.startsWith('/private/css/') && norm.endsWith('.css')) {
    return true;
  }
  return false;
}

function isNonHtmlAsset(pathname) {
  return /\.(js|mjs|cjs|json|sql|csv|bak|map|txt)$/i.test(pathname);
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function base64UrlToUint8Array(b64url) {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function verifySignedToken(token, secret) {
  if (!token || !secret || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const sigBytes = base64UrlToUint8Array(sigB64);
    const validSig = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(payloadB64));
    if (!validSig) return false;

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(payloadJson);
    if (!payload || payload.role !== 'faculty_admin') return false;
    if (!payload.expiresAt || Date.now() > Number(payload.expiresAt)) return false;

    return true;
  } catch {
    return false;
  }
}

function getSecret() {
  if (typeof Netlify !== 'undefined' && Netlify.env && typeof Netlify.env.get === 'function') {
    return Netlify.env.get('SESSION_SECRET') || '';
  }
  if (typeof process !== 'undefined' && process.env) {
    return process.env.SESSION_SECRET || '';
  }
  return '';
}

export default async function protectPrivate(request, context) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  // Always allow login page & minimal public login assets
  if (isPublicLoginAsset(pathname)) {
    return context.next();
  }

  // Block SQL / backup files inside /private even if authenticated
  if (/\.(sql|bak|diff)$/i.test(pathname)) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }

  const secret = getSecret();
  const cookies = parseCookies(request.headers.get('cookie') || '');
  const token = cookies[SESSION_COOKIE_NAME] || '';

  const isAuthorized = await verifySignedToken(token, secret);
  if (isAuthorized) {
    return context.next();
  }

  // Reject JS/JSON/data requests cleanly with 401; redirect HTML navigation to login
  if (isNonHtmlAsset(pathname)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const loginUrl = new URL('/private/login.html?reason=auth_required', url.origin);
  return Response.redirect(loginUrl.toString(), 302);
}

export const config = {
  path: '/private/*',
};
