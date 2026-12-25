/**
 * Htet Official Worker — Password Hashing (OWASP PBKDF2 600k), HMAC, Telegram Auth & TOTP
 */
import { enc, toHex, fromHex, timingSafeEq, safeJson } from './utils.js';

export async function derivePbkdf2x6(txt, saltBytes) {
  let material = enc.encode(txt);
  for (let round = 0; round < 6; round++) {
    const k = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
    material = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' }, k, 256));
  }
  return material;
}

export async function hashPbkdf2(txt) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2x6(txt, salt);
  return `pbkdf2_sha256_x6$600000$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyPbkdf2(cand, stored) {
  const p = (stored || '').split('$');
  if (!cand || p.length !== 4) return false;
  const salt = fromHex(p[2]);
  const exp = fromHex(p[3]);
  if (p[0] === 'pbkdf2_sha256_x6') {
    const derived = await derivePbkdf2x6(cand, salt);
    return timingSafeEq(derived, exp);
  }
  if (p[0] !== 'pbkdf2_sha256') return false;
  const k = await crypto.subtle.importKey('raw', enc.encode(cand), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: Math.min(Number(p[1]) || 100000, 100000), hash: 'SHA-256' }, k, exp.length * 8);
  return timingSafeEq(new Uint8Array(bits), exp);
}

export async function hmacSha256Raw(keyBytes, msgStr) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msgStr)));
}

export async function signHmacPayload(secret, dataStr) {
  if (!secret) return '';
  return toHex(await hmacSha256Raw(enc.encode(String(secret)), String(dataStr)));
}

export async function verifyHmacPayload(secret, dataStr, sigHex) {
  if (!secret || !sigHex || !/^[0-9a-f]+$/i.test(sigHex)) return false;
  const expected = await hmacSha256Raw(enc.encode(String(secret)), String(dataStr));
  return timingSafeEq(expected, fromHex(sigHex.toLowerCase()));
}

export async function verifyTelegramWebAppInitData(initData, botToken, maxAgeSec = 86400) {
  if (!initData || !botToken) return { ok: false, error: 'Missing initData or bot token' };
  const params = new URLSearchParams(String(initData));
  const hashHex = params.get('hash') || '';
  if (!/^[0-9a-f]{64}$/i.test(hashHex)) return { ok: false, error: 'Invalid Telegram initData hash' };
  const authDate = Number(params.get('auth_date') || 0);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authDate || Math.abs(nowSec - authDate) > maxAgeSec) {
    return { ok: false, error: 'Telegram session expired — reopen Mini App' };
  }
  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k !== 'hash') pairs.push(`${k}=${v}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');
  const secretKey = await hmacSha256Raw(enc.encode('WebAppData'), String(botToken));
  const computed = await hmacSha256Raw(secretKey, dataCheckString);
  if (!timingSafeEq(computed, fromHex(hashHex.toLowerCase()))) {
    return { ok: false, error: 'Telegram initData signature mismatch' };
  }
  const user = safeJson(params.get('user') || '');
  if (!user || !user.id) return { ok: false, error: 'Missing Telegram user payload' };
  return { ok: true, user, authDate, queryId: params.get('query_id') || '' };
}

export async function verifyTelegramWidgetAuth(payload, botToken, maxAgeSec = 86400) {
  if (!payload || !payload.id || !botToken) return { ok: false, error: 'Invalid widget auth payload' };
  const hashHex = String(payload.hash || '');
  if (!/^[0-9a-f]{64}$/i.test(hashHex)) return { ok: false, error: 'Invalid Telegram widget signature' };
  const authDate = Number(payload.auth_date || 0);
  if (!authDate || Math.abs(Math.floor(Date.now() / 1000) - authDate) > maxAgeSec) {
    return { ok: false, error: 'Telegram login expired' };
  }
  const fields = ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date'];
  const checkPairs = fields
    .filter(k => payload[k] !== undefined && payload[k] !== null && String(payload[k]) !== '')
    .sort()
    .map(k => `${k}=${payload[k]}`);
  const secretDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(botToken))));
  const computed = await hmacSha256Raw(secretDigest, checkPairs.join('\n'));
  if (!timingSafeEq(computed, fromHex(hashHex.toLowerCase()))) {
    return { ok: false, error: 'Telegram Login Widget verification failed' };
  }
  return {
    ok: true,
    user: {
      id: payload.id,
      first_name: String(payload.first_name || 'Reader'),
      last_name: String(payload.last_name || ''),
      username: String(payload.username || ''),
      photo_url: String(payload.photo_url || '')
    }
  };
}

const B32_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(len = 20) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => B32_ALPHA[b & 31]).join('');
}

function base32ToBytes(b32 = '') {
  const clean = String(b32).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let val = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32_ALPHA.indexOf(ch);
    if (idx < 0) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function computeTotpAt(secretB32, counter) {
  const key = await crypto.subtle.importKey('raw', base32ToBytes(secretB32), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const off = h[19] & 0x0f;
  const code = (((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % 1000000;
  return String(code).padStart(6, '0');
}

export async function verifyTotpCode(secretB32, userCode, windowSteps = 1) {
  const clean = String(userCode || '').replace(/\s+/g, '');
  if (!secretB32 || !/^\d{6}$/.test(clean)) return false;
  const step = Math.floor(Date.now() / 30000);
  for (let d = -windowSteps; d <= windowSteps; d++) {
    const expected = await computeTotpAt(secretB32, step + d);
    if (timingSafeEq(enc.encode(expected), enc.encode(clean))) return true;
  }
  return false;
}
