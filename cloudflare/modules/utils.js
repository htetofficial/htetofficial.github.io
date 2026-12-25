/**
 * Htet Official Worker — Core Utilities, CORS, Response Builders & Encoding Helpers
 */

export const ALLOWED_ORIGINS = new Set([
  'https://htet.uk',
  'https://official.htet.uk',
  'https://me.htet.uk',
  'https://web.htetofficial.workers.dev',
  'https://htetofficial.github.io',
  'https://htetofficialgithubio.vercel.app'
]);

export const enc = new TextEncoder();
export const dec = new TextDecoder();

export function isOriginAllowed(origin) {
  return !!origin && (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
}

export function checkCsrf(request, url) {
  if ((request.headers.get('Sec-Fetch-Site') || '').toLowerCase() === 'cross-site') return 'Blocked cross-site request';
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin && !isOriginAllowed(origin)) return 'Untrusted request origin';
  if (request.headers.get('X-Requested-With') !== 'HtetStudio') return 'Missing X-Requested-With header';
  return null;
}

export function corsHeaders(req) {
  const origin = req?.headers?.get('Origin') || '';
  const h = {
    Vary: 'Origin, Cookie, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Studio-StepUp'
  };
  if (isOriginAllowed(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Credentials'] = 'true';
  }
  return h;
}

export function jsonRes(data, status, req, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
      'CDN-Cache-Control': 'no-store',
      'Cloudflare-CDN-Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      ...corsHeaders(req),
      ...extra
    }
  });
}

export async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export async function readBoundedJson(req, maxBytes = 8192) {
  const contentLen = Number(req.headers.get('Content-Length') || 0);
  if (contentLen > maxBytes) return { tooLarge: true, data: null };
  try {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > maxBytes) return { tooLarge: true, data: null };
    return { tooLarge: false, data: safeJson(dec.decode(buf)) };
  } catch {
    return { tooLarge: false, data: null };
  }
}

export function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export function timingSafeEq(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export function toHex(b) {
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

export function fromHex(h) {
  const o = new Uint8Array(h.length / 2);
  for (let i = 0; i < o.length; i++) o[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return o;
}

export function toB64u(b) {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromB64u(s) {
  const b = atob((s + (s.length % 4 === 0 ? '' : '='.repeat(4 - s.length % 4))).replace(/-/g, '+').replace(/_/g, '/'));
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
}

export function escapeHtml(s) {
  return s ? String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}

export function escapeAttr(s) {
  return s ? String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}
