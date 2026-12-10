/**
 * Htet Studio Automated Security Regression Test Suite
 * Tests real production helpers from cloudflare/worker.js, js/studio-vault.js & js/studio-privacy.js.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  sanitizeHtml,
  sanitizeSvg,
  sanitizePathForLog,
  redactTextSecrets,
  normalizeThreatLevel,
  extractScopedMediaKeys,
  hashPbkdf2,
  verifyPbkdf2
} from '../cloudflare/worker.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadWindowScript(relPath) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const ctx = {
    window: {},
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array: globalThis.Uint8Array,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    File: globalThis.File || class {},
    Blob: globalThis.Blob || class {},
    URL: globalThis.URL,
    DOMParser: class { parseFromString() { return { getElementsByTagName: () => [] }; } }
  };
  vm.runInNewContext(code, ctx);
  return ctx.window;
}

async function runTests() {
  console.log('1. Testing PBKDF2-SHA256 600,000 chained rounds...');
  const pw = 'TestStrongPass!9876';
  const stored = await hashPbkdf2(pw);
  assert.ok(stored.startsWith('pbkdf2_sha256_x6$600000$'), 'Must encode 600k prefix');
  assert.equal(await verifyPbkdf2(pw, stored), true, 'Valid password must verify');
  assert.equal(await verifyPbkdf2('WrongPassword!9876', stored), false, 'Wrong password must fail');

  console.log('2. Testing Tokenizer HTML & SVG XSS blocking...');
  const vectors = [
    '<p>Safe</p><script>alert(1)</script>',
    '<scr<script>ipt>alert(1)</script>',
    '<img src="x" onerror=evil()>',
    '<a href="java&#x09;script:alert(1)">bad</a>',
    '<iframe src="https://evil.example" srcdoc="<script>alert(1)</script>"></iframe>',
    '<p style="background:url(javascript:alert(1))">css</p>'
  ];
  const cleaned = vectors.map(sanitizeHtml).join('\n');
  assert.doesNotMatch(cleaned, /<script|<iframe|onerror|javascript:|srcdoc|url\s*\(/i);
  const svgOut = sanitizeSvg('<svg><script>bad()</script><foreignObject><body onload=1/></foreignObject><circle onload="x()"/></svg>');
  assert.doesNotMatch(svgOut, /<script|<foreignObject|onload=/i);

  console.log('3. Testing OWASP Log Redaction (Preview Tokens, JWTs, Bot Tokens)...');
  const redactedUrl = sanitizePathForLog('https://htet.uk/article.html?id=essay-1&preview=TOP_SECRET_TOK&token=ABC');
  assert.ok(!redactedUrl.includes('TOP_SECRET_TOK'), 'Preview token must not appear in sanitized log URL');
  assert.ok(!redactedUrl.includes('=ABC'), 'Token query param must be redacted');
  assert.match(redactedUrl, /preview=%5BREDACTED%5D/);
  const redactedTxt = redactTextSecrets('bot=12345678:ABCDEFGHIJKLMNOPQRSTUVWXYZ12 jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.sig12345678');
  assert.ok(!redactedTxt.includes('ABCDEFGHIJKLMNOPQRSTUVWXYZ12'));
  assert.ok(!redactedTxt.includes('eyJhbGciOiJIUzI1NiJ9'));

  console.log('4. Testing 5-Tier Threat Classification & Scoped Preview Media...');
  assert.equal(normalizeThreatLevel('info', 'STUDIO_UNAUTH_VISIT'), 'informational');
  assert.equal(normalizeThreatLevel('', 'AUTH_FAIL'), 'low');
  assert.equal(normalizeThreatLevel('', 'AUTH_LOCKOUT'), 'medium');
  assert.equal(normalizeThreatLevel('', 'LOGIN_ANOMALY_NEW_DEVICE'), 'high');
  assert.equal(normalizeThreatLevel('', 'PRIVATE_MEDIA_SCOPE_VIOLATION'), 'critical');
  const scoped = extractScopedMediaKeys({
    content_mm: '<img src="/api/private-media/images/fig1.png"><a href="/api/private-media/docs/appendix.pdf">PDF</a>',
    cover_image: '/media/public/cover.jpg'
  });
  assert.deepEqual(scoped.sort(), ['private-media/docs/appendix.pdf', 'private-media/images/fig1.png']);

  console.log('5. Testing Zero-Knowledge Vault Encryption & Offline Export...');
  const vaultWin = loadWindowScript('js/studio-vault.js');
  const secretPayload = { body: 'Confidential Human Rights Research Interview #12', savedAt: 1700000000000 };
  const encRec = await vaultWin.HtetVault.encryptJsonRecord(secretPayload, 'VaultPassphrase!2026');
  assert.ok(!encRec.ciphertext.includes('Confidential'), 'Ciphertext must not leak plaintext');
  const decRec = await vaultWin.HtetVault.decryptJsonRecord(encRec, 'VaultPassphrase!2026');
  assert.deepEqual({ ...decRec }, secretPayload, 'Vault decryption must match original plaintext');
  await assert.rejects(() => vaultWin.HtetVault.decryptJsonRecord(encRec, 'WrongVaultKey!123'), /Decryption failed/);
  const binSrc = new File([Buffer.from('PDF_BINARY_SECRET_CONTENT')], 'secret.pdf', { type: 'application/pdf' });
  const encBin = await vaultWin.HtetVault.encryptFileBinary(binSrc, 'VaultPassphrase!2026');
  const decBin = await vaultWin.HtetVault.decryptFileBinary(encBin.buffer, 'VaultPassphrase!2026');
  assert.equal(Buffer.from(decBin).toString('utf8'), 'PDF_BINARY_SECRET_CONTENT');

  console.log('6. Testing Author Privacy Inspector (PII & Tracking Link Cleaner)...');
  const privWin = loadWindowScript('js/studio-privacy.js');
  const scanHits = privWin.HtetPrivacy.scanContentForPiiAndTrackers({
    contentMm: '<p>Contact test.author@example.org or +959123456789</p><a href="https://news.example.org/story?utm_source=fb&fbclid=123&keep=1">Read</a>'
  });
  assert.ok(scanHits.some(w => w.type === 'pii'), 'Must detect email/phone PII');
  assert.ok(scanHits.some(w => w.type === 'tracker'), 'Must detect tracking query params');
  const cleanedHtml = privWin.HtetPrivacy.stripTrackingParamsFromHtml('<a href="https://news.example.org/story?utm_source=fb&fbclid=123&keep=1">Read</a>');
  assert.equal(cleanedHtml, '<a href="https://news.example.org/story?keep=1">Read</a>');

  console.log('ALL_SECURITY_REGRESSION_TESTS_PASSED');
}

runTests().catch(err => {
  console.error('SECURITY_REGRESSION_FAILED:', err);
  process.exit(1);
});
