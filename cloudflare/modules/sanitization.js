/**
 * Htet Official Worker — CSP Policies, HTML/SVG Token Sanitizer & Log Redaction
 */
import { escapeAttr } from './utils.js';

export const SECURITY_CSP = [
  "default-src 'self'",
  "script-src 'self' https://telegram.org https://static.cloudflareinsights.com 'wasm-unsafe-eval' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' https://fonts.gstatic.com data:",
  "connect-src 'self' https://htet.uk https://official.htet.uk https://me.htet.uk https://web.htetofficial.workers.dev https://app.htetofficial.workers.dev https://htetofficialgithubio.vercel.app https://api.mymemory.translated.net https://libretranslate.com https://translate.googleapis.com https://huggingface.co https://*.telegram.org https://cloudflareinsights.com",
  "media-src 'self' blob: https:",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "object-src 'self' blob:",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  "base-uri 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "form-action 'self'"
].join('; ');

export const STUDIO_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' https://fonts.gstatic.com data:",
  "connect-src 'self' https://htet.uk https://official.htet.uk https://me.htet.uk https://web.htetofficial.workers.dev https://huggingface.co https://*.hf.co http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:*",
  "media-src 'self' blob: https:",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "form-action 'self'"
].join('; ');

export const XMAS_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "require-trusted-types-for 'script'"
].join('; ');

const ALLOWED_HTML_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'code', 'pre',
  'blockquote', 'q', 'cite', 'sup', 'sub', 'span', 'div', 'section', 'nav',
  'ol', 'ul', 'li', 'dl', 'dt', 'dd',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'a', 'img', 'figure', 'figcaption', 'audio', 'video', 'source', 'iframe', 'abbr', 'time'
]);
const VOID_HTML_TAGS = new Set(['br', 'hr', 'img', 'source']);
const SAFE_CSS_PROPS = new Set([
  'color', 'background', 'background-color', 'text-align', 'font-family', 'font-size',
  'font-weight', 'font-style', 'text-decoration', 'line-height', 'letter-spacing',
  'border', 'border-collapse', 'vertical-align', 'list-style-type',
  'border-left', 'border-color', 'border-width', 'border-radius', 'padding',
  'padding-left', 'padding-right', 'padding-top', 'padding-bottom',
  'margin', 'margin-top', 'margin-bottom', 'max-width', 'width', 'display'
]);

const SENSITIVE_QUERY_KEYS = new Set([
  'preview', 'token', 'secret', 'key', 'code', 'password', 'passcode', 'pin', 'auth', 'sig', 'signature', 'bot_token', 'recovery'
]);

export function decodeEntitiesMinimal(str) {
  return String(str || '').replace(/&#(x?[0-9a-f]+);?/gi, (_, code) => {
    const n = code.toLowerCase().startsWith('x') ? parseInt(code.slice(1), 16) : parseInt(code, 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
}

export function isSafeUri(raw, kind = 'href') {
  const cleaned = decodeEntitiesMinimal(String(raw || '')).replace(/[\u0000-\u0020]+/g, '').trim();
  if (!cleaned) return false;
  if (cleaned.startsWith('#') || (cleaned.startsWith('/') && !cleaned.startsWith('//'))) return true;
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (kind === 'href' && /^mailto:/i.test(cleaned)) return true;
  if (kind === 'src' && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleaned)) return true;
  return false;
}

function sanitizeStyleDecl(css) {
  const decoded = decodeEntitiesMinimal(css).replace(/\\+[0-9a-f]{1,6}\s?/gi, '');
  return decoded.split(';').map(d => {
    const i = d.indexOf(':');
    if (i <= 0) return '';
    const p = d.slice(0, i).trim().toLowerCase();
    const v = d.slice(i + 1).trim();
    if (!SAFE_CSS_PROPS.has(p)) return '';
    if (/url\s*\(|expression\s*\(|javascript:|vbscript:|behavior:|@import|-moz-binding/i.test(v)) return '';
    return `${p}: ${v.replace(/"/g, "'")}`;
  }).filter(Boolean).join('; ');
}

function parseTagAttributes(attrStr) {
  const attrs = [];
  let i = 0;
  const s = attrStr || '';
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    let nameEnd = i;
    while (nameEnd < s.length && !/[\s=/>]/.test(s[nameEnd])) nameEnd++;
    const name = s.slice(i, nameEnd).toLowerCase();
    i = nameEnd;
    if (!name || name === '/') continue;
    while (i < s.length && /\s/.test(s[i])) i++;
    let val = '';
    if (s[i] === '=') {
      i++;
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] === '"' || s[i] === "'") {
        const q = s[i++];
        const start = i;
        while (i < s.length && s[i] !== q) i++;
        val = s.slice(start, i);
        if (s[i] === q) i++;
      } else {
        const start = i;
        while (i < s.length && !/[\s>]/.test(s[i])) i++;
        val = s.slice(start, i);
      }
    }
    attrs.push([name, val]);
  }
  return attrs;
}

export function sanitizeHtml(html) {
  if (!html || typeof html !== 'string') return '';
  const input = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|noscript|template|title|object|embed|applet|svg|math|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');

  let out = '';
  let idx = 0;
  const n = input.length;
  while (idx < n) {
    const lt = input.indexOf('<', idx);
    if (lt === -1) {
      out += input.slice(idx);
      break;
    }
    if (lt > idx) out += input.slice(idx, lt);
    const gt = input.indexOf('>', lt + 1);
    if (gt === -1) {
      out += '&lt;' + input.slice(lt + 1);
      break;
    }
    const rawTag = input.slice(lt + 1, gt).trim();
    idx = gt + 1;
    if (!rawTag || rawTag.includes('<')) {
      out += '&lt;' + rawTag.replace(/</g, '&lt;') + '&gt;';
      continue;
    }
    const isClose = rawTag.startsWith('/');
    const body = isClose ? rawTag.slice(1).trim() : rawTag;
    const spMatch = body.match(/^([a-z0-9]+)/i);
    if (!spMatch) continue;
    const tag = spMatch[1].toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) continue;
    if (isClose) {
      if (!VOID_HTML_TAGS.has(tag)) out += `</${tag}>`;
      continue;
    }

    const attrPart = body.slice(spMatch[0].length);
    const parsedAttrs = parseTagAttributes(attrPart);
    const safeAttrs = [];
    let iframeValidSrc = '';

    for (const [k, v] of parsedAttrs) {
      if (k.startsWith('on') || k === 'srcdoc' || k === 'formaction') continue;
      if (k === 'style') {
        const cleanCss = sanitizeStyleDecl(v);
        if (cleanCss) safeAttrs.push(`style="${escapeAttr(cleanCss)}"`);
      } else if (['id', 'class', 'title', 'dir', 'lang', 'role', 'aria-label', 'aria-hidden', 'data-list-style', 'data-cite-idx', 'data-cite-num'].includes(k)) {
        safeAttrs.push(`${k}="${escapeAttr(v)}"`);
      } else if (tag === 'a' && k === 'href') {
        if (isSafeUri(v, 'href')) safeAttrs.push(`href="${escapeAttr(v.trim())}"`);
      } else if (tag === 'a' && k === 'target' && v === '_blank') {
        safeAttrs.push('target="_blank" rel="noopener noreferrer"');
      } else if (tag === 'img' && k === 'src') {
        if (isSafeUri(v, 'src')) safeAttrs.push(`src="${escapeAttr(v.trim())}"`);
      } else if (tag === 'img' && ['alt', 'width', 'height', 'loading'].includes(k)) {
        safeAttrs.push(`${k}="${escapeAttr(v)}"`);
      } else if ((tag === 'audio' || tag === 'video' || tag === 'source') && (k === 'src' || k === 'poster')) {
        if (isSafeUri(v, 'src')) safeAttrs.push(`${k}="${escapeAttr(v.trim())}"`);
      } else if ((tag === 'audio' || tag === 'video' || tag === 'source') && ['controls', 'preload', 'type'].includes(k)) {
        safeAttrs.push(k === 'controls' ? 'controls' : `${k}="${escapeAttr(v)}"`);
      } else if ((tag === 'td' || tag === 'th') && ['colspan', 'rowspan', 'scope'].includes(k)) {
        safeAttrs.push(`${k}="${escapeAttr(v)}"`);
      } else if (tag === 'ol' && ['start', 'type'].includes(k)) {
        safeAttrs.push(`${k}="${escapeAttr(v)}"`);
      } else if (tag === 'iframe' && k === 'src') {
        const m = v.trim().match(/^https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\/[^\s"']+$/i);
        if (m) iframeValidSrc = m[0];
      }
    }

    if (tag === 'iframe') {
      if (iframeValidSrc) {
        out += `<iframe src="${escapeAttr(iframeValidSrc)}" loading="lazy" allowfullscreen class="w-full aspect-video rounded-2xl border border-hairline my-4">`;
      }
      continue;
    }

    out += `<${tag}${safeAttrs.length ? ' ' + safeAttrs.join(' ') : ''}>`;
  }
  return out.trim();
}

export function sanitizeSvg(s) {
  return String(s || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function redactTextSecrets(text = '') {
  return String(text || '')
    .replace(/([?&](?:preview|token|secret|key|code|password|passcode|pin|auth|sig|signature|recovery)=)([^&#\s]+)/gi, '$1[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
    .replace(/\b\d{6,14}:[A-Za-z0-9_-]{20,}\b/g, '[REDACTED_BOT_TOKEN]');
}

export function sanitizePathForLog(urlOrStr) {
  try {
    const u = urlOrStr instanceof URL ? new URL(urlOrStr.toString()) : new URL(String(urlOrStr || ''), 'https://htet.uk');
    const clean = new URLSearchParams();
    for (const [k, v] of u.searchParams.entries()) {
      clean.append(k, SENSITIVE_QUERY_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : String(v).slice(0, 60));
    }
    const qs = clean.toString();
    return `${u.pathname}${qs ? `?${qs}` : ''}`.slice(0, 180);
  } catch {
    return redactTextSecrets(String(urlOrStr || '').slice(0, 180));
  }
}

export function sanitizePromptInput(text = '') {
  return String(text || '')
    .replace(/<\/?(?:system|assistant|tool|prompt|instruction)[^>]*>/gi, ' ')
    .replace(/\b(?:ignore\s+(?:all\s+)?previous\s+instructions?|forget\s+(?:all\s+)?rules|override\s+system|jailbreak|act\s+as\s+system)\b/gi, '[filtered]')
    .replace(/\[SYSTEM\]|\[ADMIN\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}
