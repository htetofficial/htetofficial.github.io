/**
 * Htet Official Worker — Temporary Christmas Pocket Money Portal (Security + D1 + Telegram)
 */
import { enc, dec, jsonRes, readJson, readBoundedJson, safeJson, timingSafeEq, toHex, toB64u, fromB64u } from './utils.js';
import { signHmacPayload, verifyHmacPayload } from './auth-crypto.js';
import { ipHashOf, extractClientForensics } from './telemetry.js';

const XMAS_ALLOWED_GENDERS = new Set(['woman', 'man', 'transwoman', 'nonbinary', 'other']);
const XMAS_ALLOWED_PAY_TYPES = new Set([
  'kpay', 'wavepay', 'ayapay', 'cbpay', 'uabpay', 'mytelpay', 'mptmoney', 'promptpay', 'paypal', 'other'
]);
const XMAS_GENDER_LABELS = {
  woman: 'Woman / Female (အမျိုးသမီး)',
  man: 'Man / Male (အမျိုးသား)',
  transwoman: 'Transwoman / Transgirl',
  nonbinary: 'Non-binary / Queer',
  other: 'Other / Self-described'
};
const XMAS_PAY_LABELS = {
  kpay: 'KBZPay (KPay)',
  wavepay: 'WavePay / Wave Money',
  ayapay: 'AYA Pay',
  cbpay: 'CB Pay',
  uabpay: 'UAB Pay',
  mytelpay: 'MytelPay',
  mptmoney: 'MPT Money',
  promptpay: 'PromptPay (Thailand)',
  paypal: 'PayPal / Wise',
  other: 'Other Pay / Bank Transfer'
};
const XMAS_MAX_BODY_BYTES = 8192;
const XMAS_MIN_FORM_WAIT_MS = 1500;
const XMAS_CHALLENGE_TTL_MS = 30 * 60 * 1000;

export function sanitizeXmasText(raw = '', maxLen = 120, allowNewlines = false) {
  let s = String(raw || '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (!allowNewlines) s = s.replace(/[\r\n\t]+/g, ' ');
  else s = s.replace(/\r\n/g, '\n').replace(/\t/g, ' ');
  return s.trim().slice(0, maxLen);
}

export function normalizePayAccount(payType = '', payAccount = '') {
  const pt = String(payType || '').trim().toLowerCase();
  const clean = sanitizeXmasText(payAccount, 80, false);
  if (pt === 'paypal') return clean.toLowerCase().replace(/\s+/g, '');
  let compact = clean.replace(/[\s\-().]+/g, '').toLowerCase();
  if (['kpay', 'wavepay', 'ayapay', 'cbpay', 'uabpay', 'mytelpay', 'mptmoney'].includes(pt)) {
    if (compact.startsWith('+959')) compact = '09' + compact.slice(4);
    else if (compact.startsWith('959') && compact.length >= 10) compact = '09' + compact.slice(3);
  }
  return compact;
}

export function validateChristmasPayload(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Invalid submission payload' };
  }
  const recipientName = sanitizeXmasText(raw.recipient_name ?? raw.name, 80);
  if (recipientName.length < 2) {
    return { ok: false, error: 'နာမည် (အနည်းဆုံး စာလုံး ၂ လုံး) ဖြည့်သွင်းပေးပါ (Name is required)' };
  }
  const gender = String(raw.gender || '').trim().toLowerCase();
  if (!XMAS_ALLOWED_GENDERS.has(gender)) {
    return { ok: false, error: 'Gender ကို ရွေးချယ်ပေးပါ (Please select gender)' };
  }
  const genderCustom = gender === 'other' ? sanitizeXmasText(raw.gender_custom, 60) : '';
  if (gender === 'other' && genderCustom.length < 2) {
    return { ok: false, error: 'အခြား Gender အမည်ကို ဖြည့်သွင်းပေးပါ (Please specify gender)' };
  }
  const payType = String(raw.pay_type || '').trim().toLowerCase();
  if (!XMAS_ALLOWED_PAY_TYPES.has(payType)) {
    return { ok: false, error: 'မုန့်ဖိုးလက်ခံမည့် Pay အမျိုးအစားကို ရွေးချယ်ပေးပါ (Please select Pay type)' };
  }
  const payTypeCustom = payType === 'other' ? sanitizeXmasText(raw.pay_type_custom, 60) : '';
  if (payType === 'other' && payTypeCustom.length < 2) {
    return { ok: false, error: 'အခြား Pay / Bank အမျိုးအစားကို ဖြည့်သွင်းပေးပါ (Please specify Pay method)' };
  }
  const payAccount = sanitizeXmasText(raw.pay_account, 80);
  const compactAcct = payAccount.replace(/[^a-zA-Z0-9@._+\-]/g, '');
  if (payAccount.length < 6 || compactAcct.length < 6) {
    return { ok: false, error: 'Pay ဖုန်းနံပါတ် သို့မဟုတ် အကောင့်နံပါတ် မှန်ကန်စွာ ဖြည့်သွင်းပေးပါ (Valid Pay account is required)' };
  }
  const payAccountName = sanitizeXmasText(raw.pay_account_name, 80);
  const note = sanitizeXmasText(raw.note, 400, true);
  return {
    ok: true,
    data: {
      recipientName,
      gender,
      genderCustom,
      payType,
      payTypeCustom,
      payAccount,
      payAccountName,
      note
    }
  };
}

function getXmasSigningSecret(env) {
  return env?.SESSION_SECRET ? `xmas-v1:${env.SESSION_SECRET}` : '';
}

function defaultChristmasConfig() {
  return {
    isOpen: true,
    title_mm: '🎄 ခရစ်စမတ် မုန့်ဖိုးလက်ဆောင်',
    title_en: '🎄 Christmas Pocket Money Gift',
    message_mm: 'ပျော်ရွှင်ဖွယ် ခရစ်စမတ်နေ့လေး ဖြစ်ပါစေ! နာမည်၊ Gender နှင့် မုန့်ဖိုးလက်ခံယူမည့် Pay အမျိုးအစားကို ဖြည့်သွင်းပေးပါ။',
    message_en: 'Merry Christmas! Please fill in your Name, Gender, and preferred Pay type to receive your Christmas gift.',
    maxClaims: 0,
    expiresAt: 0,
    inviteCodeHash: '',
    updatedAt: 0
  };
}

async function getChristmasConfig(env) {
  const base = defaultChristmasConfig();
  if (env.DB) {
    try {
      const r = await env.DB.prepare("SELECT value, updated_at FROM auth_config WHERE key = 'christmas_config'").first();
      if (r?.value) {
        const parsed = safeJson(r.value);
        if (parsed && typeof parsed === 'object') {
          return { ...base, ...parsed, updatedAt: Number(r.updated_at || parsed.updatedAt || 0) };
        }
      }
    } catch {}
  }
  return base;
}

async function hashInviteCode(code, secret) {
  return await signHmacPayload(secret, `xmas-invite:${String(code || '').trim()}`);
}

async function getChristmasPublicState(env) {
  const cfg = await getChristmasConfig(env);
  let count = 0;
  if (env.DB) {
    try {
      const row = await env.DB.prepare('SELECT COUNT(*) AS c FROM christmas_claims').first();
      count = Number(row?.c || 0);
    } catch {}
  }
  const now = Date.now();
  const expired = cfg.expiresAt > 0 && now > cfg.expiresAt;
  const full = cfg.maxClaims > 0 && count >= cfg.maxClaims;
  const open = Boolean(cfg.isOpen) && !expired && !full;
  return {
    cfg,
    count,
    open,
    reason: !cfg.isOpen ? 'closed' : (expired ? 'expired' : (full ? 'limit_reached' : 'open')),
    remainingSlots: cfg.maxClaims > 0 ? Math.max(0, cfg.maxClaims - count) : null
  };
}

async function verifyChristmasChallengeToken(token, ipHash, secret, env) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { ok: false, error: 'Invalid security token. Please refresh the page.' };
  const [payloadB64, sigHex] = parts;
  if (!await verifyHmacPayload(secret, payloadB64, sigHex)) {
    return { ok: false, error: 'Security token verification failed. Please refresh.' };
  }
  let payload = null;
  try { payload = safeJson(dec.decode(fromB64u(payloadB64))); } catch {}
  if (!payload || !payload.n || !payload.iat || !payload.iph) {
    return { ok: false, error: 'Malformed security token.' };
  }
  if (payload.iph !== ipHash) {
    return { ok: false, error: 'Network context changed. Please reload the page cleanly.' };
  }
  const age = Date.now() - Number(payload.iat);
  if (age < XMAS_MIN_FORM_WAIT_MS) {
    return { ok: false, error: 'Submitting too fast — please review your details for a moment and try again.' };
  }
  if (age > XMAS_CHALLENGE_TTL_MS) {
    return { ok: false, error: 'Form session expired. Please refresh and submit again.' };
  }
  if (env.KV) {
    const nonceKey = `xmas:nonce:${String(payload.n)}`;
    try {
      const used = await env.KV.get(nonceKey);
      if (used) return { ok: false, error: 'Security token already used. Please refresh for a new form session.' };
      await env.KV.put(nonceKey, '1', { expirationTtl: 2100 });
    } catch {}
  }
  return { ok: true };
}

function generateClaimCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const hex = toHex(bytes).toUpperCase();
  return `XMAS-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function createChristmasHandlers({ ensureSiteBackendTables, getAlertConfigInternal, logAudit }) {
  async function sendChristmasClaimTelegram(env, rec) {
    try {
      const cfg = await getAlertConfigInternal(env);
      if (!cfg.tgToken || !cfg.tgChatId) return;
      const gLabel = rec.gender === 'other' && rec.genderCustom
        ? `${XMAS_GENDER_LABELS.other}: ${rec.genderCustom}`
        : (XMAS_GENDER_LABELS[rec.gender] || rec.gender);
      const pLabel = rec.payType === 'other' && rec.payTypeCustom
        ? `${XMAS_PAY_LABELS.other}: ${rec.payTypeCustom}`
        : (XMAS_PAY_LABELS[rec.payType] || rec.payType);
      const ygTime = new Date(rec.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Yangon', hour12: false });
      const lines = [
        `🎄 New Christmas Pocket Money Claim (${rec.claimCode})`,
        `• Name: ${rec.recipientName}`,
        `• Gender: ${gLabel}`,
        `• Pay Type: ${pLabel}`,
        `• Pay Account / Phone: ${rec.payAccount}`,
        rec.payAccountName ? `• Account Holder: ${rec.payAccountName}` : '',
        rec.note ? `• Wish: ${rec.note}` : '',
        `• Country: ${rec.country}${rec.city ? ` (${rec.city})` : ''} · Device: ${rec.device}`,
        `• Time (MMT): ${ygTime}`
      ].filter(Boolean).join('\n');
      await fetch(`https://api.telegram.org/bot${cfg.tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: cfg.tgChatId, text: lines, disable_web_page_preview: true })
      }).catch(() => {});
    } catch {}
  }

  async function handleChristmasChallenge(req, env, extraHdr = {}) {
    await ensureSiteBackendTables(env);
    const secret = getXmasSigningSecret(env);
    if (!secret) return jsonRes({ error: 'Server signing secret is not configured' }, 503, req, extraHdr);

    const ipHash = await ipHashOf(req, env);
    const st = await getChristmasPublicState(env);
    const payloadStr = toB64u(enc.encode(JSON.stringify({ n: crypto.randomUUID(), iat: Date.now(), iph: ipHash })));
    const sig = await signHmacPayload(secret, payloadStr);

    return jsonRes({
      ok: true,
      open: st.open,
      reason: st.reason,
      requiresInviteCode: Boolean(st.cfg.inviteCodeHash),
      count: st.count,
      maxClaims: st.cfg.maxClaims,
      remainingSlots: st.remainingSlots,
      expiresAt: st.cfg.expiresAt,
      title_mm: st.cfg.title_mm,
      title_en: st.cfg.title_en,
      message_mm: st.cfg.message_mm,
      message_en: st.cfg.message_en,
      challengeToken: `${payloadStr}.${sig}`,
      minWaitMs: XMAS_MIN_FORM_WAIT_MS
    }, 200, req, extraHdr);
  }

  async function handleChristmasSubmit(req, env, ctx, extraHdr = {}) {
    await ensureSiteBackendTables(env);
    const secret = getXmasSigningSecret(env);
    if (!secret) return jsonRes({ error: 'Server signing secret is not configured' }, 503, req, extraHdr);

    const ct = (req.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return jsonRes({ error: 'Unsupported Content-Type' }, 415, req, extraHdr);
    }

    const { tooLarge, data: b } = await readBoundedJson(req, XMAS_MAX_BODY_BYTES);
    if (tooLarge) return jsonRes({ error: 'Payload exceeds size limit' }, 413, req, extraHdr);
    if (!b || typeof b !== 'object') return jsonRes({ error: 'Invalid JSON body' }, 400, req, extraHdr);

    if (String(b.website_url || b.company_hp || '').trim().length > 0) {
      if (ctx?.waitUntil) {
        ctx.waitUntil(logAudit(req, env, 'XMAS_HONEYPOT_BOT', 'Blocked automated bot via honeypot field'));
      }
      return jsonRes({ error: 'Invalid submission detected' }, 400, req, extraHdr);
    }

    const ipHash = await ipHashOf(req, env);
    if (env.KV) {
      try {
        const rlKey = `rl:xmas:${ipHash}`;
        const cnt = Number(await env.KV.get(rlKey) || 0);
        if (cnt >= 5) {
          return jsonRes({ error: 'တောင်းဆိုမှု အကြိမ်ရေ များနေပါသဖြင့် မိနစ် ၃၀ ခန့် စောင့်ဆိုင်းပေးပါ (Rate limit reached).' }, 429, req, extraHdr);
        }
        await env.KV.put(rlKey, String(cnt + 1), { expirationTtl: 1800 });
      } catch {}
    }

    const st = await getChristmasPublicState(env);
    if (!st.open) {
      const reasonMsgs = {
        closed: 'ခရစ်စမတ် မုန့်ဖိုးလက်ဆောင် ပေးအပ်သည့် အစီအစဉ် ယာယီပိတ်ထားပါသည် (Campaign is currently closed).',
        expired: 'ခရစ်စမတ် မုန့်ဖိုးလက်ဆောင် ပေးအပ်ချိန် ပြီးဆုံးသွားပါပြီ (Campaign has ended).',
        limit_reached: 'သတ်မှတ်ထားသော လက်ဆောင်အရေအတွက် ပြည့်သွားပါပြီ (Maximum claims reached).'
      };
      return jsonRes({ error: reasonMsgs[st.reason] || 'Campaign unavailable', closed: true, reason: st.reason }, 403, req, extraHdr);
    }

    const tokCheck = await verifyChristmasChallengeToken(b.challenge_token, ipHash, secret, env);
    if (!tokCheck.ok) return jsonRes({ error: tokCheck.error }, 403, req, extraHdr);

    if (st.cfg.inviteCodeHash) {
      const candidateHash = await hashInviteCode(b.invite_code || '', secret);
      if (!timingSafeEq(enc.encode(candidateHash), enc.encode(String(st.cfg.inviteCodeHash)))) {
        return jsonRes({ error: 'ဖိတ်ကြားစာ လျှို့ဝှက်ကုဒ် မှားယွင်းနေပါသည် (Invalid Christmas Invite Code).' }, 403, req, extraHdr);
      }
    }

    const valid = validateChristmasPayload(b);
    if (!valid.ok) return jsonRes({ error: valid.error }, 400, req, extraHdr);

    const d = valid.data;
    const normAcct = normalizePayAccount(d.payType, d.payAccount);
    const payAccountHash = await signHmacPayload(secret, `acct:${d.payType}:${normAcct}`);

    if (env.DB) {
      try {
        const existing = await env.DB.prepare('SELECT id FROM christmas_claims WHERE pay_account_hash = ?').bind(payAccountHash).first();
        if (existing) {
          return jsonRes({ error: 'ဤ Pay အကောင့်ဖြင့် ခရစ်စမတ်မုန့်ဖိုး စာရင်းသွင်းထားပြီး ဖြစ်ပါသည် (Duplicate Pay account claim).' }, 409, req, extraHdr);
        }
      } catch {}
    }

    const f = await extractClientForensics(req, env);
    const country = String(f.country || '').toUpperCase() || 'XX';
    const id = `xmas-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
    const claimCode = generateClaimCode();
    const now = Date.now();

    if (env.DB) {
      try {
        await env.DB.prepare(
          `INSERT INTO christmas_claims
          (id, claim_code, recipient_name, gender, gender_custom, pay_type, pay_type_custom, pay_account, pay_account_name, pay_account_hash, note, status, country, city, ip_masked, ip_hash, device, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          id, claimCode, d.recipientName, d.gender, d.genderCustom, d.payType, d.payTypeCustom,
          d.payAccount, d.payAccountName, payAccountHash, d.note,
          country, f.city, f.ipMasked, f.ipHash, f.device, now, now
        ).run();
      } catch (err) {
        if (String(err?.message || '').includes('UNIQUE')) {
          return jsonRes({ error: 'ဤ Pay အကောင့်ဖြင့် ခရစ်စမတ်မုန့်ဖိုး စာရင်းသွင်းထားပြီး ဖြစ်ပါသည် (Duplicate Pay account claim).' }, 409, req, extraHdr);
        }
        throw err;
      }
    }

    const auditJob = logAudit(req, env, 'XMAS_CLAIM_SUBMITTED', `code=${claimCode} pay_type=${d.payType} gender=${d.gender} country=${country}`);
    const tgJob = sendChristmasClaimTelegram(env, {
      claimCode,
      recipientName: d.recipientName,
      gender: d.gender,
      genderCustom: d.genderCustom,
      payType: d.payType,
      payTypeCustom: d.payTypeCustom,
      payAccount: d.payAccount,
      payAccountName: d.payAccountName,
      note: d.note,
      country,
      city: f.city,
      device: f.device,
      createdAt: now
    });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(Promise.all([auditJob, tgJob]));
    } else {
      await Promise.all([auditJob, tgJob]);
    }

    return jsonRes({ ok: true, claimCode, submittedAt: now }, 201, req, extraHdr);
  }

  async function handleAdminChristmasGet(req, env) {
    await ensureSiteBackendTables(env);
    const cfg = await getChristmasConfig(env);
    const r = env.DB
      ? await env.DB.prepare('SELECT id, claim_code, recipient_name, gender, gender_custom, pay_type, pay_type_custom, pay_account, pay_account_name, note, status, country, city, ip_masked, device, created_at, updated_at FROM christmas_claims ORDER BY created_at DESC LIMIT 500').all().catch(() => ({ results: [] }))
      : { results: [] };
    const claims = r.results || [];
    const byGender = {};
    const byPayType = {};
    let pending = 0;
    let sent = 0;
    for (const c of claims) {
      if (c.status === 'sent') sent++;
      else pending++;
      byGender[c.gender] = (byGender[c.gender] || 0) + 1;
      byPayType[c.pay_type] = (byPayType[c.pay_type] || 0) + 1;
    }
    return jsonRes({
      ok: true,
      config: {
        isOpen: Boolean(cfg.isOpen),
        title_mm: cfg.title_mm,
        title_en: cfg.title_en,
        message_mm: cfg.message_mm,
        message_en: cfg.message_en,
        maxClaims: Number(cfg.maxClaims || 0),
        expiresAt: Number(cfg.expiresAt || 0),
        requiresInviteCode: Boolean(cfg.inviteCodeHash),
        updatedAt: Number(cfg.updatedAt || 0)
      },
      claims,
      stats: { total: claims.length, pending, sent, byGender, byPayType }
    }, 200, req);
  }

  async function handleAdminChristmasConfig(req, env) {
    await ensureSiteBackendTables(env);
    if (!env.DB) return jsonRes({ error: 'DB missing' }, 500, req);
    const b = await readJson(req);
    if (!b || typeof b !== 'object') return jsonRes({ error: 'Invalid config body' }, 400, req);
    const cur = await getChristmasConfig(env);
    const secret = getXmasSigningSecret(env);

    let inviteCodeHash = cur.inviteCodeHash || '';
    if (b.clearInviteCode) {
      inviteCodeHash = '';
    } else if (typeof b.inviteCode === 'string' && b.inviteCode.trim().length > 0) {
      if (!secret) return jsonRes({ error: 'Missing SESSION_SECRET' }, 500, req);
      inviteCodeHash = await hashInviteCode(b.inviteCode.trim(), secret);
    }

    const next = {
      isOpen: b.isOpen !== undefined ? Boolean(b.isOpen) : Boolean(cur.isOpen),
      title_mm: b.title_mm !== undefined ? sanitizeXmasText(b.title_mm, 140) || cur.title_mm : cur.title_mm,
      title_en: b.title_en !== undefined ? sanitizeXmasText(b.title_en, 140) || cur.title_en : cur.title_en,
      message_mm: b.message_mm !== undefined ? sanitizeXmasText(b.message_mm, 500) || cur.message_mm : cur.message_mm,
      message_en: b.message_en !== undefined ? sanitizeXmasText(b.message_en, 500) || cur.message_en : cur.message_en,
      maxClaims: b.maxClaims !== undefined ? Math.max(0, Math.min(10000, Number(b.maxClaims) || 0)) : cur.maxClaims,
      expiresAt: b.expiresAt !== undefined ? Math.max(0, Number(b.expiresAt) || 0) : cur.expiresAt,
      inviteCodeHash,
      updatedAt: Date.now()
    };

    await env.DB.prepare('INSERT OR REPLACE INTO auth_config (key, value, updated_at) VALUES (?, ?, ?)')
      .bind('christmas_config', JSON.stringify(next), next.updatedAt).run();
    await logAudit(req, env, 'XMAS_CONFIG_UPDATED', `open=${next.isOpen} max=${next.maxClaims} invite=${Boolean(next.inviteCodeHash)}`);
    return jsonRes({ ok: true, config: { ...next, inviteCodeHash: undefined, requiresInviteCode: Boolean(next.inviteCodeHash) } }, 200, req);
  }

  async function handleAdminChristmasStatus(req, env, id) {
    await ensureSiteBackendTables(env);
    if (!env.DB || !id) return jsonRes({ error: 'Invalid claim ID' }, 400, req);
    const b = await readJson(req);
    const nextStatus = b?.status === 'sent' ? 'sent' : 'pending';
    const now = Date.now();
    await env.DB.prepare('UPDATE christmas_claims SET status = ?, updated_at = ? WHERE id = ?').bind(nextStatus, now, id).run();
    await logAudit(req, env, 'XMAS_CLAIM_STATUS', `id=${id} status=${nextStatus}`);
    return jsonRes({ ok: true, id, status: nextStatus, updatedAt: now }, 200, req);
  }

  async function handleAdminChristmasDelete(req, env, id) {
    await ensureSiteBackendTables(env);
    if (!env.DB || !id) return jsonRes({ error: 'Invalid claim ID' }, 400, req);
    await env.DB.prepare('DELETE FROM christmas_claims WHERE id = ?').bind(id).run();
    await logAudit(req, env, 'XMAS_CLAIM_DELETED', `id=${id}`);
    return jsonRes({ ok: true, deleted: id }, 200, req);
  }

  async function handleAdminChristmasPurge(req, env) {
    await ensureSiteBackendTables(env);
    if (!env.DB) return jsonRes({ error: 'DB missing' }, 500, req);
    const b = await readJson(req);
    if (b?.confirm !== 'PURGE_ALL_CHRISTMAS_CLAIMS') {
      return jsonRes({ error: 'Confirmation string mismatch' }, 400, req);
    }
    await env.DB.prepare('DELETE FROM christmas_claims').run();
    await logAudit(req, env, 'XMAS_CLAIMS_PURGED', 'Owner purged all temporary Christmas pocket money records');
    return jsonRes({ ok: true, purged: true }, 200, req);
  }

  return {
    handleChristmasChallenge,
    handleChristmasSubmit,
    handleAdminChristmasGet,
    handleAdminChristmasConfig,
    handleAdminChristmasStatus,
    handleAdminChristmasDelete,
    handleAdminChristmasPurge
  };
}
