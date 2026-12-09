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
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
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

const ALLOWED_KINDS = new Set(['articles', 'posts', 'publications']);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const SESSION_TTL = 12 * 3600;
const RL_MAX = 5;
const RL_LOCK = 15 * 60;
const enc = new TextEncoder();
const dec = new TextDecoder();

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'OPTIONS' && path.startsWith('/api/')) return new Response(null, { status: 204, headers: corsHeaders(request) });
      if (path.startsWith('/api/')) return await handleApi(request, url, env, ctx);
      if (path.startsWith('/media/') && env.CDN_BUCKET) return await serveR2Media(request, url, env);
      if ((path === '/data/articles.json' || path === '/data/posts.json' || path === '/data/publications.json') && request.method === 'GET') {
        return await serveMergedDataJson(request, url, env);
      }
      if ((path === '/article.html' || path === '/article') && url.searchParams.has('id')) {
        const res = await handleArticlePage(request, url, env);
        if (res) return res;
      }
      const r2Prefixes = ['/downloads/', '/assets/images/', '/Htet_Official_Research_Bundle.zip'];
      if (r2Prefixes.some(p => path.startsWith(p) || path === p) && env.CDN_BUCKET) {
        const r2Res = await serveR2Asset(request, url, env);
        if (r2Res) return r2Res;
      }
      if (path === '/studio' || path === '/studio/') {
        const resp = env.ASSETS ? await env.ASSETS.fetch(new Request(new URL('/studio.html', url), request)) : null;
        if (resp && resp.ok) return decorateHtml(resp, url, true);
      }
      if (env.ASSETS) {
        const resp = await env.ASSETS.fetch(request);
        if (resp.ok) return decorateAsset(resp, url);
        if (resp.status === 404 && request.method === 'GET' && !path.startsWith('/api/')) {
          try {
            const gh = await fetch(`https://htetofficial.github.io${path}${url.search}`);
            if (gh.ok) return decorateAsset(gh, url);
          } catch {}
        }
        return resp;
      }
      return new Response('Not Found', { status: 404 });
    } catch (err) {
      console.error('Worker fatal error:', err);
      return jsonRes({ error: 'Internal Server Error' }, 500, request);
    }
  }
};

async function handleApi(request, url, env, ctx) {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/health' && method === 'GET') {
    let dbOk = false;
    if (env.DB) { try { await env.DB.prepare('SELECT 1').first(); dbOk = true; } catch {} }
    return jsonRes({ ok: true, version: '3.1.0', domain: getEffectiveHost(request, url), bindings: { db: dbOk, kv: !!env.KV, r2: !!env.CDN_BUCKET }, timestamp: new Date().toISOString() }, 200, request);
  }
  if (path === '/api/public/feed' && method === 'GET') {
    return jsonRes(await getPublicFeed(env), 200, request);
  }
  if (path === '/api/analytics/visit' && method === 'POST') {
    const b = await readJson(request);
    if (b?.path && env.DB) {
      const day = new Date().toISOString().slice(0, 10);
      ctx.waitUntil(env.DB.prepare('INSERT INTO analytics_daily (day, path, item_id, views) VALUES (?, ?, ?, 1) ON CONFLICT(day, path, item_id) DO UPDATE SET views = views + 1')
        .bind(day, String(b.path).slice(0, 160), String(b.itemId || '').slice(0, 120)).run().catch(() => {}));
    }
    return jsonRes({ ok: true }, 200, request);
  }

  if (method !== 'GET' && method !== 'HEAD') {
    const err = checkCsrf(request, url);
    if (err) return jsonRes({ error: err }, 403, request);
  }

  if (path === '/api/auth/session' && method === 'GET') return handleSessionStatus(request, url, env);
  if (path === '/api/auth/login' && method === 'POST') return handlePasswordLogin(request, url, env);
  if (path === '/api/auth/logout' && method === 'POST') return handleLogout(request, url, env);
  if (path === '/api/auth/passkey/login-options' && method === 'POST') return handlePasskeyLoginOptions(request, url, env);
  if (path === '/api/auth/passkey/login-verify' && method === 'POST') return handlePasskeyLoginVerify(request, url, env);

  const session = await authRequest(request, env);
  if (!session) return jsonRes({ error: 'Authentication required' }, 401, request);

  if (path === '/api/auth/passkey/register-options' && method === 'POST') return handlePasskeyRegisterOptions(request, url, env);
  if (path === '/api/auth/passkey/register-verify' && method === 'POST') return handlePasskeyRegisterVerify(request, url, env);
  if (path === '/api/admin/items' && method === 'GET') return jsonRes(await getAdminItems(env), 200, request);
  if (path === '/api/admin/articles' && method === 'POST') return handleSaveContent(request, env, 'articles');
  if (path === '/api/admin/posts' && method === 'POST') return handleSaveContent(request, env, 'posts');
  if (path === '/api/admin/publications' && method === 'POST') return handleSaveContent(request, env, 'publications');
  if (path.startsWith('/api/admin/articles/') && method === 'DELETE') return handleDeleteContent(request, env, 'articles', decodeURIComponent(path.slice(20)));
  if (path.startsWith('/api/admin/posts/') && method === 'DELETE') return handleDeleteContent(request, env, 'posts', decodeURIComponent(path.slice(17)));
  if (path.startsWith('/api/admin/publications/') && method === 'DELETE') return handleDeleteContent(request, env, 'publications', decodeURIComponent(path.slice(24)));
  if (path.startsWith('/api/admin/restore/') && method === 'POST') {
    const p = path.slice(19).split('/');
    if (p.length === 2) return handleRestoreContent(request, env, p[0], decodeURIComponent(p[1]));
  }
  if (path === '/api/admin/upload' && method === 'POST') return handleMediaUpload(request, url, env);
  if (path === '/api/admin/passkeys' && method === 'GET') {
    const r = await env.DB.prepare('SELECT id, label, algorithm, sign_count, transports, created_at, last_used_at FROM passkeys ORDER BY created_at DESC').all();
    return jsonRes({ passkeys: r.results || [] }, 200, request);
  }
  if (path.startsWith('/api/admin/passkeys/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice(20));
    await env.DB.prepare('DELETE FROM passkeys WHERE id = ?').bind(id).run();
    await logAudit(request, env, 'PASSKEY_DELETED', `Deleted passkey ${id}`);
    return jsonRes({ ok: true, id }, 200, request);
  }
  if (path === '/api/admin/security/credentials' && method === 'POST') return handleUpdateCredentials(request, url, env);
  if (path === '/api/admin/security/revoke-sessions' && method === 'POST') return handleRevokeSessions(request, url, env, session);
  if (path === '/api/admin/security/audit' && method === 'GET') {
    const [logs, pk] = await Promise.all([
      env.DB.prepare('SELECT id, event, ip_hash, ua, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 60').all(),
      env.DB.prepare('SELECT COUNT(*) AS cnt FROM passkeys').first()
    ]);
    return jsonRes({ logs: logs.results || [], passkeyCount: Number(pk?.cnt || 0), sessionVersion: await getSessionVersion(env) }, 200, request);
  }
  if (path === '/api/admin/analytics' && method === 'GET') {
    const [daily, top, total] = await Promise.all([
      env.DB.prepare('SELECT day, SUM(views) AS views FROM analytics_daily GROUP BY day ORDER BY day DESC LIMIT 30').all(),
      env.DB.prepare('SELECT path, item_id, SUM(views) AS views FROM analytics_daily GROUP BY path, item_id ORDER BY views DESC LIMIT 15').all(),
      env.DB.prepare('SELECT SUM(views) AS total FROM analytics_daily').first()
    ]);
    return jsonRes({ totalViews: Number(total?.total || 0), daily: daily.results || [], top: top.results || [] }, 200, request);
  }
  return jsonRes({ error: 'Endpoint not found' }, 404, request);
}

function isOriginAllowed(origin) {
  return !!origin && (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
}
function checkCsrf(request, url) {
  if ((request.headers.get('Sec-Fetch-Site') || '').toLowerCase() === 'cross-site') return 'Blocked cross-site request';
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin && !isOriginAllowed(origin)) return 'Untrusted request origin';
  if (request.headers.get('X-Requested-With') !== 'HtetStudio') return 'Missing X-Requested-With header';
  return null;
}
async function ipHashOf(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '127.0.0.1';
  const d = await crypto.subtle.digest('SHA-256', enc.encode(`htet-ip:${ip}`));
  return toHex(new Uint8Array(d)).slice(0, 16);
}
async function checkRL(req, env) {
  if (!env.KV) return { locked: false, fails: 0, remaining: RL_MAX };
  const raw = await env.KV.get(`rl:auth:${await ipHashOf(req)}`, 'json');
  const now = Math.floor(Date.now() / 1000);
  if (raw?.lockedUntil > now) return { locked: true, lockedUntil: raw.lockedUntil, retryAfter: raw.lockedUntil - now, fails: raw.fails || RL_MAX, remaining: 0 };
  const fails = raw?.fails || 0;
  return { locked: false, fails, remaining: Math.max(0, RL_MAX - fails) };
}
async function failAuth(req, env, reason) {
  const key = `rl:auth:${await ipHashOf(req)}`;
  const now = Math.floor(Date.now() / 1000);
  let st = { fails: 0, lockedUntil: 0 };
  if (env.KV) {
    const ex = await env.KV.get(key, 'json');
    if (ex && (!ex.lockedUntil || ex.lockedUntil > now - 3600)) st = ex;
    st.fails = (st.fails || 0) + 1;
    if (st.fails >= RL_MAX) st.lockedUntil = now + RL_LOCK;
    await env.KV.put(key, JSON.stringify(st), { expirationTtl: 3600 });
  }
  await logAudit(req, env, st.fails >= RL_MAX ? 'AUTH_LOCKOUT' : 'AUTH_FAIL', reason);
  return { fails: st.fails, lockedUntil: st.lockedUntil, remaining: Math.max(0, RL_MAX - st.fails) };
}
async function clearRL(req, env) {
  if (env.KV) await env.KV.delete(`rl:auth:${await ipHashOf(req)}`);
}
async function getSessionVersion(env) {
  if (!env.DB) return 1;
  try { const r = await env.DB.prepare("SELECT value FROM auth_config WHERE key = 'session_version'").first(); return r ? (Number(r.value) || 1) : 1; } catch { return 1; }
}
async function getCredHashes(env) {
  let passwordHash = env.ADMIN_PASSWORD_HASH || '', passcodeHash = env.ADMIN_PASSCODE_HASH || '';
  if (env.DB) {
    try {
      const r = await env.DB.prepare("SELECT key, value FROM auth_config WHERE key IN ('password_hash','passcode_hash')").all();
      for (const row of r.results || []) {
        if (row.key === 'password_hash' && row.value) passwordHash = row.value;
        if (row.key === 'passcode_hash' && row.value) passcodeHash = row.value;
      }
    } catch {}
  }
  return { passwordHash, passcodeHash };
}
async function hashPbkdf2(txt) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await crypto.subtle.importKey('raw', enc.encode(txt), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, k, 256);
  return `pbkdf2_sha256$100000$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}
async function verifyPbkdf2(cand, stored) {
  const p = (stored || '').split('$');
  if (!cand || p.length !== 4 || p[0] !== 'pbkdf2_sha256') return false;
  const salt = fromHex(p[2]), exp = fromHex(p[3]);
  const k = await crypto.subtle.importKey('raw', enc.encode(cand), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: Math.min(Number(p[1]) || 100000, 100000), hash: 'SHA-256' }, k, exp.length * 8);
  return timingSafeEq(new Uint8Array(bits), exp);
}
function cookieName(url) { return url.protocol === 'https:' ? '__Host-htet_session' : 'htet_session'; }
function parseCookies(hdr) {
  const o = {};
  for (const part of (hdr || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) o[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return o;
}
async function signJwt(payload, env) {
  if (!env.SESSION_SECRET) throw new Error('Missing SESSION_SECRET');
  const data = `${toB64u(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))}.${toB64u(enc.encode(JSON.stringify(payload)))}`;
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return `${data}.${toB64u(new Uint8Array(sig))}`;
}
async function verifyJwt(tok, env) {
  if (!tok || !env.SESSION_SECRET) return null;
  const parts = tok.split('.');
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('HMAC', k, fromB64u(parts[2]), enc.encode(data))) return null;
  const p = safeJson(dec.decode(fromB64u(parts[1])));
  if (!p || p.role !== 'owner' || !p.exp || p.exp < Math.floor(Date.now() / 1000)) return null;
  if (Number(p.sv || 1) !== await getSessionVersion(env)) return null;
  return p;
}
async function authRequest(req, env) {
  const c = parseCookies(req.headers.get('Cookie'));
  let tok = c[cookieName(new URL(req.url))] || c['__Host-htet_session'] || c['htet_session'];
  if (!tok) {
    const h = req.headers.get('Authorization') || '';
    if (h.startsWith('Bearer ')) tok = h.slice(7).trim();
  }
  return tok ? await verifyJwt(tok, env) : null;
}
function sessionCookieHdr(tok, url, maxAge = SESSION_TTL) {
  return [`${cookieName(url)}=${encodeURIComponent(tok)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`, ...(url.protocol === 'https:' ? ['Secure'] : [])].join('; ');
}
async function issueSession(req, url, env, method, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const tok = await signJwt({ sub: 'htet-owner', role: 'owner', method, sv: await getSessionVersion(env), iat: now, exp: now + SESSION_TTL, jti: crypto.randomUUID() }, env);
  return jsonRes({ ok: true, authenticated: true, method, expiresAt: (now + SESSION_TTL) * 1000, ...extra }, 200, req, { 'Set-Cookie': sessionCookieHdr(tok, url) });
}
async function handleSessionStatus(req, url, env) {
  const s = await authRequest(req, env), rl = await checkRL(req, env);
  let passkeyCount = 0;
  if (env.DB) { try { const r = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM passkeys').first(); passkeyCount = Number(r?.cnt || 0); } catch {} }
  return jsonRes({ authenticated: !!s, method: s?.method || null, expiresAt: s ? s.exp * 1000 : null, passkeyCount, rpId: getRpId(req, url), security: rl }, 200, req);
}
async function handlePasswordLogin(req, url, env) {
  const rl = await checkRL(req, env);
  if (rl.locked) return jsonRes({ error: 'Too many failed attempts. Locked for 15 minutes.', lockedUntil: rl.lockedUntil * 1000, remaining: 0 }, 429, req, { 'Retry-After': String(rl.retryAfter) });
  const b = await readJson(req);
  const { passwordHash, passcodeHash } = await getCredHashes(env);
  if (!passwordHash) return jsonRes({ error: 'Credentials not configured' }, 500, req);
  const passOk = await verifyPbkdf2(String(b?.password || ''), passwordHash);
  const pinOk = passcodeHash ? await verifyPbkdf2(String(b?.passcode || ''), passcodeHash) : true;
  if (!passOk || !pinOk) {
    const f = await failAuth(req, env, !passOk ? 'Invalid password' : 'Invalid PIN');
    const lockedNow = f.lockedUntil > Math.floor(Date.now() / 1000);
    return jsonRes({ error: lockedNow ? 'Locked after 5 failed attempts (15m).' : 'Incorrect password or 6-digit PIN.', remaining: f.remaining, lockedUntil: f.lockedUntil ? f.lockedUntil * 1000 : null }, lockedNow ? 429 : 401, req);
  }
  await clearRL(req, env);
  await logAudit(req, env, 'AUTH_LOGIN_PASSWORD', 'Signed in via password + PIN');
  return issueSession(req, url, env, 'password+pin');
}
async function handleLogout(req, url, env) {
  await logAudit(req, env, 'AUTH_LOGOUT', 'Signed out');
  return jsonRes({ ok: true, authenticated: false }, 200, req, { 'Set-Cookie': sessionCookieHdr('', url, 0), 'Clear-Site-Data': '"cookies"' });
}
async function handleUpdateCredentials(req, url, env) {
  const rl = await checkRL(req, env);
  if (rl.locked) return jsonRes({ error: 'Locked' }, 429, req);
  const b = await readJson(req), newPw = String(b?.newPassword || ''), newPin = String(b?.newPasscode || '').trim();
  if (newPw && newPw.length < 10) return jsonRes({ error: 'Password min 10 chars' }, 400, req);
  if (newPin && !/^\d{6}$/.test(newPin)) return jsonRes({ error: 'PIN must be 6 digits' }, 400, req);
  if (!newPw && !newPin) return jsonRes({ error: 'Provide new password or PIN' }, 400, req);
  const { passwordHash } = await getCredHashes(env);
  if (!await verifyPbkdf2(String(b?.currentPassword || ''), passwordHash)) {
    await failAuth(req, env, 'Wrong current password on rotation');
    return jsonRes({ error: 'Current password incorrect' }, 401, req);
  }
  const now = Date.now();
  if (newPw) await env.DB.prepare('INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)').bind('password_hash', await hashPbkdf2(newPw), now).run();
  if (newPin) await env.DB.prepare('INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)').bind('passcode_hash', await hashPbkdf2(newPin), now).run();
  const sv = (await getSessionVersion(env)) + 1;
  await env.DB.prepare('INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)').bind('session_version', String(sv), now).run();
  await logAudit(req, env, 'CREDENTIALS_UPDATED', 'Rotated credentials');
  return issueSession(req, url, env, 'credentials-rotated', { sessionVersion: sv });
}
async function handleRevokeSessions(req, url, env, session) {
  const sv = (await getSessionVersion(env)) + 1;
  await env.DB.prepare('INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)').bind('session_version', String(sv), Date.now()).run();
  await logAudit(req, env, 'SESSIONS_REVOKED', `Bumped sv=${sv}`);
  return issueSession(req, url, env, session.method || 'owner', { sessionVersion: sv });
}

function getEffectiveHost(req, url) {
  const fwd = (req.headers.get('X-Htet-Forwarded-Host') || '').split(',')[0].trim().toLowerCase();
  if (fwd === 'htet.uk' || fwd.endsWith('.htet.uk')) return fwd;
  const origin = req.headers.get('Origin');
  if (origin && isOriginAllowed(origin)) { try { return new URL(origin).hostname.toLowerCase(); } catch {} }
  return url.hostname.toLowerCase();
}
function getRpId(req, url) {
  const h = getEffectiveHost(req, url);
  return (h === 'htet.uk' || h.endsWith('.htet.uk')) ? 'htet.uk' : h;
}
async function handlePasskeyRegisterOptions(req, url, env) {
  const b = await readJson(req), label = String(b?.label || 'Htet Owner Passkey').slice(0, 60), rpId = getRpId(req, url);
  const challenge = toB64u(crypto.getRandomValues(new Uint8Array(32))), chalId = crypto.randomUUID();
  await env.KV.put(`webauthn:reg:${chalId}`, JSON.stringify({ challenge, label, rpId }), { expirationTtl: 180 });
  const ex = await env.DB.prepare('SELECT id, transports FROM passkeys').all();
  return jsonRes({
    challengeId: chalId,
    options: {
      challenge, rp: { name: 'Htet Official Studio', id: rpId },
      user: { id: toB64u(enc.encode('htet-official-single-author-owner')), name: 'htet@htet.uk', displayName: 'Htet (Owner)' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      timeout: 60000, attestation: 'none',
      authenticatorSelection: { residentKey: 'preferred', requireResidentKey: false, userVerification: 'preferred' },
      excludeCredentials: (ex.results || []).map(r => ({ type: 'public-key', id: r.id, transports: r.transports ? JSON.parse(r.transports) : undefined }))
    }
  }, 200, req);
}
async function handlePasskeyRegisterVerify(req, url, env) {
  const b = await readJson(req), chalId = String(b?.challengeId || ''), cred = b?.credential;
  if (!chalId || !cred?.id || !cred?.response?.clientDataJSON) return jsonRes({ error: 'Invalid Passkey payload' }, 400, req);
  const stored = await env.KV.get(`webauthn:reg:${chalId}`, 'json');
  await env.KV.delete(`webauthn:reg:${chalId}`);
  if (!stored) return jsonRes({ error: 'Challenge expired' }, 400, req);
  const cd = JSON.parse(dec.decode(fromB64u(cred.response.clientDataJSON)));
  if (cd.type !== 'webauthn.create' || cd.challenge !== stored.challenge) return jsonRes({ error: 'Challenge mismatch' }, 400, req);
  if (!isOriginAllowed(cd.origin) && cd.origin !== url.origin) return jsonRes({ error: 'Origin mismatch' }, 400, req);

  let spki = cred.response.publicKey || '', alg = Number(cred.response.publicKeyAlgorithm || -7);
  if (!spki && cred.response.attestationObject) {
    const ext = extractSpkiFromAttestation(fromB64u(cred.response.attestationObject));
    if (ext) { spki = ext.spkiB64; alg = ext.alg; }
  }
  if (!spki) return jsonRes({ error: 'Could not extract Passkey public key' }, 400, req);
  try { await importPubKey(fromB64u(spki), alg); } catch (e) { return jsonRes({ error: `Unsupported key: ${e.message}` }, 400, req); }

  const transports = Array.isArray(cred.response.transports) ? cred.response.transports : ['internal', 'hybrid'];
  const label = String(b?.label || stored.label || 'Passkey').slice(0, 60);
  await env.DB.prepare('INSERT OR REPLACE INTO passkeys (id, label, public_key_spki, algorithm, sign_count, transports, created_at, last_used_at) VALUES (?, ?, ?, ?, 0, ?, ?, NULL)')
    .bind(cred.id, label, spki, alg, JSON.stringify(transports), Date.now()).run();
  await logAudit(req, env, 'PASSKEY_REGISTERED', `Registered "${label}"`);
  return jsonRes({ ok: true, id: cred.id, label }, 200, req);
}
async function handlePasskeyLoginOptions(req, url, env) {
  const rl = await checkRL(req, env);
  if (rl.locked) return jsonRes({ error: 'Locked for 15 minutes', lockedUntil: rl.lockedUntil * 1000 }, 429, req);
  const rows = env.DB ? await env.DB.prepare('SELECT id, transports FROM passkeys').all() : { results: [] };
  const allowCredentials = (rows.results || []).map(r => ({ type: 'public-key', id: r.id, transports: r.transports ? JSON.parse(r.transports) : ['internal', 'hybrid'] }));
  const rpId = getRpId(req, url), challenge = toB64u(crypto.getRandomValues(new Uint8Array(32))), chalId = crypto.randomUUID();
  if (env.KV) await env.KV.put(`webauthn:auth:${chalId}`, JSON.stringify({ challenge, rpId }), { expirationTtl: 180 });
  return jsonRes({ challengeId: chalId, hasPasskeys: allowCredentials.length > 0, options: { challenge, rpId, timeout: 60000, userVerification: 'preferred', allowCredentials } }, 200, req);
}
async function handlePasskeyLoginVerify(req, url, env) {
  const rl = await checkRL(req, env);
  if (rl.locked) return jsonRes({ error: 'Locked for 15 minutes', lockedUntil: rl.lockedUntil * 1000 }, 429, req);
  const b = await readJson(req), chalId = String(b?.challengeId || ''), cred = b?.credential;
  if (!chalId || !cred?.id || !cred?.response) return jsonRes({ error: 'Invalid Passkey assertion' }, 400, req);
  const stored = env.KV ? await env.KV.get(`webauthn:auth:${chalId}`, 'json') : null;
  if (env.KV) await env.KV.delete(`webauthn:auth:${chalId}`);
  if (!stored) return jsonRes({ error: 'Passkey timed out' }, 400, req);
  const rawCd = fromB64u(cred.response.clientDataJSON), cd = JSON.parse(dec.decode(rawCd));
  if (cd.type !== 'webauthn.get' || cd.challenge !== stored.challenge || (!isOriginAllowed(cd.origin) && cd.origin !== url.origin)) {
    await failAuth(req, env, 'WebAuthn challenge/origin failed');
    return jsonRes({ error: 'Passkey check failed' }, 401, req);
  }
  const pk = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?').bind(cred.id).first();
  if (!pk) { await failAuth(req, env, 'Unknown passkey'); return jsonRes({ error: 'Unregistered passkey' }, 401, req); }
  const authData = fromB64u(cred.response.authenticatorData);
  const expRp = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(stored.rpId)));
  if (authData.length < 37 || !timingSafeEq(authData.slice(0, 32), expRp) || (authData[32] & 1) === 0) {
    await failAuth(req, env, 'RP ID or UP flag invalid');
    return jsonRes({ error: 'Passkey verification failed' }, 401, req);
  }
  const newCnt = new DataView(authData.buffer, authData.byteOffset, authData.byteLength).getUint32(33, false);
  const prevCnt = Number(pk.sign_count || 0);
  if (prevCnt > 0 && newCnt > 0 && newCnt <= prevCnt) return jsonRes({ error: 'Passkey counter anomaly' }, 401, req);
  const cHash = new Uint8Array(await crypto.subtle.digest('SHA-256', rawCd));
  const payload = new Uint8Array(authData.length + cHash.length);
  payload.set(authData, 0); payload.set(cHash, authData.length);
  const alg = Number(pk.algorithm || -7), key = await importPubKey(fromB64u(pk.public_key_spki), alg), rawSig = fromB64u(cred.response.signature);
  let ok = false;
  if (alg === -7) { const p1363 = derToP1363(rawSig, 32); if (p1363) ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, p1363, payload); }
  else if (alg === -257) ok = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, rawSig, payload);
  if (!ok) { await failAuth(req, env, 'Bad Passkey sig'); return jsonRes({ error: 'Signature verification failed' }, 401, req); }
  await env.DB.prepare('UPDATE passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?').bind(Math.max(newCnt, prevCnt), Date.now(), pk.id).run();
  await clearRL(req, env);
  await logAudit(req, env, 'AUTH_LOGIN_PASSKEY', `Signed in via "${pk.label}"`);
  return issueSession(req, url, env, `passkey:${pk.label}`);
}

async function importPubKey(spki, alg) {
  if (alg === -7) return crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (alg === -257) return crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  throw new Error(`Unsupported alg ${alg}`);
}
function derToP1363(der, len = 32) {
  if (!der || der.length < 8 || der[0] !== 0x30) return null;
  let o = 2 + (der[1] & 0x80 ? (der[1] & 0x7f) : 0);
  if (der[o] !== 2) return null;
  const rl = der[o + 1], r = der.slice(o + 2, o + 2 + rl); o += 2 + rl;
  if (der[o] !== 2) return null;
  const sl = der[o + 1], s = der.slice(o + 2, o + 2 + sl);
  const out = new Uint8Array(len * 2);
  const put = (src, pos) => { const t = src.length > len ? src.slice(src.length - len) : src; out.set(t, pos + len - t.length); };
  put(r, 0); put(s, len); return out;
}
function extractSpkiFromAttestation(att) {
  try {
    const ad = cbor(att).value.authData;
    if (!ad || ad.length < 55 || (ad[32] & 0x40) === 0) return null;
    const cidLen = new DataView(ad.buffer, ad.byteOffset, ad.byteLength).getUint16(53, false);
    const k = cbor(ad.slice(55 + cidLen)).value, alg = Number(k[3] || -7);
    if (k[1] === 2 && k[-1] === 1 && k[-2] && k[-3]) {
      const hdr = new Uint8Array([0x30,0x59,0x30,0x13,0x06,0x07,0x2a,0x86,0x48,0xce,0x3d,0x02,0x01,0x06,0x08,0x2a,0x86,0x48,0xce,0x3d,0x03,0x01,0x07,0x03,0x42,0x00,0x04]);
      const spki = new Uint8Array(hdr.length + 64);
      spki.set(hdr, 0);
      spki.set(k[-2].slice(-32), hdr.length + 32 - Math.min(k[-2].length, 32));
      spki.set(k[-3].slice(-32), hdr.length + 64 - Math.min(k[-3].length, 32));
      return { spkiB64: toB64u(spki), alg };
    }
    return null;
  } catch { return null; }
}
function cbor(buf, o = 0) {
  const b = buf[o++], m = b >> 5, info = b & 0x1f;
  const u = () => info < 24 ? info : info === 24 ? buf[o++] : info === 25 ? (o += 2, (buf[o - 2] << 8) | buf[o - 1]) : (o += 4, new DataView(buf.buffer, buf.byteOffset + o - 4, 4).getUint32(0, false));
  if (m === 0) return { value: u(), offset: o };
  if (m === 1) return { value: -1 - u(), offset: o };
  if (m === 2) { const l = u(); return { value: buf.slice(o, o + l), offset: o + l }; }
  if (m === 3) { const l = u(); return { value: dec.decode(buf.slice(o, o + l)), offset: o + l }; }
  if (m === 4) { const l = u(), a = []; for (let i = 0; i < l; i++) { const r = cbor(buf, o); a.push(r.value); o = r.offset; } return { value: a, offset: o }; }
  if (m === 5) { const l = u(), obj = {}; for (let i = 0; i < l; i++) { const k = cbor(buf, o), v = cbor(buf, k.offset); obj[k.value] = v.value; o = v.offset; } return { value: obj, offset: o }; }
  if (m === 7) return { value: info === 21 ? true : info === 20 ? false : null, offset: o };
  throw new Error('CBOR');
}

function sanitizeHtml(html) {
  if (!html || typeof html !== 'string') return '';
  const safeCss = new Set(['color','background','background-color','text-align','font-family','font-size','font-weight','font-style','text-decoration','line-height','letter-spacing','border-left','border-color','border-width','border-radius','padding','padding-left','padding-right','padding-top','padding-bottom','margin','margin-top','margin-bottom','max-width','width','display']);
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<(?:object|embed|applet|form|base|meta|link|title)\b[^>]*>[\s\S]*?<\/(?:object|embed|applet|form|title)>/gi, '')
    .replace(/<(?:object|embed|applet|base|meta|link|input|button)\b[^>]*\/?>/gi, '')
    .replace(/<iframe\b([^>]*)>[\s\S]*?<\/iframe>/gi, (_, a) => {
      const m = a.match(/\bsrc\s*=\s*(['"])(https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\/[^'"]+)\1/i);
      return m ? `<iframe src="${escapeAttr(m[2])}" loading="lazy" allowfullscreen class="w-full aspect-video rounded-2xl border border-hairline my-4"></iframe>` : '';
    })
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|src|xlink:href|poster)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html|data:application)[^"']*\2/gi, '$1="#"')
    .replace(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (_, q, css) => {
      const clean = css.split(';').map(d => {
        const i = d.indexOf(':'); if (i <= 0) return '';
        const p = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim();
        return safeCss.has(p) && !/url\s*\(|expression\s*\(|javascript:|behavior:|@import/i.test(v) ? `${p}: ${v.replace(/"/g, "'")}` : '';
      }).filter(Boolean).join('; ');
      return clean ? ` style=${q}${clean}${q}` : '';
    }).trim();
}
function sanitizeSvg(s) {
  return String(s || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '').replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
}
function normId(raw, prefix) {
  const c = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return c || `${prefix}-${Date.now().toString(36)}`;
}

async function handleSaveContent(req, env, kind) {
  if (!ALLOWED_KINDS.has(kind) || !env.DB) return jsonRes({ error: 'Invalid collection' }, 400, req);
  const b = await readJson(req);
  if (!b || typeof b !== 'object') return jsonRes({ error: 'Invalid JSON' }, 400, req);
  const now = Date.now(), id = normId(b.id || b.slug || b.title_en, kind.slice(0, -1));
  const pub = b.published === false || b.published === 0 ? 0 : 1;
  const date = String(b.date || new Date().toISOString().slice(0, 10)).slice(0, 20);
  const item = { ...b, id, slug: b.slug || id, date, published: pub === 1, updated_at: now, source: 'studio' };
  for (const f of ['content_mm', 'content_en', 'excerpt_mm', 'excerpt_en', 'abstract_mm', 'abstract_en']) {
    if (typeof item[f] === 'string') item[f] = sanitizeHtml(item[f]);
  }
  for (const f of ['title_mm', 'title_en', 'category_mm', 'category_en', 'author', 'author_mm', 'author_en', 'location_mm', 'location_en']) {
    if (typeof item[f] === 'string') item[f] = item[f].replace(/<[^>]*>/g, '').trim();
  }
  const ex = await env.DB.prepare(`SELECT created_at FROM ${kind} WHERE id = ?`).bind(id).first();
  item.created_at = ex?.created_at || now;
  if (kind === 'articles') {
    await env.DB.prepare('INSERT OR REPLACE INTO articles (id, payload, published, featured, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, JSON.stringify(item), pub, item.featured ? 1 : 0, date, item.created_at, now).run();
  } else {
    await env.DB.prepare(`INSERT OR REPLACE INTO ${kind} (id, payload, published, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, JSON.stringify(item), pub, date, item.created_at, now).run();
  }
  await env.DB.prepare('DELETE FROM deleted_items WHERE kind = ? AND id = ?').bind(kind, id).run();
  await logAudit(req, env, 'CONTENT_SAVED', `${kind}:${id} (${pub ? 'published' : 'draft'})`);
  return jsonRes({ ok: true, id, kind, item }, 200, req);
}
async function handleDeleteContent(req, env, kind, id) {
  if (!ALLOWED_KINDS.has(kind) || !id) return jsonRes({ error: 'Invalid target' }, 400, req);
  await env.DB.prepare(`DELETE FROM ${kind} WHERE id = ?`).bind(id).run();
  await env.DB.prepare('INSERT OR REPLACE INTO deleted_items (kind, id, deleted_at) VALUES (?, ?, ?)').bind(kind, id, Date.now()).run();
  await logAudit(req, env, 'CONTENT_DELETED', `${kind}:${id}`);
  return jsonRes({ ok: true, kind, id }, 200, req);
}
async function handleRestoreContent(req, env, kind, id) {
  if (!ALLOWED_KINDS.has(kind) || !id) return jsonRes({ error: 'Invalid target' }, 400, req);
  await env.DB.prepare('DELETE FROM deleted_items WHERE kind = ? AND id = ?').bind(kind, id).run();
  await logAudit(req, env, 'CONTENT_RESTORED', `${kind}:${id}`);
  return jsonRes({ ok: true, kind, id }, 200, req);
}
async function handleMediaUpload(req, url, env) {
  if (!env.CDN_BUCKET) return jsonRes({ error: 'R2 not configured' }, 500, req);
  if (!(req.headers.get('content-type') || '').toLowerCase().includes('multipart/form-data')) return jsonRes({ error: 'Expected multipart/form-data' }, 400, req);
  const form = await req.formData(), file = form.get('file'), folder = String(form.get('folder') || 'media').toLowerCase();
  if (!file || typeof file === 'string') return jsonRes({ error: 'No file' }, 400, req);
  if (file.size > MAX_UPLOAD_BYTES) return jsonRes({ error: 'Exceeds 25 MB' }, 413, req);
  const raw = (file.name || 'file.bin').split('/').pop().split('\\').pop();
  const ext = (raw.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (!new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'pdf', 'md']).has(ext)) return jsonRes({ error: `Unsupported .${ext}` }, 400, req);
  const base = raw.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'file';
  const name = `${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}-${base}.${ext}`;
  const isDoc = ext === 'pdf' || ext === 'md' || folder === 'downloads';
  const key = `${isDoc ? 'downloads/uploads' : 'media/images'}/${name}`;
  let bytes = await file.arrayBuffer(), ct = file.type || 'application/octet-stream';
  if (ext === 'svg') { bytes = enc.encode(sanitizeSvg(dec.decode(bytes))).buffer; ct = 'image/svg+xml; charset=utf-8'; }
  else if (ext === 'pdf') ct = 'application/pdf';
  else if (ext === 'md') ct = 'text/markdown; charset=utf-8';
  await env.CDN_BUCKET.put(key, bytes, { httpMetadata: { contentType: ct, cacheControl: 'public, max-age=31536000, immutable' } });
  const publicUrl = `/${key}`;
  await logAudit(req, env, 'MEDIA_UPLOADED', `${key} (${file.size} bytes)`);
  return jsonRes({ ok: true, key, url: publicUrl, fullUrl: `https://${getEffectiveHost(req, url)}${publicUrl}`, contentType: ct, size: file.size }, 200, req);
}

async function getPublicFeed(env) {
  const out = { articles: [], posts: [], publications: [], deleted: { articles: [], posts: [], publications: [] }, updatedAt: Date.now() };
  if (!env.DB) return out;
  try {
    const [a, p, u, d] = await Promise.all([
      env.DB.prepare('SELECT payload FROM articles WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT payload FROM posts WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT payload FROM publications WHERE published = 1 ORDER BY date DESC, updated_at DESC').all(),
      env.DB.prepare('SELECT kind, id FROM deleted_items').all()
    ]);
    out.articles = (a.results || []).map(r => safeJson(r.payload)).filter(Boolean);
    out.posts = (p.results || []).map(r => safeJson(r.payload)).filter(Boolean);
    out.publications = (u.results || []).map(r => safeJson(r.payload)).filter(Boolean);
    for (const row of d.results || []) if (out.deleted[row.kind]) out.deleted[row.kind].push(row.id);
  } catch (e) { console.error('getPublicFeed:', e); }
  return out;
}
async function getAdminItems(env) {
  if (!env.DB) return { articles: [], posts: [], publications: [], deleted: [] };
  const [a, p, u, d] = await Promise.all([
    env.DB.prepare('SELECT payload FROM articles ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT payload FROM posts ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT payload FROM publications ORDER BY date DESC, updated_at DESC').all(),
    env.DB.prepare('SELECT kind, id, deleted_at FROM deleted_items ORDER BY deleted_at DESC').all()
  ]);
  return {
    articles: (a.results || []).map(r => safeJson(r.payload)).filter(Boolean),
    posts: (p.results || []).map(r => safeJson(r.payload)).filter(Boolean),
    publications: (u.results || []).map(r => safeJson(r.payload)).filter(Boolean),
    deleted: d.results || []
  };
}
function mergeItems(stat, d1, dels) {
  const ds = new Set(dels || []), map = new Map();
  for (const i of d1 || []) if (i?.id && !ds.has(i.id)) map.set(i.id, i);
  for (const i of stat || []) if (i?.id && !ds.has(i.id) && !map.has(i.id)) map.set(i.id, i);
  return Array.from(map.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
async function serveMergedDataJson(req, url, env) {
  let stat = [];
  if (env.ASSETS) { const r = await env.ASSETS.fetch(req); if (r.ok) { try { const j = await r.json(); if (Array.isArray(j)) stat = j; } catch {} } }
  const f = await getPublicFeed(env);
  const k = url.pathname === '/data/articles.json' ? 'articles' : url.pathname === '/data/posts.json' ? 'posts' : 'publications';
  return new Response(JSON.stringify(mergeItems(stat, f[k], f.deleted[k])), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, must-revalidate', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' }
  });
}
async function serveR2Media(req, url, env) {
  const obj = await env.CDN_BUCKET.get(url.pathname.replace(/^\//, ''), { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response('Media not found', { status: 404 });
  const h = new Headers(); obj.writeHttpMetadata(h);
  h.set('ETag', obj.httpEtag); h.set('Access-Control-Allow-Origin', '*'); h.set('X-Content-Type-Options', 'nosniff');
  h.set('Cache-Control', 'public, max-age=31536000, immutable');
  if ((h.get('Content-Type') || '').includes('svg')) h.set('Content-Security-Policy', 'sandbox');
  if (req.headers.has('range')) h.set('Accept-Ranges', 'bytes');
  return new Response(obj.body, { status: obj.body ? (req.headers.has('range') ? 206 : 200) : 304, headers: h });
}
async function serveR2Asset(req, url, env) {
  try {
    const obj = await env.CDN_BUCKET.get(url.pathname.replace(/^\//, ''), { range: req.headers, onlyIf: req.headers });
    if (obj) {
      const h = new Headers(); obj.writeHttpMetadata(h);
      h.set('ETag', obj.httpEtag); h.set('Access-Control-Allow-Origin', '*'); h.set('X-Content-Type-Options', 'nosniff');
      h.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (req.headers.has('range')) h.set('Accept-Ranges', 'bytes');
      return new Response(obj.body, { status: obj.body ? (req.headers.has('range') ? 206 : 200) : 304, headers: h });
    }
  } catch {}
  return null;
}
async function handleArticlePage(req, url, env) {
  const id = url.searchParams.get('id'), ua = (req.headers.get('user-agent') || '').toLowerCase();
  const isBot = /telegrambot|twitterbot|facebookexternalhit|whatsapp|meta-externalagent|slackbot|discordbot|linkedinbot|viber/i.test(ua);
  const resp = env.ASSETS ? await env.ASSETS.fetch(new Request(new URL('/article.html', url), { headers: req.headers })) : null;
  if (!resp) return null;
  if (!isBot) return decorateHtml(resp, url, false);
  let art = null;
  if (env.DB) { try { const r = await env.DB.prepare('SELECT payload FROM articles WHERE id = ? AND published = 1').bind(id).first(); if (r) art = safeJson(r.payload); } catch {} }
  if (!art && env.ASSETS) {
    try { const r = await env.ASSETS.fetch(new Request(new URL('/data/articles.json', url))); if (r.ok) { const l = await r.json(); if (Array.isArray(l)) art = l.find(a => a.id === id || a.slug === id); } } catch {}
  }
  if (!art) return decorateHtml(resp, url, false);
  const title = (art.title_mm || art.title_en || 'စာတမ်း') + ' — ထက် (Htet Official)';
  const excerpt = (art.excerpt_mm || art.excerpt_en || '').replace(/<[^>]*>/g, '').replace(/[\r\n]+/g, ' ').trim();
  const rawImg = art.image || art.cover_image || 'assets/images/phoenix-from-ashes-cover.jpg';
  const imgUrl = rawImg.startsWith('http') ? rawImg : `${url.origin}/${rawImg.replace(/^\//, '')}`;
  const canon = `${url.origin}/article.html?id=${encodeURIComponent(id)}`;
  let html = await resp.text();
  html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${canon}">`)
    .replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeAttr(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeAttr(excerpt)}">`)
    .replace(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${imgUrl}">`)
    .replace(/<meta property="og:image:secure_url" content="[^"]*">/i, `<meta property="og:image:secure_url" content="${imgUrl}">`)
    .replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${canon}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeAttr(title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeAttr(excerpt)}">`)
    .replace(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${imgUrl}">`);
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': SECURITY_CSP, 'X-Content-Type-Options': 'nosniff', 'X-Edge-Worker': 'active-og-injected' } });
}
function decorateHtml(resp, url, noIndex) {
  const h = new Headers(resp.headers);
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Content-Security-Policy', SECURITY_CSP);
  h.set('Content-Type', 'text/html; charset=utf-8');
  if (noIndex || url.pathname.startsWith('/studio')) { h.set('X-Robots-Tag', 'noindex, nofollow, noarchive'); h.set('Cache-Control', 'no-store'); }
  return new Response(resp.body, { status: resp.status, headers: h });
}
function decorateAsset(resp, url) {
  const h = new Headers(resp.headers);
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Content-Security-Policy', SECURITY_CSP);
  if (url.pathname.startsWith('/studio')) { h.set('X-Robots-Tag', 'noindex, nofollow, noarchive'); h.set('Cache-Control', 'no-store'); }
  else if (url.pathname === '/sw.js' || url.pathname === '/js/theme-init.js') h.set('Cache-Control', 'public, max-age=0, must-revalidate');
  else if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) { h.set('Access-Control-Allow-Origin', '*'); h.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400'); }
  return new Response(resp.body, { status: resp.status, headers: h });
}
async function logAudit(req, env, event, details = '') {
  if (!env.DB) return;
  try { await env.DB.prepare('INSERT INTO audit_logs (event, ip_hash, ua, details, created_at) VALUES (?, ?, ?, ?, ?)').bind(event, await ipHashOf(req), String(req.headers.get('User-Agent') || '').slice(0, 140), String(details).slice(0, 240), Date.now()).run(); } catch {}
}
function corsHeaders(req) {
  const origin = req.headers.get('Origin') || '';
  const h = { Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With' };
  if (isOriginAllowed(origin)) { h['Access-Control-Allow-Origin'] = origin; h['Access-Control-Allow-Credentials'] = 'true'; }
  return h;
}
function jsonRes(data, status, req, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive', ...corsHeaders(req), ...extra } });
}
async function readJson(req) { try { return await req.json(); } catch { return null; } }
function safeJson(s) { try { return JSON.parse(s); } catch { return null; } }
function timingSafeEq(a, b) { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
function toHex(b) { return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); }
function fromHex(h) { const o = new Uint8Array(h.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16); return o; }
function toB64u(b) { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
function fromB64u(s) { const b = atob((s + (s.length % 4 === 0 ? '' : '='.repeat(4 - s.length % 4))).replace(/-/g, '+').replace(/_/g, '/')); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
function escapeHtml(s) { return s ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : ''; }
function escapeAttr(s) { return s ? s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : ''; }
