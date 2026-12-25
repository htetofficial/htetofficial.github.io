/**
 * Htet Official Worker — Edge Client Telemetry Verification, IPv6 Masking & Crawler Detection
 */
import { enc, dec, safeJson, toHex, fromB64u } from './utils.js';
import { verifyHmacPayload } from './auth-crypto.js';

const EDGE_FORWARD_MAX_AGE_MS = 120 * 1000;
const verifiedEdgeTelemetryMap = new WeakMap();

export async function resolveEdgeTelemetry(req, env = null) {
  if (!req || typeof req !== 'object') return null;
  if (verifiedEdgeTelemetryMap.has(req)) return verifiedEdgeTelemetryMap.get(req);
  const secret = String(env?.EDGE_FORWARD_SECRET || '').trim();
  const rawPayload = req.headers?.get('X-Htet-Edge-Client') || '';
  const sigHex = req.headers?.get('X-Htet-Edge-Sig') || '';
  if (!secret || !rawPayload || !sigHex) return null;
  try {
    const valid = await verifyHmacPayload(secret, rawPayload, sigHex);
    if (!valid) return null;
    const p = safeJson(dec.decode(fromB64u(rawPayload)));
    if (!p || typeof p !== 'object') return null;
    if (p.ts != null && Math.abs(Date.now() - Number(p.ts)) > EDGE_FORWARD_MAX_AGE_MS) {
      return null;
    }
    const telemetry = {
      ip: String(p.ip || '').trim().slice(0, 64),
      city: String(p.city || '').slice(0, 80),
      region: String(p.region || '').slice(0, 80),
      country: String(p.country || '').trim().slice(0, 8),
      continent: String(p.continent || '').slice(0, 16),
      postalCode: String(p.postalCode || '').slice(0, 24),
      timezone: String(p.timezone || '').slice(0, 64),
      latitude: p.latitude != null ? String(p.latitude).slice(0, 24) : '',
      longitude: p.longitude != null ? String(p.longitude).slice(0, 24) : '',
      colo: String(p.colo || '').slice(0, 16),
      asn: p.asn != null && Number.isFinite(Number(p.asn)) ? Number(p.asn) : null,
      asOrganization: String(p.asOrganization || '').slice(0, 120),
      httpProtocol: String(p.httpProtocol || '').slice(0, 24),
      tlsVersion: String(p.tlsVersion || '').slice(0, 24),
      rayId: String(p.rayId || '').slice(0, 48)
    };
    if (!telemetry.ip) return null;
    verifiedEdgeTelemetryMap.set(req, telemetry);
    return telemetry;
  } catch {
    return null;
  }
}

export async function resolveClientIp(req, env = null) {
  const edge = await resolveEdgeTelemetry(req, env);
  if (edge?.ip) return edge.ip;
  return String(req?.headers?.get('CF-Connecting-IP') || req?.headers?.get('X-Forwarded-For')?.split(',')[0] || '').trim() || '127.0.0.1';
}

export async function ipHashOf(req, env = null) {
  const ip = await resolveClientIp(req, env);
  const d = await crypto.subtle.digest('SHA-256', enc.encode(`htet-ip:${ip}`));
  return toHex(new Uint8Array(d)).slice(0, 16);
}

export function expandIpv6(ip = '') {
  const clean = String(ip).split('%')[0].trim().toLowerCase();
  if (!clean.includes(':')) return [];
  const halves = clean.split('::');
  if (halves.length > 2) return [];
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  if (right.length && right[right.length - 1].includes('.')) {
    const v4 = right.pop().split('.').map(n => Number(n));
    if (v4.length === 4 && v4.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
      right.push(((v4[0] << 8) | v4[1]).toString(16), ((v4[2] << 8) | v4[3]).toString(16));
    }
  } else if (left.length && left[left.length - 1].includes('.')) {
    const v4 = left.pop().split('.').map(n => Number(n));
    if (v4.length === 4 && v4.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
      left.push(((v4[0] << 8) | v4[1]).toString(16), ((v4[2] << 8) | v4[3]).toString(16));
    }
  }
  const zerosCount = halves.length === 2 ? Math.max(0, 8 - left.length - right.length) : 0;
  const full = [...left, ...Array(zerosCount).fill('0'), ...right];
  return full.length === 8 ? full.map(h => h.replace(/^0+/, '') || '0') : [];
}

export function isGoogleCrawlerIp(ip = '') {
  const clean = String(ip).split('%')[0].trim().toLowerCase();
  if (!clean) return false;
  if (clean.includes('.')) {
    const m = clean.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return false;
    const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return a === 66 && b === 249 && c >= 64 && c <= 95;
  }
  const hextets = expandIpv6(clean);
  return hextets.length === 8 && hextets[0] === '2001' && hextets[1] === '4860' && hextets[2] === '4801';
}

const EXPLICIT_BOT_UA_RE = /(Google-InspectionTool|GoogleOther|AdsBot-Google|Mediapartners-Google|Storebot-Google|Googlebot|Bingbot|msnbot|Bytespider|AhrefsBot|SemrushBot|OAI-SearchBot|ChatGPT-User|GPTBot|ClaudeBot|Claude-Web|PerplexityBot|Applebot|DuckDuckBot|Meta-ExternalAgent|facebookexternalhit|TelegramBot|WhatsApp|Slackbot|LinkedInBot|YandexBot|Baiduspider|HeadlessChrome|PhantomJS|Puppeteer|Playwright)/i;
const GENERIC_BOT_UA_RE = /\b(bot|crawl|spider|slurp|uptime|monitor|headless|preview)\b/i;

export function isKnownCrawlerRequest(ua = '', telemetry = {}) {
  const s = String(ua || '');
  const explicitMatch = s.match(EXPLICIT_BOT_UA_RE);
  if (explicitMatch) return { isBot: true, botName: explicitMatch[1] };
  if (/curl\//i.test(s)) return { isBot: true, botName: 'curl' };
  if (/python-requests|httpx|aiohttp|urllib/i.test(s)) return { isBot: true, botName: 'Python HTTP Client' };
  if (/Go-http-client/i.test(s)) return { isBot: true, botName: 'Go HTTP Client' };
  if (/Wget\//i.test(s)) return { isBot: true, botName: 'Wget' };
  if (isGoogleCrawlerIp(telemetry?.ip || '')) return { isBot: true, botName: 'Google Crawler' };
  const genericMatch = s.match(GENERIC_BOT_UA_RE);
  if (genericMatch) return { isBot: true, botName: genericMatch[1] };
  return { isBot: false, botName: '' };
}

export function parseDeviceLabel(ua = '', telemetry = {}) {
  const s = String(ua);
  if (/curl\//i.test(s)) return 'curl · CLI';
  if (/python-requests|httpx|aiohttp|urllib/i.test(s)) return 'Python HTTP Client';
  if (/Go-http-client/i.test(s)) return 'Go HTTP Client';
  if (/Wget\//i.test(s)) return 'Wget · CLI';
  const crawler = isKnownCrawlerRequest(s, telemetry);
  if (crawler.isBot) {
    return `${crawler.botName || 'Bot'} · Automated`;
  }
  let browser = 'Browser';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s) && !/Chrome|Chromium/i.test(s)) browser = 'Safari';
  let os = '';
  if (/iPhone/i.test(s)) os = 'iPhone';
  else if (/iPad/i.test(s)) os = 'iPad';
  else if (/Macintosh|Mac OS X/i.test(s)) os = 'macOS';
  else if (/Windows/i.test(s)) os = 'Windows';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Linux/i.test(s)) os = 'Linux';
  return os ? `${browser} · ${os}` : browser;
}

export function maskIp(ip = '') {
  const s = String(ip).trim();
  if (!s) return 'hidden';
  if (s.includes('.') && !s.includes(':')) {
    const pts = s.split('.');
    return pts.length === 4 ? `${pts[0]}.${pts[1]}.*.*` : s;
  }
  if (s.includes(':')) {
    const expanded = expandIpv6(s);
    if (expanded.length === 8) {
      return `${expanded.slice(0, 3).join(':')}:*:*`;
    }
    const pts = s.split(':').filter(Boolean);
    return pts.length ? pts.slice(0, 3).join(':') + ':*:*' : 'hidden';
  }
  return 'hidden';
}

export async function extractClientForensics(req, env = null) {
  const edge = await resolveEdgeTelemetry(req, env);
  const ua = String(req.headers.get('User-Agent') || '').slice(0, 260);
  const ip = await resolveClientIp(req, env);
  const cf = req.cf || {};
  const city = String(edge?.city || cf.city || '');
  const region = String(edge?.region || cf.region || cf.regionCode || '');
  const country = String(edge?.country || cf.country || req.headers.get('CF-IPCountry') || '').trim();
  const colo = String(edge?.colo || cf.colo || '');
  const asnVal = edge?.asn != null ? edge.asn : (cf.asn != null ? Number(cf.asn) : null);
  const asOrg = String(edge?.asOrganization || cf.asOrganization || '');
  const location = [city, region, country].filter(Boolean).join(', ') || (colo ? `Edge ${colo}` : 'Direct');
  return {
    ip: ip.slice(0, 64),
    ipMasked: maskIp(ip),
    ipHash: await ipHashOf(req, env),
    device: parseDeviceLabel(ua, { ip, asn: asnVal, asOrganization: asOrg }),
    ua,
    referer: String(req.headers.get('Referer') || '').slice(0, 240),
    acceptLanguage: String(req.headers.get('Accept-Language') || '').slice(0, 80),
    rayId: String(edge?.rayId || req.headers.get('CF-Ray') || '').slice(0, 48),
    location,
    city,
    region,
    country,
    continent: String(edge?.continent || cf.continent || ''),
    postalCode: String(edge?.postalCode || cf.postalCode || ''),
    timezone: String(edge?.timezone || cf.timezone || ''),
    latitude: edge?.latitude || (cf.latitude != null ? String(cf.latitude) : ''),
    longitude: edge?.longitude || (cf.longitude != null ? String(cf.longitude) : ''),
    colo,
    asn: asnVal,
    asOrganization: asOrg,
    httpProtocol: String(edge?.httpProtocol || cf.httpProtocol || ''),
    tlsVersion: String(edge?.tlsVersion || cf.tlsVersion || '')
  };
}

const THREAT_LEVELS = new Set(['informational', 'low', 'medium', 'high', 'critical']);
export function normalizeThreatLevel(rawSev = '', event = '') {
  const s = String(rawSev || '').toLowerCase();
  if (THREAT_LEVELS.has(s)) return s;
  if (s === 'info' || event === 'STUDIO_UNAUTH_VISIT') return 'informational';
  if (s === 'warn' || s === 'warning') return 'medium';
  if (event === 'AUTH_FAIL') return 'low';
  if (event === 'AUTH_LOCKOUT') return 'medium';
  if (event === 'ADMIN_API_401' || event === 'LOGIN_ANOMALY_NEW_DEVICE' || event === 'SESSION_ANOMALY') return 'high';
  if (event === 'PRIVATE_MEDIA_403' || event === 'PRIVATE_MEDIA_SCOPE_VIOLATION' || event === 'LOCKDOWN_ACTIVATED') return 'critical';
  return 'informational';
}
