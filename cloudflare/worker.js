/**
 * Htet Official — Edge & Single-Author Studio Backend Worker
 * Hosted on Cloudflare Workers with D1, KV, R2 (CDN_BUCKET), and Static Assets.
 */

const SECURITY_CSP = [
  "default-src 'self'",
  "script-src 'self' https://telegram.org 'wasm-unsafe-eval' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' https://fonts.gstatic.com data:",
  "connect-src 'self' https://htet.uk https://official.htet.uk https://me.htet.uk https://web.htetofficial.workers.dev https://app.htetofficial.workers.dev https://htetofficialgithubio.vercel.app https://api.mymemory.translated.net https://libretranslate.com https://translate.googleapis.com https://huggingface.co https://*.telegram.org",
  "media-src 'self' blob: https:",
  "frame-src 'self' https://www.youtube.com https://player.vimeo.com",
  "object-src 'self' blob:",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  "base-uri 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "form-action 'self'"
].join('; ');

const ALLOWED_ORIGINS = new Set([
  'https://htet.uk',
  'https://official.htet.uk',
  'https://me.htet.uk',
  'https://web.htetofficial.workers.dev',
  'https://htetofficial.github.io',
  'https://htetofficialgithubio.vercel.app'
]);

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const SESSION_TTL_SECONDS = 12 * 60 * 60;  // 12 hours
const RATE_LIMIT_MAX_FAILS = 5;
const RATE_LIMIT_LOCK_SECONDS = 15 * 60;   // 15 minutes

const enc = new TextEncoder();
const dec = new TextDecoder();

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Handle CORS Preflight for API routes
      if (request.method === 'OPTIONS' && path.startsWith('/api/')) {
        return handleOptions(request);
      }

      // Route Backend API Endpoints
      if (path.startsWith('/api/')) {
        return await handleApi(request, url, env, ctx);
      }

      // Stream Uploaded Studio Media (/media/* -> R2)
      if (path.startsWith('/media/') && env.CDN_BUCKET) {
        return await serveR2Media(request, url, env);
      }

      // Dynamic JSON Overlay (/data/{articles,posts,publications}.json)
      if (
        (path === '/data/articles.json' || path === '/data/posts.json' || path === '/data/publications.json') &&
        request.method === 'GET'
      ) {
        return await serveMergedDataJson(request, url, env);
      }

      // Dynamic Open Graph & Meta Rewrite for Article Sharing (Bots & Crawlers)
      if ((path === '/article.html' || path === '/article') && url.searchParams.has('id')) {
        const res = await handleArticlePage(request, url, env);
        if (res) return res;
      }

      // Cloudflare R2 Streaming for Heavy Downloads & Assets
      const r2Prefixes = ['/downloads/', '/assets/images/', '/Htet_Official_Research_Bundle.zip'];
      if (r2Prefixes.some(prefix => path.startsWith(prefix) || path === prefix) && env.CDN_BUCKET) {
        const r2Res = await serveR2Asset(request, url, env);
        if (r2Res) return r2Res;
      }

      // Studio Route Alias (/studio -> /studio.html)
      if (path === '/studio' || path === '/studio/') {
        const studioUrl = new URL('/studio.html', url);
        if (env.ASSETS) {
          const resp = await env.ASSETS.fetch(new Request(studioUrl, request));
          if (resp.ok) return decorateHtmlResponse(resp, url, true);
        }
      }

      // Default Static Asset Serving via Workers Assets (with GitHub Pages fallback for newly pushed assets)
      if (env.ASSETS) {
        const resp = await env.ASSETS.fetch(request);
        if (resp.ok) {
          return decorateAssetResponse(resp, url);
        }
        if (resp.status === 404 && request.method === 'GET' && !path.startsWith('/api/')) {
          try {
            const ghResp = await fetch(`https://htetofficial.github.io${path}${url.search}`);
            if (ghResp.ok) return decorateAssetResponse(ghResp, url);
          } catch {}
        }
        return resp;
      }

      return new Response('Not Found', { status: 404 });
    } catch (err) {
      console.error('Worker fatal error:', err);
      return jsonResponse({ error: 'Internal Server Error' }, 500, request);
    }
  }
};

/* ============================================================================
 * 1. API ROUTER & SECURITY MIDDLEWARE
 * ========================================================================== */

async function handleApi(request, url, env, ctx) {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/health' && method === 'GET') {
    let dbOk = false;
    if (env.DB) {
      try {
        await env.DB.prepare('SELECT 1').first();
        dbOk = true;
      } catch {}
    }
    return jsonResponse({
      ok: true,
      version: '3.1.0',
      domain: url.hostname,
      bindings: { db: dbOk, kv: Boolean(env.KV), r2: Boolean(env.CDN_BUCKET) },
      timestamp: new Date().toISOString()
    }, 200, request);
  }

  if (path === '/api/public/feed' && method === 'GET') {
    const feed = await getPublicFeed(env);
    return jsonResponse(feed, 200, request, { 'Cache-Control': 'no-store' });
  }

  if (path === '/api/analytics/visit' && method === 'POST') {
    const body = await readJsonSafe(request);
    if (body && body.path && env.DB) {
      const day = new Date().toISOString().slice(0, 10);
      const visitPath = String(body.path).slice(0, 160);
      const itemId = String(body.itemId || '').slice(0, 120);
      ctx.waitUntil(
        env.DB.prepare(
          `INSERT INTO analytics_daily (day, path, item_id, views) VALUES (?, ?, ?, 1)
           ON CONFLICT(day, path, item_id) DO UPDATE SET views = views + 1`
        ).bind(day, visitPath, itemId).run().catch(() => {})
      );
    }
    return jsonResponse({ ok: true }, 200, request);
  }

  // Enforce CSRF & Origin verification on all mutating /api/auth/* & /api/admin/* calls
  if (method !== 'GET' && method !== 'HEAD') {
    const csrfErr = verifyCsrfAndOrigin(request, url);
    if (csrfErr) {
      return jsonResponse({ error: csrfErr }, 403, request);
    }
  }

  // Auth Routes
  if (path === '/api/auth/session' && method === 'GET') {
    return await handleSessionStatus(request, url, env);
  }
  if (path === '/api/auth/login' && method === 'POST') {
    return await handlePasswordLogin(request, url, env);
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    return await handleLogout(request, url, env);
  }
  if (path === '/api/auth/passkey/login-options' && method === 'POST') {
    return await handlePasskeyLoginOptions(request, url, env);
  }
  if (path === '/api/auth/passkey/login-verify' && method === 'POST') {
    return await handlePasskeyLoginVerify(request, url, env);
  }

  // All remaining routes require authenticated single-owner session
  const session = await authenticateRequest(request, env);
  if (!session) {
    return jsonResponse({ error: 'Authentication required' }, 401, request);
  }

  if (path === '/api/auth/passkey/register-options' && method === 'POST') {
    return await handlePasskeyRegisterOptions(request, url, env);
  }
  if (path === '/api/auth/passkey/register-verify' && method === 'POST') {
    return await handlePasskeyRegisterVerify(request, url, env);
  }

  // Admin Content & Security Routes
  if (path === '/api/admin/items' && method === 'GET') {
    const data = await getAdminItems(env);
    return jsonResponse(data, 200, request);
  }

  if (path === '/api/admin/articles' && method === 'POST') {
    return await handleSaveContent(request, env, 'articles');
  }
  if (path.startsWith('/api/admin/articles/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/admin/articles/'.length));
    return await handleDeleteContent(request, env, 'articles', id);
  }

  if (path === '/api/admin/posts' && method === 'POST') {
    return await handleSaveContent(request, env, 'posts');
  }
  if (path.startsWith('/api/admin/posts/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/admin/posts/'.length));
    return await handleDeleteContent(request, env, 'posts', id);
  }

  if (path === '/api/admin/publications' && method === 'POST') {
    return await handleSaveContent(request, env, 'publications');
  }
  if (path.startsWith('/api/admin/publications/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/admin/publications/'.length));
    return await handleDeleteContent(request, env, 'publications', id);
  }

  if (path.startsWith('/api/admin/restore/') && method === 'POST') {
    const rest = path.slice('/api/admin/restore/'.length).split('/');
    if (rest.length === 2) {
      return await handleRestoreContent(request, env, rest[0], decodeURIComponent(rest[1]));
    }
  }

  if (path === '/api/admin/upload' && method === 'POST') {
    return await handleMediaUpload(request, url, env);
  }

  if (path === '/api/admin/passkeys' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, label, algorithm, sign_count, transports, created_at, last_used_at FROM passkeys ORDER BY created_at DESC'
    ).all();
    return jsonResponse({ passkeys: rows.results || [] }, 200, request);
  }
  if (path.startsWith('/api/admin/passkeys/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/admin/passkeys/'.length));
    await env.DB.prepare('DELETE FROM passkeys WHERE id = ?').bind(id).run();
    await logAudit(request, env, 'PASSKEY_DELETED', `Deleted passkey ${id}`);
    return jsonResponse({ ok: true, id }, 200, request);
  }

  if (path === '/api/admin/security/credentials' && method === 'POST') {
    return await handleUpdateCredentials(request, url, env);
  }
  if (path === '/api/admin/security/revoke-sessions' && method === 'POST') {
    return await handleRevokeSessions(request, url, env, session);
  }
  if (path === '/api/admin/security/audit' && method === 'GET') {
    const logs = await env.DB.prepare(
      'SELECT id, event, ip_hash, ua, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 60'
    ).all();
    const passkeys = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM passkeys').first();
    const sessionVersion = await getSessionVersion(env);
    return jsonResponse({
      logs: logs.results || [],
      passkeyCount: Number(passkeys?.cnt || 0),
      sessionVersion
    }, 200, request);
  }
  if (path === '/api/admin/analytics' && method === 'GET') {
    const daily = await env.DB.prepare(
      'SELECT day, SUM(views) AS views FROM analytics_daily GROUP BY day ORDER BY day DESC LIMIT 30'
    ).all();
    const top = await env.DB.prepare(
      'SELECT path, item_id, SUM(views) AS views FROM analytics_daily GROUP BY path, item_id ORDER BY views DESC LIMIT 15'
    ).all();
    const total = await env.DB.prepare('SELECT SUM(views) AS total FROM analytics_daily').first();
    return jsonResponse({
      totalViews: Number(total?.total || 0),
      daily: daily.results || [],
      top: top.results || []
    }, 200, request);
  }

  return jsonResponse({ error: 'Endpoint not found' }, 404, request);
}

/* ============================================================================
 * 2. AUTHENTICATION, RATE LIMITING, SESSION & CRYPTO
 * ========================================================================== */

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}

function verifyCsrfAndOrigin(request, url) {
  const secFetchSite = (request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    return 'Blocked cross-site request';
  }
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin && !isOriginAllowed(origin)) {
    return 'Untrusted request origin';
  }
  const reqWith = request.headers.get('X-Requested-With');
  if (reqWith !== 'HtetStudio') {
    return 'Missing X-Requested-With header';
  }
  return null;
}

async function getIpHash(request) {
  const ip = request.headers.get('CF-Connecting-IP') || '127.0.0.1';
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`htet-ip:${ip}`));
  return bytesToHex(new Uint8Array(digest)).slice(0, 16);
}

async function checkRateLimit(request, env) {
  if (!env.KV) return { locked: false, fails: 0, remaining: RATE_LIMIT_MAX_FAILS };
  const ipHash = await getIpHash(request);
  const raw = await env.KV.get(`rl:auth:${ipHash}`, 'json');
  const now = Math.floor(Date.now() / 1000);
  if (raw && raw.lockedUntil && raw.lockedUntil > now) {
    return {
      locked: true,
      lockedUntil: raw.lockedUntil,
      retryAfter: raw.lockedUntil - now,
      fails: raw.fails || RATE_LIMIT_MAX_FAILS,
      remaining: 0
    };
  }
  const fails = raw?.fails || 0;
  return {
    locked: false,
    fails,
    remaining: Math.max(0, RATE_LIMIT_MAX_FAILS - fails)
  };
}

async function recordAuthFailure(request, env, reason) {
  const ipHash = await getIpHash(request);
  const now = Math.floor(Date.now() / 1000);
  let state = { fails: 0, lockedUntil: 0 };
  if (env.KV) {
    const existing = await env.KV.get(`rl:auth:${ipHash}`, 'json');
    if (existing && (!existing.lockedUntil || existing.lockedUntil > now - 3600)) {
      state = existing;
    }
    state.fails = (state.fails || 0) + 1;
    if (state.fails >= RATE_LIMIT_MAX_FAILS) {
      state.lockedUntil = now + RATE_LIMIT_LOCK_SECONDS;
    }
    await env.KV.put(`rl:auth:${ipHash}`, JSON.stringify(state), { expirationTtl: 3600 });
  }
  await logAudit(request, env, state.fails >= RATE_LIMIT_MAX_FAILS ? 'AUTH_LOCKOUT' : 'AUTH_FAIL', reason);
  return {
    fails: state.fails,
    lockedUntil: state.lockedUntil,
    remaining: Math.max(0, RATE_LIMIT_MAX_FAILS - state.fails)
  };
}

async function clearAuthFailures(request, env) {
  if (!env.KV) return;
  const ipHash = await getIpHash(request);
  await env.KV.delete(`rl:auth:${ipHash}`);
}

async function getSessionVersion(env) {
  if (!env.DB) return 1;
  try {
    const row = await env.DB.prepare("SELECT value FROM auth_config WHERE key = 'session_version'").first();
    return row ? Number(row.value) || 1 : 1;
  } catch {
    return 1;
  }
}

async function getStoredCredentialHashes(env) {
  let passwordHash = env.ADMIN_PASSWORD_HASH || '';
  let passcodeHash = env.ADMIN_PASSCODE_HASH || '';
  if (env.DB) {
    try {
      const rows = await env.DB.prepare(
        "SELECT key, value FROM auth_config WHERE key IN ('password_hash', 'passcode_hash')"
      ).all();
      for (const r of rows.results || []) {
        if (r.key === 'password_hash' && r.value) passwordHash = r.value;
        if (r.key === 'passcode_hash' && r.value) passcodeHash = r.value;
      }
    } catch {}
  }
  return { passwordHash, passcodeHash };
}

async function hashSecretPbkdf2(secretText) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(secretText), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMat,
    256
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifySecretPbkdf2(candidate, stored) {
  if (!candidate || !stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Math.min(Number(parts[1]) || 100000, 100000);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(candidate), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMat,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

function getCookieName(url) {
  return url.protocol === 'https:' ? '__Host-htet_session' : 'htet_session';
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

async function signSessionToken(payload, env) {
  const secret = env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not configured');
  const headerB64 = bytesToBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const data = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

async function verifySessionToken(token, env) {
  if (!token || !env.SESSION_SECRET) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const sigBytes = base64UrlToBytes(sigB64);
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(data));
  if (!valid) return null;

  let payload;
  try {
    payload = JSON.parse(dec.decode(base64UrlToBytes(payloadB64)));
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (!payload || payload.role !== 'owner' || !payload.exp || payload.exp < now) {
    return null;
  }
  const currentVersion = await getSessionVersion(env);
  if (Number(payload.sv || 1) !== currentVersion) {
    return null;
  }
  return payload;
}

async function authenticateRequest(request, env) {
  const url = new URL(request.url);
  const cookies = parseCookies(request.headers.get('Cookie') || '');
  let token = cookies[getCookieName(url)] || cookies['__Host-htet_session'] || cookies['htet_session'];
  if (!token) {
    const authHdr = request.headers.get('Authorization') || '';
    if (authHdr.startsWith('Bearer ')) token = authHdr.slice(7).trim();
  }
  if (!token) return null;
  return await verifySessionToken(token, env);
}

function buildSessionCookieHeader(token, url, maxAge = SESSION_TTL_SECONDS) {
  const name = getCookieName(url);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (url.protocol === 'https:') {
    parts.push('Secure');
  }
  return parts.join('; ');
}

async function issueSessionResponse(request, url, env, methodUsed, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const sv = await getSessionVersion(env);
  const token = await signSessionToken({
    sub: 'htet-owner',
    role: 'owner',
    method: methodUsed,
    sv,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
    jti: crypto.randomUUID()
  }, env);

  return jsonResponse({
    ok: true,
    authenticated: true,
    method: methodUsed,
    expiresAt: (now + SESSION_TTL_SECONDS) * 1000,
    ...extra
  }, 200, request, {
    'Set-Cookie': buildSessionCookieHeader(token, url)
  });
}

async function handleSessionStatus(request, url, env) {
  const session = await authenticateRequest(request, env);
  const rl = await checkRateLimit(request, env);
  let passkeyCount = 0;
  if (env.DB) {
    try {
      const r = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM passkeys').first();
      passkeyCount = Number(r?.cnt || 0);
    } catch {}
  }
  return jsonResponse({
    authenticated: Boolean(session),
    method: session?.method || null,
    expiresAt: session ? session.exp * 1000 : null,
    passkeyCount,
    rpId: getRpId(request, url),
    security: rl
  }, 200, request);
}

async function handlePasswordLogin(request, url, env) {
  const rl = await checkRateLimit(request, env);
  if (rl.locked) {
    return jsonResponse({
      error: 'Too many failed attempts. Temporarily locked for 15 minutes.',
      lockedUntil: rl.lockedUntil * 1000,
      remaining: 0
    }, 429, request, { 'Retry-After': String(rl.retryAfter) });
  }

  const body = await readJsonSafe(request);
  const password = String(body?.password || '');
  const passcode = String(body?.passcode || '');

  const { passwordHash, passcodeHash } = await getStoredCredentialHashes(env);
  if (!passwordHash) {
    return jsonResponse({ error: 'Server auth credentials are not configured' }, 500, request);
  }

  const passOk = await verifySecretPbkdf2(password, passwordHash);
  const pinRequired = Boolean(passcodeHash);
  const pinOk = pinRequired ? await verifySecretPbkdf2(passcode, passcodeHash) : true;

  if (!passOk || !pinOk) {
    const failState = await recordAuthFailure(request, env, !passOk ? 'Invalid password' : 'Invalid security PIN');
    return jsonResponse({
      error: failState.lockedUntil > Math.floor(Date.now() / 1000)
        ? 'Security lock triggered after 5 failed attempts (15 min).'
        : 'Master password or 6-digit security PIN is incorrect.',
      remaining: failState.remaining,
      lockedUntil: failState.lockedUntil ? failState.lockedUntil * 1000 : null
    }, failState.lockedUntil > Math.floor(Date.now() / 1000) ? 429 : 401, request);
  }

  await clearAuthFailures(request, env);
  await logAudit(request, env, 'AUTH_LOGIN_PASSWORD', 'Owner signed in with password + PIN');
  return await issueSessionResponse(request, url, env, 'password+pin');
}

async function handleLogout(request, url, env) {
  await logAudit(request, env, 'AUTH_LOGOUT', 'Owner signed out');
  const clearHeaders = {
    'Set-Cookie': buildSessionCookieHeader('', url, 0),
    'Clear-Site-Data': '"cookies"'
  };
  return jsonResponse({ ok: true, authenticated: false }, 200, request, clearHeaders);
}

async function handleUpdateCredentials(request, url, env) {
  const rl = await checkRateLimit(request, env);
  if (rl.locked) {
    return jsonResponse({ error: 'Temporarily locked' }, 429, request);
  }
  const body = await readJsonSafe(request);
  const currentPassword = String(body?.currentPassword || '');
  const newPassword = String(body?.newPassword || '');
  const newPasscode = String(body?.newPasscode || '').trim();

  if (newPassword && newPassword.length < 10) {
    return jsonResponse({ error: 'New password must be at least 10 characters.' }, 400, request);
  }
  if (newPasscode && !/^\d{6}$/.test(newPasscode)) {
    return jsonResponse({ error: 'Security PIN must be exactly 6 digits.' }, 400, request);
  }
  if (!newPassword && !newPasscode) {
    return jsonResponse({ error: 'Provide a new password and/or new 6-digit PIN.' }, 400, request);
  }

  const { passwordHash } = await getStoredCredentialHashes(env);
  const currentOk = await verifySecretPbkdf2(currentPassword, passwordHash);
  if (!currentOk) {
    await recordAuthFailure(request, env, 'Wrong current password during credential rotation');
    return jsonResponse({ error: 'Current master password is incorrect.' }, 401, request);
  }

  const now = Date.now();
  if (newPassword) {
    const hash = await hashSecretPbkdf2(newPassword);
    await env.DB.prepare(
      'INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)'
    ).bind('password_hash', hash, now).run();
  }
  if (newPasscode) {
    const pHash = await hashSecretPbkdf2(newPasscode);
    await env.DB.prepare(
      'INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)'
    ).bind('passcode_hash', pHash, now).run();
  }

  const sv = (await getSessionVersion(env)) + 1;
  await env.DB.prepare(
    'INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)'
  ).bind('session_version', String(sv), now).run();

  await logAudit(request, env, 'CREDENTIALS_UPDATED', `Updated: ${newPassword ? 'password ' : ''}${newPasscode ? 'pin' : ''}`);
  return await issueSessionResponse(request, url, env, 'credentials-rotated', { sessionVersion: sv });
}

async function handleRevokeSessions(request, url, env, session) {
  const sv = (await getSessionVersion(env)) + 1;
  await env.DB.prepare(
    'INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)'
  ).bind('session_version', String(sv), Date.now()).run();
  await logAudit(request, env, 'SESSIONS_REVOKED', `Bumped session_version to ${sv}`);
  return await issueSessionResponse(request, url, env, session.method || 'owner', { sessionVersion: sv });
}

/* ============================================================================
 * 3. WEBAUTHN / PASSKEYS (APPLE TOUCH ID / GOOGLE PASSKEY)
 * ========================================================================== */

function getEffectiveHost(request, url) {
  const fwdHost = (request.headers.get('X-Htet-Forwarded-Host') || '').split(',')[0].trim().toLowerCase();
  if (fwdHost === 'htet.uk' || fwdHost.endsWith('.htet.uk')) return fwdHost;
  const origin = request.headers.get('Origin');
  if (origin && isOriginAllowed(origin)) {
    try { return new URL(origin).hostname.toLowerCase(); } catch {}
  }
  return url.hostname.toLowerCase();
}

function getRpId(request, url) {
  const h = getEffectiveHost(request, url);
  if (h === 'htet.uk' || h.endsWith('.htet.uk')) return 'htet.uk';
  return h;
}

async function handlePasskeyRegisterOptions(request, url, env) {
  const body = await readJsonSafe(request);
  const label = String(body?.label || 'Htet Owner Passkey').slice(0, 60);
  const rpId = getRpId(request, url);
  const chalBytes = crypto.getRandomValues(new Uint8Array(32));
  const challenge = bytesToBase64Url(chalBytes);
  const chalId = crypto.randomUUID();

  await env.KV.put(`webauthn:reg:${chalId}`, JSON.stringify({ challenge, label, rpId, origin: url.origin }), {
    expirationTtl: 180
  });

  const existing = await env.DB.prepare('SELECT id, transports FROM passkeys').all();
  const excludeCredentials = (existing.results || []).map(row => ({
    type: 'public-key',
    id: row.id,
    transports: row.transports ? JSON.parse(row.transports) : undefined
  }));

  return jsonResponse({
    challengeId: chalId,
    options: {
      challenge,
      rp: { name: 'Htet Official Studio', id: rpId },
      user: {
        id: bytesToBase64Url(enc.encode('htet-official-single-author-owner')),
        name: 'htet@htet.uk',
        displayName: 'Htet (Owner)'
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },   // ES256 (Apple Touch ID, iCloud Keychain, Google Passkey)
        { type: 'public-key', alg: -257 }  // RS256 fallback
      ],
      timeout: 60000,
      attestation: 'none',
      authenticatorSelection: {
        residentKey: 'preferred',
        requireResidentKey: false,
        userVerification: 'preferred'
      },
      excludeCredentials
    }
  }, 200, request);
}

async function handlePasskeyRegisterVerify(request, url, env) {
  const body = await readJsonSafe(request);
  const chalId = String(body?.challengeId || '');
  const credential = body?.credential;
  if (!chalId || !credential?.id || !credential?.response?.clientDataJSON) {
    return jsonResponse({ error: 'Invalid WebAuthn registration payload' }, 400, request);
  }

  const stored = await env.KV.get(`webauthn:reg:${chalId}`, 'json');
  await env.KV.delete(`webauthn:reg:${chalId}`);
  if (!stored) {
    return jsonResponse({ error: 'Registration challenge expired. Please try again.' }, 400, request);
  }

  const clientData = JSON.parse(dec.decode(base64UrlToBytes(credential.response.clientDataJSON)));
  if (clientData.type !== 'webauthn.create' || clientData.challenge !== stored.challenge) {
    return jsonResponse({ error: 'Passkey challenge mismatch' }, 400, request);
  }
  if (!isOriginAllowed(clientData.origin) && clientData.origin !== url.origin) {
    return jsonResponse({ error: 'Origin mismatch during passkey registration' }, 400, request);
  }

  let spkiB64 = credential.response.publicKey || '';
  let alg = Number(credential.response.publicKeyAlgorithm || -7);

  // Extract COSE key from CBOR attestationObject when browser omits getPublicKey()
  if (!spkiB64 && credential.response.attestationObject) {
    const extracted = extractSpkiFromAttestation(base64UrlToBytes(credential.response.attestationObject));
    if (extracted) {
      spkiB64 = extracted.spkiB64;
      alg = extracted.alg;
    }
  }

  if (!spkiB64) {
    return jsonResponse({ error: 'Could not extract Passkey public key. Try Safari or Chrome.' }, 400, request);
  }

  // Validate SPKI key can be imported by WebCrypto
  const spkiBytes = base64UrlToBytes(spkiB64);
  try {
    await importPublicKeyForAlg(spkiBytes, alg);
  } catch (err) {
    return jsonResponse({ error: `Unsupported passkey algorithm (${alg}): ${err.message}` }, 400, request);
  }

  const transports = Array.isArray(credential.response.transports) ? credential.response.transports : ['internal', 'hybrid'];
  const label = String(body?.label || stored.label || 'Passkey').slice(0, 60);
  const now = Date.now();

  await env.DB.prepare(
    `INSERT OR REPLACE INTO passkeys (id, label, public_key_spki, algorithm, sign_count, transports, created_at, last_used_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, NULL)`
  ).bind(credential.id, label, spkiB64, alg, JSON.stringify(transports), now).run();

  await logAudit(request, env, 'PASSKEY_REGISTERED', `Registered passkey "${label}" (alg ${alg})`);
  return jsonResponse({ ok: true, id: credential.id, label }, 200, request);
}

async function handlePasskeyLoginOptions(request, url, env) {
  const rl = await checkRateLimit(request, env);
  if (rl.locked) {
    return jsonResponse({ error: 'Temporarily locked for 15 minutes', lockedUntil: rl.lockedUntil * 1000 }, 429, request);
  }

  const existing = env.DB
    ? await env.DB.prepare('SELECT id, transports FROM passkeys').all()
    : { results: [] };

  const allowCredentials = (existing.results || []).map(row => ({
    type: 'public-key',
    id: row.id,
    transports: row.transports ? JSON.parse(row.transports) : ['internal', 'hybrid']
  }));

  const rpId = getRpId(request, url);
  const challenge = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const chalId = crypto.randomUUID();

  if (env.KV) {
    await env.KV.put(`webauthn:auth:${chalId}`, JSON.stringify({ challenge, rpId }), { expirationTtl: 180 });
  }

  return jsonResponse({
    challengeId: chalId,
    hasPasskeys: allowCredentials.length > 0,
    options: {
      challenge,
      rpId,
      timeout: 60000,
      userVerification: 'preferred',
      allowCredentials
    }
  }, 200, request);
}

async function handlePasskeyLoginVerify(request, url, env) {
  const rl = await checkRateLimit(request, env);
  if (rl.locked) {
    return jsonResponse({ error: 'Temporarily locked for 15 minutes', lockedUntil: rl.lockedUntil * 1000 }, 429, request);
  }

  const body = await readJsonSafe(request);
  const chalId = String(body?.challengeId || '');
  const credential = body?.credential;
  if (!chalId || !credential?.id || !credential?.response) {
    return jsonResponse({ error: 'Invalid Passkey assertion payload' }, 400, request);
  }

  const storedChal = env.KV ? await env.KV.get(`webauthn:auth:${chalId}`, 'json') : null;
  if (env.KV) await env.KV.delete(`webauthn:auth:${chalId}`);
  if (!storedChal) {
    return jsonResponse({ error: 'Passkey sign-in timed out. Please try again.' }, 400, request);
  }

  const rawClientData = base64UrlToBytes(credential.response.clientDataJSON);
  const clientData = JSON.parse(dec.decode(rawClientData));
  if (clientData.type !== 'webauthn.get' || clientData.challenge !== storedChal.challenge) {
    await recordAuthFailure(request, env, 'WebAuthn challenge mismatch');
    return jsonResponse({ error: 'Invalid Passkey challenge' }, 401, request);
  }
  if (!isOriginAllowed(clientData.origin) && clientData.origin !== url.origin) {
    await recordAuthFailure(request, env, 'WebAuthn origin mismatch');
    return jsonResponse({ error: 'Untrusted origin' }, 401, request);
  }

  const passkey = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?').bind(credential.id).first();
  if (!passkey) {
    await recordAuthFailure(request, env, 'Unknown passkey ID');
    return jsonResponse({ error: 'This Passkey is not registered with Htet Studio.' }, 401, request);
  }

  const authData = base64UrlToBytes(credential.response.authenticatorData);
  if (authData.length < 37) {
    return jsonResponse({ error: 'Malformed authenticator data' }, 400, request);
  }

  // Verify RP ID Hash (first 32 bytes of authenticatorData)
  const expectedRpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(storedChal.rpId)));
  if (!timingSafeEqualBytes(authData.slice(0, 32), expectedRpHash)) {
    await recordAuthFailure(request, env, 'RP ID hash mismatch');
    return jsonResponse({ error: 'Passkey RP ID verification failed' }, 401, request);
  }

  // Verify User Present (UP bit 0x01)
  const flags = authData[32];
  if ((flags & 0x01) === 0) {
    await recordAuthFailure(request, env, 'User presence flag not set');
    return jsonResponse({ error: 'User presence check failed' }, 401, request);
  }

  // Check monotonic signature counter
  const view = new DataView(authData.buffer, authData.byteOffset, authData.byteLength);
  const newSignCount = view.getUint32(33, false);
  const prevSignCount = Number(passkey.sign_count || 0);
  if (prevSignCount > 0 && newSignCount > 0 && newSignCount <= prevSignCount) {
    await logAudit(request, env, 'PASSKEY_CLONE_WARNING', `Passkey ${passkey.id} count ${newSignCount} <= ${prevSignCount}`);
    return jsonResponse({ error: 'Passkey counter anomaly detected.' }, 401, request);
  }

  // Verify cryptographic assertion signature over (authData || SHA-256(clientDataJSON))
  const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', rawClientData));
  const signedPayload = new Uint8Array(authData.length + clientHash.length);
  signedPayload.set(authData, 0);
  signedPayload.set(clientHash, authData.length);

  const spkiBytes = base64UrlToBytes(passkey.public_key_spki);
  const alg = Number(passkey.algorithm || -7);
  const rawSig = base64UrlToBytes(credential.response.signature);

  const cryptoKey = await importPublicKeyForAlg(spkiBytes, alg);
  let verified = false;
  if (alg === -7) {
    const p1363Sig = derEcdsaToP1363(rawSig, 32);
    if (p1363Sig) {
      verified = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, cryptoKey, p1363Sig, signedPayload);
    }
  } else if (alg === -257) {
    verified = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, cryptoKey, rawSig, signedPayload);
  }

  if (!verified) {
    await recordAuthFailure(request, env, `Passkey signature invalid (${passkey.label})`);
    return jsonResponse({ error: 'Passkey cryptographic verification failed' }, 401, request);
  }

  await env.DB.prepare('UPDATE passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?')
    .bind(Math.max(newSignCount, prevSignCount), Date.now(), passkey.id)
    .run();

  await clearAuthFailures(request, env);
  await logAudit(request, env, 'AUTH_LOGIN_PASSKEY', `Signed in via Passkey "${passkey.label}"`);
  return await issueSessionResponse(request, url, env, `passkey:${passkey.label}`);
}

async function importPublicKeyForAlg(spkiBytes, alg) {
  if (alg === -7) {
    return crypto.subtle.importKey('spki', spkiBytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  }
  if (alg === -257) {
    return crypto.subtle.importKey('spki', spkiBytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  throw new Error(`Unsupported COSE algorithm ${alg}`);
}

function derEcdsaToP1363(der, coordLen = 32) {
  if (!der || der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) offset += (der[1] & 0x7f);
  if (der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rBytes = der.slice(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (der[offset] !== 0x02) return null;
  const sLen = der[offset + 1];
  const sBytes = der.slice(offset + 2, offset + 2 + sLen);

  const out = new Uint8Array(coordLen * 2);
  const copyInt = (src, destOffset) => {
    const trimmed = src.length > coordLen ? src.slice(src.length - coordLen) : src;
    out.set(trimmed, destOffset + (coordLen - trimmed.length));
  };
  copyInt(rBytes, 0);
  copyInt(sBytes, coordLen);
  return out;
}

function extractSpkiFromAttestation(attBytes) {
  try {
    const attObj = decodeCbor(attBytes).value;
    const authData = attObj.authData;
    if (!authData || authData.length < 55) return null;
    const flags = authData[32];
    if ((flags & 0x40) === 0) return null; // AT flag missing
    const view = new DataView(authData.buffer, authData.byteOffset, authData.byteLength);
    const credIdLen = view.getUint16(53, false);
    const coseOffset = 55 + credIdLen;
    const cose = decodeCbor(authData.slice(coseOffset)).value;
    const alg = Number(cose[3] || -7);
    // EC2 P-256 (kty=2, crv=1)
    if (cose[1] === 2 && cose[-1] === 1 && cose[-2] && cose[-3]) {
      const x = cose[-2];
      const y = cose[-3];
      const spkiHeader = new Uint8Array([
        0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
        0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04
      ]);
      const spki = new Uint8Array(spkiHeader.length + 64);
      spki.set(spkiHeader, 0);
      spki.set(x.slice(-32), spkiHeader.length + (32 - Math.min(x.length, 32)));
      spki.set(y.slice(-32), spkiHeader.length + 32 + (32 - Math.min(y.length, 32)));
      return { spkiB64: bytesToBase64Url(spki), alg };
    }
    return null;
  } catch {
    return null;
  }
}

function decodeCbor(buf, offset = 0) {
  const b = buf[offset++];
  const major = b >> 5;
  const info = b & 0x1f;
  const readUint = () => {
    if (info < 24) return info;
    if (info === 24) return buf[offset++];
    if (info === 25) { const v = (buf[offset] << 8) | buf[offset + 1]; offset += 2; return v; }
    if (info === 26) { const v = new DataView(buf.buffer, buf.byteOffset + offset, 4).getUint32(0, false); offset += 4; return v; }
    throw new Error('Unsupported CBOR len');
  };
  if (major === 0) return { value: readUint(), offset };
  if (major === 1) return { value: -1 - readUint(), offset };
  if (major === 2) { const len = readUint(); const v = buf.slice(offset, offset + len); return { value: v, offset: offset + len }; }
  if (major === 3) { const len = readUint(); const v = dec.decode(buf.slice(offset, offset + len)); return { value: v, offset: offset + len }; }
  if (major === 4) {
    const len = readUint();
    const arr = [];
    for (let i = 0; i < len; i++) { const r = decodeCbor(buf, offset); arr.push(r.value); offset = r.offset; }
    return { value: arr, offset };
  }
  if (major === 5) {
    const len = readUint();
    const obj = {};
    for (let i = 0; i < len; i++) {
      const k = decodeCbor(buf, offset);
      const v = decodeCbor(buf, k.offset);
      obj[k.value] = v.value;
      offset = v.offset;
    }
    return { value: obj, offset };
  }
  if (major === 7) return { value: info === 21 ? true : info === 20 ? false : null, offset };
  throw new Error('Unsupported CBOR major type');
}

/* ============================================================================
 * 4. CONTENT CRUD, SANITIZATION & MEDIA UPLOAD (D1 + R2)
 * ========================================================================== */

const ALLOWED_KINDS = new Set(['articles', 'posts', 'publications']);

function sanitizeHtml(html) {
  if (!html || typeof html !== 'string') return '';
  let out = html
    // Remove dangerous blocks entirely
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<(?:object|embed|applet|form|base|meta|link|title)\b[^>]*>[\s\S]*?<\/(?:object|embed|applet|form|title)>/gi, '')
    .replace(/<(?:object|embed|applet|base|meta|link|input|button)\b[^>]*\/?>/gi, '')
    // Restrict iframes to trusted video embeds only
    .replace(/<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gi, (m, attrs) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*(['"])(https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\/[^'"]+)\1/i);
      if (!srcMatch) return '';
      return `<iframe src="${escapeAttr(srcMatch[2])}" loading="lazy" allowfullscreen class="w-full aspect-video rounded-2xl border border-hairline my-4"></iframe>`;
    })
    // Remove inline event handlers (on*=)
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript: / vbscript: / data:text URLs
    .replace(/\b(href|src|xlink:href|poster)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html|data:application)[^"']*\2/gi, '$1="#"')
    // Filter unsafe CSS inside style attributes
    .replace(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (_, q, cssText) => {
      const clean = sanitizeInlineCss(cssText);
      return clean ? ` style=${q}${clean}${q}` : '';
    });
  return out.trim();
}

function sanitizeInlineCss(cssText) {
  if (!cssText) return '';
  const safeProps = new Set([
    'color', 'background', 'background-color', 'text-align', 'font-family',
    'font-size', 'font-weight', 'font-style', 'text-decoration', 'line-height',
    'letter-spacing', 'border-left', 'border-color', 'border-width', 'border-radius',
    'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom',
    'margin', 'margin-top', 'margin-bottom', 'max-width', 'width', 'display'
  ]);
  const parts = [];
  for (const decl of cssText.split(';')) {
    const colon = decl.indexOf(':');
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!safeProps.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:|behavior:|@import/i.test(val)) continue;
    parts.push(`${prop}: ${val.replace(/"/g, "'")}`);
  }
  return parts.join('; ');
}

function sanitizeSvg(svgText) {
  return String(svgText || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function normalizeId(rawId, fallbackPrefix) {
  const cleaned = String(rawId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (cleaned) return cleaned;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

async function handleSaveContent(request, env, kind) {
  if (!ALLOWED_KINDS.has(kind) || !env.DB) {
    return jsonResponse({ error: 'Invalid content collection' }, 400, request);
  }
  const body = await readJsonSafe(request);
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400, request);
  }

  const now = Date.now();
  const id = normalizeId(body.id || body.slug || body.title_en, kind.slice(0, -1));
  const published = body.published === false || body.published === 0 ? 0 : 1;
  const date = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 20);

  const sanitized = { ...body, id, slug: body.slug || id, date, published: published === 1 };
  for (const field of ['content_mm', 'content_en', 'excerpt_mm', 'excerpt_en', 'abstract_mm', 'abstract_en']) {
    if (typeof sanitized[field] === 'string') {
      sanitized[field] = sanitizeHtml(sanitized[field]);
    }
  }
  for (const field of ['title_mm', 'title_en', 'category_mm', 'category_en', 'author', 'author_mm', 'author_en', 'location_mm', 'location_en']) {
    if (typeof sanitized[field] === 'string') {
      sanitized[field] = sanitized[field].replace(/<[^>]*>/g, '').trim();
    }
  }
  sanitized.updated_at = now;
  sanitized.source = 'studio';

  const existing = await env.DB.prepare(`SELECT created_at FROM ${kind} WHERE id = ?`).bind(id).first();
  const createdAt = existing?.created_at || now;
  sanitized.created_at = createdAt;

  if (kind === 'articles') {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO articles (id, payload, published, featured, date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, JSON.stringify(sanitized), published, sanitized.featured ? 1 : 0, date, createdAt, now).run();
  } else {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO ${kind} (id, payload, published, date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(id, JSON.stringify(sanitized), published, date, createdAt, now).run();
  }

  // Clear tombstone if previously deleted
  await env.DB.prepare('DELETE FROM deleted_items WHERE kind = ? AND id = ?').bind(kind, id).run();
  await logAudit(request, env, 'CONTENT_SAVED', `${kind}:${id} (${published ? 'published' : 'draft'})`);

  return jsonResponse({ ok: true, id, kind, item: sanitized }, 200, request);
}

async function handleDeleteContent(request, env, kind, id) {
  if (!ALLOWED_KINDS.has(kind) || !id) {
    return jsonResponse({ error: 'Invalid target' }, 400, request);
  }
  await env.DB.prepare(`DELETE FROM ${kind} WHERE id = ?`).bind(id).run();
  await env.DB.prepare(
    'INSERT OR REPLACE INTO deleted_items (kind, id, deleted_at) VALUES (?, ?, ?)'
  ).bind(kind, id, Date.now()).run();
  await logAudit(request, env, 'CONTENT_DELETED', `${kind}:${id}`);
  return jsonResponse({ ok: true, kind, id }, 200, request);
}

async function handleRestoreContent(request, env, kind, id) {
  if (!ALLOWED_KINDS.has(kind) || !id) {
    return jsonResponse({ error: 'Invalid target' }, 400, request);
  }
  await env.DB.prepare('DELETE FROM deleted_items WHERE kind = ? AND id = ?').bind(kind, id).run();
  await logAudit(request, env, 'CONTENT_RESTORED', `${kind}:${id}`);
  return jsonResponse({ ok: true, kind, id }, 200, request);
}

async function handleMediaUpload(request, url, env) {
  if (!env.CDN_BUCKET) {
    return jsonResponse({ error: 'R2 storage is not configured' }, 500, request);
  }
  const ctype = (request.headers.get('content-type') || '').toLowerCase();
  if (!ctype.includes('multipart/form-data')) {
    return jsonResponse({ error: 'Expected multipart/form-data' }, 400, request);
  }

  const form = await request.formData();
  const file = form.get('file');
  const folder = String(form.get('folder') || 'media').toLowerCase();

  if (!file || typeof file === 'string') {
    return jsonResponse({ error: 'No file attached' }, 400, request);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return jsonResponse({ error: 'File exceeds 25 MB limit' }, 413, request);
  }

  const rawName = (file.name || 'upload.bin').split('/').pop().split('\\').pop();
  const extMatch = rawName.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  const allowedExt = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'pdf', 'md']);
  if (!allowedExt.has(ext)) {
    return jsonResponse({ error: `Unsupported file extension .${ext}` }, 400, request);
  }

  const safeBase = rawName.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'file';
  const stamp = new Date().toISOString().slice(0, 10);
  const rand = crypto.randomUUID().slice(0, 8);

  let prefix = 'media/images';
  let publicUrlPrefix = '/media/images';
  if (ext === 'pdf' || ext === 'md' || folder === 'downloads') {
    prefix = 'downloads/uploads';
    publicUrlPrefix = '/downloads/uploads';
  }
  const key = `${prefix}/${stamp}-${rand}-${safeBase}.${ext}`;
  const outName = `${stamp}-${rand}-${safeBase}.${ext}`;

  let bytes = await file.arrayBuffer();
  let contentType = file.type || 'application/octet-stream';

  if (ext === 'svg') {
    const cleaned = sanitizeSvg(dec.decode(bytes));
    bytes = enc.encode(cleaned).buffer;
    contentType = 'image/svg+xml; charset=utf-8';
  } else if (ext === 'pdf') {
    contentType = 'application/pdf';
  } else if (ext === 'md') {
    contentType = 'text/markdown; charset=utf-8';
  }

  await env.CDN_BUCKET.put(key, bytes, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable'
    }
  });

  const publicUrl = `${publicUrlPrefix}/${outName}`;
  await logAudit(request, env, 'MEDIA_UPLOADED', `${key} (${file.size} bytes)`);

  return jsonResponse({
    ok: true,
    key,
    url: publicUrl,
    fullUrl: `${url.origin}${publicUrl}`,
    contentType,
    size: file.size
  }, 200, request);
}

/* ============================================================================
 * 5. PUBLIC FEED, STATIC JSON OVERLAY, R2 SERVING & EDGE OG INJECTION
 * ========================================================================== */

async function getPublicFeed(env) {
  const result = {
    articles: [],
    posts: [],
    publications: [],
    deleted: { articles: [], posts: [], publications: [] },
    updatedAt: Date.now()
  };
  if (!env.DB) return result;

  try {
    const [arts, posts, pubs, dels] = await Promise.all([
      env.DB.prepare('SELECT payload FROM articles WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT payload FROM posts WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT payload FROM publications WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT kind, id FROM deleted_items').all()
    ]);

    result.articles = (arts.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean);
    result.posts = (posts.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean);
    result.publications = (pubs.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean);

    for (const d of dels.results || []) {
      if (result.deleted[d.kind]) {
        result.deleted[d.kind].push(d.id);
      }
    }
  } catch (err) {
    console.error('getPublicFeed error:', err);
  }
  return result;
}

async function getAdminItems(env) {
  const empty = { articles: [], posts: [], publications: [], deleted: [] };
  if (!env.DB) return empty;
  const [arts, posts, pubs, dels] = await Promise.all([
    env.DB.prepare('SELECT id, payload, published, date, updated_at FROM articles ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT id, payload, published, date, updated_at FROM posts ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT id, payload, published, date, updated_at FROM publications ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT kind, id, deleted_at FROM deleted_items ORDER BY deleted_at DESC').all()
  ]);
  return {
    articles: (arts.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean),
    posts: (posts.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean),
    publications: (pubs.results || []).map(r => safeJsonParse(r.payload)).filter(Boolean),
    deleted: dels.results || []
  };
}

function mergeCollection(staticItems, d1Items, deletedIds) {
  const delSet = new Set(deletedIds || []);
  const byId = new Map();

  for (const item of d1Items || []) {
    if (item && item.id && !delSet.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  for (const item of staticItems || []) {
    if (item && item.id && !delSet.has(item.id) && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const da = String(a.date || '');
    const db = String(b.date || '');
    return db.localeCompare(da);
  });
}

async function serveMergedDataJson(request, url, env) {
  let staticData = [];
  if (env.ASSETS) {
    const assetResp = await env.ASSETS.fetch(request);
    if (assetResp.ok) {
      try {
        const parsed = await assetResp.json();
        if (Array.isArray(parsed)) staticData = parsed;
      } catch {}
    }
  }

  const feed = await getPublicFeed(env);
  let merged = staticData;
  if (url.pathname === '/data/articles.json') {
    merged = mergeCollection(staticData, feed.articles, feed.deleted.articles);
  } else if (url.pathname === '/data/posts.json') {
    merged = mergeCollection(staticData, feed.posts, feed.deleted.posts);
  } else if (url.pathname === '/data/publications.json') {
    merged = mergeCollection(staticData, feed.publications, feed.deleted.publications);
  }

  return new Response(JSON.stringify(merged), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, must-revalidate',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload'
    }
  });
}

async function serveR2Media(request, url, env) {
  const key = url.pathname.replace(/^\//, '');
  const obj = await env.CDN_BUCKET.get(key, {
    range: request.headers,
    onlyIf: request.headers
  });
  if (!obj) {
    return new Response('Media not found', { status: 404 });
  }
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  if ((headers.get('Content-Type') || '').includes('svg')) {
    headers.set('Content-Security-Policy', 'sandbox');
  }
  if (request.headers.has('range')) headers.set('Accept-Ranges', 'bytes');
  const status = obj.body ? (request.headers.has('range') ? 206 : 200) : 304;
  return new Response(obj.body, { status, headers });
}

async function serveR2Asset(request, url, env) {
  const key = url.pathname.replace(/^\//, '');
  try {
    const obj = await env.CDN_BUCKET.get(key, {
      range: request.headers,
      onlyIf: request.headers
    });
    if (obj) {
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set('ETag', obj.httpEtag);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (request.headers.has('range')) headers.set('Accept-Ranges', 'bytes');
      const status = obj.body ? (request.headers.has('range') ? 206 : 200) : 304;
      return new Response(obj.body, { status, headers });
    }
  } catch (e) {
    console.warn('R2 lookup fallback to assets:', e);
  }
  return null;
}

async function handleArticlePage(request, url, env) {
  const articleId = url.searchParams.get('id');
  const userAgent = (request.headers.get('user-agent') || '').toLowerCase();
  const isBot = /telegrambot|twitterbot|facebookexternalhit|whatsapp|meta-externalagent|slackbot|discordbot|linkedinbot|viber/i.test(userAgent);

  let response = null;
  const articleReq = new Request(new URL('/article.html', url), { headers: request.headers });
  if (env.ASSETS) {
    response = await env.ASSETS.fetch(articleReq);
  }
  if (!response) return null;
  if (!isBot) return decorateHtmlResponse(response, url, false);

  let article = null;
  if (env.DB) {
    try {
      const row = await env.DB.prepare('SELECT payload FROM articles WHERE id = ? AND published = 1').bind(articleId).first();
      if (row) article = safeJsonParse(row.payload);
    } catch {}
  }

  if (!article && env.ASSETS) {
    try {
      const artResp = await env.ASSETS.fetch(new Request(new URL('/data/articles.json', url)));
      if (artResp.ok) {
        const list = await artResp.json();
        if (Array.isArray(list)) {
          article = list.find(a => a.id === articleId || a.slug === articleId);
        }
      }
    } catch {}
  }

  if (!article) return decorateHtmlResponse(response, url, false);

  const title = (article.title_mm || article.title_en || 'စာတမ်း') + ' — ထက် (Htet Official)';
  const excerpt = (article.excerpt_mm || article.excerpt_en || '').replace(/<[^>]*>/g, '').replace(/[\r\n]+/g, ' ').trim();
  const rawImg = article.image || article.cover_image || 'assets/images/phoenix-from-ashes-cover.jpg';
  const imageUrl = rawImg.startsWith('http') ? rawImg : `${url.origin}/${rawImg.replace(/^\//, '')}`;
  const canonicalUrl = `${url.origin}/article.html?id=${encodeURIComponent(articleId)}`;

  let html = await response.text();
  html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${canonicalUrl}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeAttr(title)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeAttr(excerpt)}">`);
  html = html.replace(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${imageUrl}">`);
  html = html.replace(/<meta property="og:image:secure_url" content="[^"]*">/i, `<meta property="og:image:secure_url" content="${imageUrl}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${canonicalUrl}">`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeAttr(title)}">`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeAttr(excerpt)}">`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${imageUrl}">`);

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=1800',
      'Access-Control-Allow-Origin': '*',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
      'Content-Security-Policy': SECURITY_CSP,
      'X-Edge-Worker': 'active-og-injected'
    }
  });
}

function decorateHtmlResponse(resp, url, isNoIndex) {
  const newH = new Headers(resp.headers);
  newH.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  newH.set('X-Content-Type-Options', 'nosniff');
  newH.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  newH.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newH.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  newH.set('Content-Security-Policy', SECURITY_CSP);
  newH.set('Content-Type', 'text/html; charset=utf-8');
  if (isNoIndex || url.pathname.startsWith('/studio')) {
    newH.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    newH.set('Cache-Control', 'no-store');
  }
  return new Response(resp.body, { status: resp.status, headers: newH });
}

function decorateAssetResponse(resp, url) {
  const newH = new Headers(resp.headers);
  newH.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  newH.set('X-Content-Type-Options', 'nosniff');
  newH.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  newH.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newH.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');

  const ct = newH.get('content-type');
  if (ct && ct.includes('text/html') && !ct.includes('charset')) {
    newH.set('content-type', 'text/html; charset=utf-8');
  } else if (!ct && (url.pathname === '/' || url.pathname.endsWith('.html'))) {
    newH.set('content-type', 'text/html; charset=utf-8');
  }

  newH.set('content-security-policy', SECURITY_CSP);

  if (url.pathname.startsWith('/studio')) {
    newH.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    newH.set('Cache-Control', 'no-store');
  } else if (url.pathname === '/sw.js' || url.pathname === '/js/theme-init.js') {
    newH.set('cache-control', 'public, max-age=0, must-revalidate');
  } else if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    newH.set('Access-Control-Allow-Origin', '*');
    newH.set('cache-control', 'public, max-age=300, stale-while-revalidate=86400');
  } else if (/\.(woff2?|ttf|otf|eot|svg|png|jpe?g|webp|gif|ico)$/i.test(url.pathname)) {
    newH.set('cache-control', 'public, max-age=31536000, immutable');
  } else if (url.pathname.endsWith('.json') || url.pathname.endsWith('.txt')) {
    newH.set('Access-Control-Allow-Origin', '*');
    newH.set('cache-control', 'public, max-age=60, stale-while-revalidate=300');
  }
  return new Response(resp.body, { status: resp.status, headers: newH });
}

/* ============================================================================
 * 6. UTILITIES & AUDIT LOGS
 * ========================================================================== */

async function logAudit(request, env, event, details = '') {
  if (!env.DB) return;
  try {
    const ipHash = await getIpHash(request);
    const ua = String(request.headers.get('User-Agent') || '').slice(0, 140);
    await env.DB.prepare(
      'INSERT INTO audit_logs (event, ip_hash, ua, details, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(event, ipHash, ua, String(details).slice(0, 240), Date.now()).run();
  } catch {}
}

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With'
  };
  if (isOriginAllowed(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

function handleOptions(request) {
  return new Response(null, { status: 204, headers: getCorsHeaders(request) });
}

function jsonResponse(data, status, request, extraHeaders = {}) {
  const h = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    ...getCorsHeaders(request),
    ...extraHeaders
  });
  return new Response(JSON.stringify(data), { status, headers: h });
}

async function readJsonSafe(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function bytesToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
