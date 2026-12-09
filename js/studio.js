/**
 * Htet Official — Single-Author Studio Client Controller
 * Supports: WebAuthn Passkeys, PBKDF2 Password+PIN, Full Rich Text Styles, R2 Uploads, D1 CRUD.
 */
(function () {
  'use strict';

  const API_BASE = (() => {
    const h = window.location.hostname.toLowerCase();
    if (h === 'htet.uk' || h.endsWith('.htet.uk') || h.endsWith('.workers.dev') || h === 'localhost' || h === '127.0.0.1') {
      return '';
    }
    return 'https://htet.uk';
  })();

  const DRAFT_KEY = 'htet_studio_draft_v1';

  const state = {
    authenticated: false,
    method: null,
    activeTab: 'compose',
    kind: 'articles',
    editorLang: 'mm',
    htmlMode: false,
    editingId: null,
    adminItems: { articles: [], posts: [], publications: [], deleted: [] },
    siteItems: { articles: [], posts: [], publications: [] }
  };

  /* ========================================================================
   * DOM Helpers & Toast
   * ====================================================================== */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(msg, type = 'info') {
    const box = $('#studio-toast-container');
    if (!box) return;
    const el = document.createElement('div');
    const colors = {
      ok: 'bg-emerald-600 text-white border-emerald-500',
      error: 'bg-rose-600 text-white border-rose-500',
      info: 'bg-charcoal text-ivory border-hairline'
    };
    el.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-semibold flex items-center gap-2 transition-all ${colors[type] || colors.info}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 250);
    }, 3600);
  }

  function showAuthError(msg) {
    const box = $('#auth-error-box');
    const txt = $('#auth-error-text');
    if (!box || !txt) return;
    if (!msg) {
      box.classList.add('hidden');
      txt.textContent = '';
    } else {
      txt.textContent = msg;
      box.classList.remove('hidden');
    }
  }

  async function apiFetch(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('X-Requested-With', 'HtetStudio');
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options,
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /* ========================================================================
   * Base64URL Utilities for WebAuthn
   * ====================================================================== */
  function b64UrlToBuf(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function bufToB64Url(buf) {
    if (!buf) return '';
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function formatPasskeyCredential(cred, isRegistration) {
    const resp = cred.response;
    const base = {
      id: cred.id,
      rawId: bufToB64Url(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: bufToB64Url(resp.clientDataJSON)
      }
    };
    if (isRegistration) {
      base.response.attestationObject = bufToB64Url(resp.attestationObject);
      if (typeof resp.getPublicKey === 'function') {
        const pk = resp.getPublicKey();
        if (pk) base.response.publicKey = bufToB64Url(pk);
      }
      if (typeof resp.getPublicKeyAlgorithm === 'function') {
        base.response.publicKeyAlgorithm = resp.getPublicKeyAlgorithm();
      }
      if (typeof resp.getTransports === 'function') {
        base.response.transports = resp.getTransports();
      }
    } else {
      base.response.authenticatorData = bufToB64Url(resp.authenticatorData);
      base.response.signature = bufToB64Url(resp.signature);
      if (resp.userHandle) base.response.userHandle = bufToB64Url(resp.userHandle);
    }
    return base;
  }

  /* ========================================================================
   * Authentication & Passkey Flows
   * ====================================================================== */
  async function checkSession() {
    try {
      const s = await apiFetch('/api/auth/session');
      state.authenticated = Boolean(s.authenticated);
      state.method = s.method || null;

      if (s.security?.locked && s.security.lockedUntil) {
        const mins = Math.ceil((s.security.lockedUntil * 1000 - Date.now()) / 60000);
        showAuthError(`လုံခြုံရေးအရ ${Math.max(1, mins)} မိနစ် ခေတ္တပိတ်ထားပါသည်။`);
      }

      const passkeyPanel = $('#passkey-login-panel');
      if (passkeyPanel && !window.PublicKeyCredential) {
        passkeyPanel.classList.add('hidden');
      } else if ($('#passkey-hint-text')) {
        $('#passkey-hint-text').textContent = s.passkeyCount > 0
          ? `စာရင်းသွင်းထားသော Passkey ${s.passkeyCount} ခု အသင့်ရှိနေပါသည်`
          : 'ဝင်ရောက်ပြီးပါက Security tab တွင် Touch ID / Passkey ထည့်သွင်းနိုင်ပါသည်';
      }

      renderAuthState();
      if (state.authenticated) {
        await loadWorkspaceData();
      }
    } catch (err) {
      console.error('Session check failed:', err);
      renderAuthState();
    }
  }

  function renderAuthState() {
    const gate = $('#studio-auth-gate');
    const ws = $('#studio-workspace');
    const logoutBtn = $('#studio-logout-btn');
    const pill = $('#studio-session-pill');
    const methodLabel = $('#studio-auth-method-label');

    if (state.authenticated) {
      gate.classList.add('hidden');
      ws.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
      logoutBtn.classList.add('flex');
      pill.classList.remove('hidden');
      pill.classList.add('flex');
      if (methodLabel) methodLabel.textContent = state.method ? `Owner (${state.method})` : 'Owner Active';
    } else {
      gate.classList.remove('hidden');
      ws.classList.add('hidden');
      logoutBtn.classList.add('hidden');
      logoutBtn.classList.remove('flex');
      pill.classList.add('hidden');
      pill.classList.remove('flex');
    }
  }

  async function handlePasswordSignIn(e) {
    e.preventDefault();
    showAuthError('');
    const password = $('#login-password').value;
    const passcode = $('#login-passcode').value.trim();
    const btn = $('#btn-password-signin');
    btn.disabled = true;

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password, passcode })
      });
      state.authenticated = true;
      state.method = res.method || 'password+pin';
      $('#login-password').value = '';
      $('#login-passcode').value = '';
      toast('Htet Studio ကို ဖွင့်လှစ်ပြီးပါပြီ ✓', 'ok');
      renderAuthState();
      await loadWorkspaceData();
    } catch (err) {
      const rem = err.data?.remaining !== undefined ? ` (ကျန်ရှိသည့်အကြိမ်: ${err.data.remaining})` : '';
      showAuthError(`${err.message}${rem}`);
    } finally {
      btn.disabled = false;
    }
  }

  async function handlePasskeySignIn() {
    showAuthError('');
    if (!window.PublicKeyCredential) {
      showAuthError('ဤ Browser သည် Passkey / WebAuthn ကို မပံ့ပိုးသေးပါ။');
      return;
    }
    const btn = $('#btn-passkey-signin');
    btn.disabled = true;

    try {
      const optRes = await apiFetch('/api/auth/passkey/login-options', { method: 'POST', body: '{}' });
      if (!optRes.hasPasskeys) {
        showAuthError('Passkey မထည့်သွင်းရသေးပါ။ Password + PIN ဖြင့်အရင်ဝင်၍ Security Tab တွင် Passkey ထည့်ပါ။');
        return;
      }

      const pk = optRes.options;
      pk.challenge = b64UrlToBuf(pk.challenge);
      if (Array.isArray(pk.allowCredentials)) {
        pk.allowCredentials = pk.allowCredentials.map(c => ({
          ...c,
          id: b64UrlToBuf(c.id)
        }));
      }

      const cred = await navigator.credentials.get({ publicKey: pk });
      if (!cred) throw new Error('Passkey cancelled');

      const verifyRes = await apiFetch('/api/auth/passkey/login-verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: optRes.challengeId,
          credential: formatPasskeyCredential(cred, false)
        })
      });

      state.authenticated = true;
      state.method = verifyRes.method || 'passkey';
      toast('Passkey ဖြင့် လုံခြုံစွာ ဝင်ရောက်ပြီးပါပြီ ✓', 'ok');
      renderAuthState();
      await loadWorkspaceData();
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        showAuthError('Touch ID / Passkey စစ်ဆေးမှုကို ပယ်ဖျက်လိုက်ပါသည်။');
      } else {
        showAuthError(err.message || 'Passkey sign-in failed');
      }
    } finally {
      btn.disabled = false;
    }
  }

  async function handleRegisterPasskey() {
    if (!window.PublicKeyCredential) {
      toast('WebAuthn Passkeys are not supported in this browser.', 'error');
      return;
    }
    const label = ($('#passkey-label-input').value || '').trim() || `${navigator.platform || 'Device'} Passkey`;
    try {
      const optRes = await apiFetch('/api/auth/passkey/register-options', {
        method: 'POST',
        body: JSON.stringify({ label })
      });

      const pk = optRes.options;
      pk.challenge = b64UrlToBuf(pk.challenge);
      pk.user.id = b64UrlToBuf(pk.user.id);
      if (Array.isArray(pk.excludeCredentials)) {
        pk.excludeCredentials = pk.excludeCredentials.map(c => ({ ...c, id: b64UrlToBuf(c.id) }));
      }

      const cred = await navigator.credentials.create({ publicKey: pk });
      if (!cred) throw new Error('Cancelled');

      await apiFetch('/api/auth/passkey/register-verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: optRes.challengeId,
          label,
          credential: formatPasskeyCredential(cred, true)
        })
      });

      $('#passkey-label-input').value = '';
      toast(`Passkey "${label}" ကို စာရင်းသွင်းပြီးပါပြီ ✓`, 'ok');
      await refreshSecurityTab();
    } catch (err) {
      toast(err.message || 'Passkey registration failed', 'error');
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', body: '{}' });
    } catch {}
    state.authenticated = false;
    state.method = null;
    renderAuthState();
    toast('Studio မှ ထွက်ခွာပြီးပါပြီ');
  }

  /* ========================================================================
   * Rich Text Editor Toolbar & Styles Engine
   * ====================================================================== */
  function activeEditor() {
    return state.editorLang === 'mm' ? $('#editor-mm') : $('#editor-en');
  }

  function activeSource() {
    return state.editorLang === 'mm' ? $('#html-source-mm') : $('#html-source-en');
  }

  function syncHtmlToVisual() {
    const srcMm = $('#html-source-mm');
    const srcEn = $('#html-source-en');
    if (state.htmlMode) {
      $('#editor-mm').innerHTML = srcMm.value;
      $('#editor-en').innerHTML = srcEn.value;
    } else {
      srcMm.value = $('#editor-mm').innerHTML;
      srcEn.value = $('#editor-en').innerHTML;
    }
  }

  function execFormat(cmd, value = null) {
    const ed = activeEditor();
    ed.focus();
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(cmd, false, value);
    updateToolbarStates();
    scheduleDraftSave();
    updateWordStats();
  }

  function insertHtmlAtCursor(html) {
    const ed = activeEditor();
    ed.focus();
    document.execCommand('insertHTML', false, html);
    scheduleDraftSave();
    updateWordStats();
  }

  function wrapSelectionWithTag(tagName, className = '') {
    const ed = activeEditor();
    ed.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const text = sel.toString() || (tagName === 'mark' ? 'highlighted text' : 'code');
    const clsAttr = className ? ` class="${className}"` : '';
    insertHtmlAtCursor(`<${tagName}${clsAttr}>${escapeHtml(text)}</${tagName}>&nbsp;`);
  }

  function insertCallout(variant) {
    const map = {
      editorial: { cls: 'callout-card callout-editorial', label: '💡 အဓိကအမြင် / Editorial Note' },
      amber: { cls: 'callout-card callout-amber', label: '📌 မှတ်ချက် / Key Highlight' },
      rose: { cls: 'callout-card callout-rose', label: '✊ တော်လှန်ရေးနှင့် လှုပ်ရှားမှု / Statement' },
      emerald: { cls: 'callout-card callout-emerald', label: '🌿 ငြိမ်းချမ်းရေးနှင့် စောင့်ရှောက်မှု / Reflection' }
    };
    const cfg = map[variant] || map.editorial;
    const selText = window.getSelection()?.toString()?.trim() || 'ဤနေရာတွင် အရေးကြီးသော စာသား သို့မဟုတ် ကိုးကားချက်ကို ရေးသားပါ...';
    insertHtmlAtCursor(
      `<div class="${cfg.cls}"><p><strong>${cfg.label}</strong></p><p>${escapeHtml(selText)}</p></div><p><br></p>`
    );
  }

  function updateToolbarStates() {
    const statusEl = $('#toolbar-live-status');
    $$('#rich-toolbar button[data-cmd]').forEach(btn => {
      const cmd = btn.getAttribute('data-cmd');
      if (['bold', 'italic', 'underline', 'strikeThrough', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList', 'insertOrderedList', 'superscript', 'subscript'].includes(cmd)) {
        try {
          const active = document.queryCommandState(cmd);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        } catch {}
      }
    });
    if (statusEl) statusEl.textContent = 'Formatting updated';
  }

  function bindToolbarEvents() {
    const toolbar = $('#rich-toolbar');
    if (!toolbar) return;

    // Roving tabindex keyboard navigation fallback
    const items = Array.from(toolbar.querySelectorAll('button, select, input[type="color"]'));
    items.forEach((item, idx) => {
      item.setAttribute('tabindex', idx === 0 ? '0' : '-1');
    });
    toolbar.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const curIdx = items.indexOf(document.activeElement);
      if (curIdx === -1) return;
      e.preventDefault();
      const nextIdx = e.key === 'ArrowRight'
        ? (curIdx + 1) % items.length
        : (curIdx - 1 + items.length) % items.length;
      items[curIdx].setAttribute('tabindex', '-1');
      items[nextIdx].setAttribute('tabindex', '0');
      items[nextIdx].focus();
    });

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const cmd = btn.getAttribute('data-cmd');
      const action = btn.getAttribute('data-action');
      if (cmd) {
        execFormat(cmd);
        return;
      }
      if (action === 'highlight') wrapSelectionWithTag('mark');
      else if (action === 'inlineCode') wrapSelectionWithTag('code');
      else if (action === 'calloutEditorial') insertCallout('editorial');
      else if (action === 'calloutAmber') insertCallout('amber');
      else if (action === 'calloutRose') insertCallout('rose');
      else if (action === 'calloutEmerald') insertCallout('emerald');
      else if (action === 'insertLink') {
        const url = window.prompt('လင့်ခ် URL ထည့်ပါ (https://...)');
        if (url && /^https?:\/\//i.test(url.trim())) {
          execFormat('createLink', url.trim());
        }
      } else if (action === 'insertTable') {
        const rows = Math.min(10, Math.max(1, Number(window.prompt('Rows (အတန်းအရေအတွက်):', '3') || 3)));
        const cols = Math.min(8, Math.max(1, Number(window.prompt('Columns (ကော်လံအရေအတွက်):', '3') || 3)));
        let html = '<table><thead><tr>';
        for (let c = 1; c <= cols; c++) html += `<th>ခေါင်းစဉ် ${c}</th>`;
        html += '</tr></thead><tbody>';
        for (let r = 1; r < rows; r++) {
          html += '<tr>';
          for (let c = 1; c <= cols; c++) html += '<td>စာသား</td>';
          html += '</tr>';
        }
        html += '</tbody></table><p><br></p>';
        insertHtmlAtCursor(html);
      } else if (action === 'insertYoutube') {
        const raw = window.prompt('YouTube URL ထည့်ပါ:');
        if (!raw) return;
        const m = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{6,})/);
        if (!m) {
          toast('YouTube Link မှန်ကန်မှုမရှိပါ', 'error');
          return;
        }
        insertHtmlAtCursor(
          `<iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" loading="lazy" allowfullscreen class="w-full aspect-video rounded-2xl border border-hairline my-4"></iframe><p><br></p>`
        );
      }
    });

    $('#tb-block-format').addEventListener('change', (e) => {
      if (e.target.value) execFormat('formatBlock', e.target.value);
    });
    $('#tb-font-family').addEventListener('change', (e) => {
      if (e.target.value) execFormat('fontName', e.target.value);
    });
    $('#tb-font-size').addEventListener('change', (e) => {
      if (e.target.value) execFormat('fontSize', e.target.value);
    });
    $('#tb-forecolor').addEventListener('input', (e) => execFormat('foreColor', e.target.value));
    $('#tb-hilitecolor').addEventListener('input', (e) => execFormat('hiliteColor', e.target.value));

    $('#btn-toggle-html-mode').addEventListener('click', () => {
      syncHtmlToVisual();
      state.htmlMode = !state.htmlMode;
      $('#btn-toggle-html-mode').setAttribute('aria-pressed', state.htmlMode ? 'true' : 'false');
      ['mm', 'en'].forEach(l => {
        const ed = $(`#editor-${l}`);
        const src = $(`#html-source-${l}`);
        if (state.htmlMode) {
          src.value = ed.innerHTML;
          ed.classList.add('hidden');
          src.classList.remove('hidden');
        } else {
          ed.innerHTML = src.value;
          src.classList.add('hidden');
          ed.classList.remove('hidden');
        }
      });
    });

    [$('#editor-mm'), $('#editor-en')].forEach(ed => {
      ed.addEventListener('keyup', updateToolbarStates);
      ed.addEventListener('mouseup', updateToolbarStates);
      ed.addEventListener('input', () => {
        updateWordStats();
        scheduleDraftSave();
      });
    });
  }

  function updateWordStats() {
    const ed = activeEditor();
    const text = (ed?.innerText || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 180));
    $('#stat-word-count').textContent = String(words);
    $('#stat-read-time').textContent = String(mins);
  }

  /* ========================================================================
   * Markdown Import Utility
   * ====================================================================== */
  function simpleMarkdownToHtml(md) {
    const lines = md.replace(/\r\n/g, '\n').split('\n');
    let html = '';
    for (const line of lines) {
      const t = line.trim();
      if (!t) { html += '<p><br></p>'; continue; }
      if (t.startsWith('### ')) html += `<h3>${formatInlineMd(t.slice(4))}</h3>`;
      else if (t.startsWith('## ')) html += `<h2>${formatInlineMd(t.slice(3))}</h2>`;
      else if (t.startsWith('# ')) html += `<h1>${formatInlineMd(t.slice(2))}</h1>`;
      else if (t.startsWith('> ')) html += `<blockquote>${formatInlineMd(t.slice(2))}</blockquote>`;
      else if (t === '---') html += '<hr>';
      else html += `<p>${formatInlineMd(t)}</p>`;
    }
    return html;
  }

  function formatInlineMd(s) {
    return escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>');
  }

  /* ========================================================================
   * Media Upload to Cloudflare R2
   * ====================================================================== */
  async function uploadFileToR2(file, folder = 'media') {
    const form = new FormData();
    form.append('file', file);
    form.append('folder', folder);
    toast(`Uploading ${file.name} to Cloudflare R2...`, 'info');
    const res = await apiFetch('/api/admin/upload', {
      method: 'POST',
      body: form
    });
    toast(`Uploaded ${file.name} ✓`, 'ok');
    return res;
  }

  /* ========================================================================
   * Compose Form Serialization, Save & Delete
   * ====================================================================== */
  function setKind(kind) {
    state.kind = kind;
    $$('.kind-switch-btn').forEach(b => {
      const active = b.getAttribute('data-kind') === kind;
      b.className = active
        ? 'kind-switch-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-vermilion text-white flex items-center gap-1.5 cursor-pointer'
        : 'kind-switch-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-cream text-charcoal border border-hairline hover:border-vermilion/40 flex items-center gap-1.5 cursor-pointer';
    });

    $('#group-post-type').classList.toggle('hidden', kind !== 'posts');
    $('#group-article-meta').classList.toggle('hidden', kind !== 'articles');
    $('#group-pub-meta').classList.toggle('hidden', kind !== 'publications');
    scheduleDraftSave();
  }

  function switchEditorLang(lang) {
    state.editorLang = lang;
    $$('.editor-lang-btn').forEach(b => {
      const active = b.getAttribute('data-editor-lang') === lang;
      b.className = active
        ? 'editor-lang-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-vermilion text-white cursor-pointer'
        : 'editor-lang-btn px-3 py-1.5 rounded-lg text-xs font-bold text-muted hover:text-charcoal cursor-pointer';
    });
    $('#lang-fields-mm').classList.toggle('hidden', lang !== 'mm');
    $('#lang-fields-en').classList.toggle('hidden', lang !== 'en');
    $('#editor-wrap-mm').classList.toggle('hidden', lang !== 'mm');
    $('#editor-wrap-en').classList.toggle('hidden', lang !== 'en');
    updateWordStats();
  }

  function collectPayload() {
    if (state.htmlMode) syncHtmlToVisual();

    const titleMm = $('#field-title-mm').value.trim();
    const titleEn = $('#field-title-en').value.trim();
    const contentMm = $('#editor-mm').innerHTML.trim();
    const contentEn = $('#editor-en').innerHTML.trim();
    const excerptMm = $('#field-excerpt-mm').value.trim();
    const excerptEn = $('#field-excerpt-en').value.trim();
    const date = $('#field-date').value || new Date().toISOString().slice(0, 10);
    const slug = $('#field-slug').value.trim();
    const catMm = $('#field-cat-mm').value.trim();
    const catEn = $('#field-cat-en').value.trim();
    const tags = $('#field-tags').value.split(',').map(s => s.trim()).filter(Boolean);
    const refs = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
    const image = $('#field-cover-url').value.trim();
    const pdf = $('#field-pdf-url').value.trim();
    const sourceUrl = $('#field-source-url').value.trim();
    const published = $('#field-published').checked;

    const readMins = Math.max(1, Number($('#field-read-mins').value || $('#stat-read-time').textContent || 3));

    const payload = {
      id: state.editingId || slug || undefined,
      slug: slug || state.editingId || undefined,
      title_mm: titleMm || titleEn,
      title_en: titleEn || titleMm,
      content_mm: contentMm,
      content_en: contentEn || '',
      date,
      author: 'ထက် (Htet)',
      author_mm: 'ထက်',
      author_en: 'Htet',
      category_mm: catMm || 'ဆောင်းပါးနှင့် မှတ်စု',
      category_en: catEn || 'Essay & Notes',
      tags,
      image: image || undefined,
      cover_image: image || undefined,
      source_url: sourceUrl || undefined,
      published
    };

    if (state.kind === 'articles') {
      payload.category = $('#field-category-key').value || 'research';
      payload.excerpt_mm = excerptMm;
      payload.excerpt_en = excerptEn;
      payload.reading_time = readMins;
      payload.read_time_mm = `${readMins} မိနစ်`;
      payload.read_time_en = `${readMins} min read`;
      payload.references = refs;
      if (pdf) payload.pdf_download = pdf;
    } else if (state.kind === 'posts') {
      payload.type = $('#field-post-type').value || 'note';
      payload.tag_mm = payload.category_mm;
      payload.tag_en = payload.category_en;
      payload.location_mm = 'ရန်ကုန်မြို့';
      payload.location_en = 'Yangon, Myanmar';
      payload.read_time_mm = `${readMins} မိနစ်`;
      payload.read_time_en = `${readMins} min`;
      if (pdf) payload.pdf_download = pdf;
    } else if (state.kind === 'publications') {
      payload.category = 'monograph';
      payload.publisher = $('#field-publisher').value.trim() || 'Htet Official Archive';
      payload.publisher_mm = payload.publisher;
      payload.publisher_en = payload.publisher;
      payload.pages = $('#field-pages').value.trim() || `${readMins} min read`;
      payload.abstract_mm = excerptMm || contentMm.replace(/<[^>]*>/g, '').slice(0, 260);
      payload.abstract_en = excerptEn || contentEn.replace(/<[^>]*>/g, '').slice(0, 260);
      payload.references = refs;
      if (pdf) payload.pdf_url = pdf;
    }

    return payload;
  }

  async function publishCurrentItem() {
    const payload = collectPayload();
    if (!payload.title_mm) {
      toast('ခေါင်းစဉ် (Title) ထည့်သွင်းပေးပါ', 'error');
      return;
    }
    const btn = $('#btn-publish-item');
    btn.disabled = true;
    $('#btn-publish-label').textContent = 'Saving...';

    try {
      const endpoint = `/api/admin/${state.kind}`;
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      localStorage.removeItem(DRAFT_KEY);
      $('#draft-autosave-status').textContent = 'Published ✓';
      toast(`"${payload.title_mm.slice(0, 32)}" ကို တင်ပြီးပါပြီ ✓`, 'ok');
      state.editingId = res.id;
      $('#editing-banner').classList.remove('hidden');
      $('#editing-item-id').textContent = res.id;
      await loadLibraryAndSiteItems();
    } catch (err) {
      toast(err.message || 'Publish failed', 'error');
    } finally {
      btn.disabled = false;
      $('#btn-publish-label').textContent = 'Publish Live';
    }
  }

  function resetComposer() {
    state.editingId = null;
    $('#editing-banner').classList.add('hidden');
    $('#editing-item-id').textContent = '';
    $('#field-title-mm').value = '';
    $('#field-title-en').value = '';
    $('#field-excerpt-mm').value = '';
    $('#field-excerpt-en').value = '';
    $('#field-slug').value = '';
    $('#field-cat-mm').value = '';
    $('#field-cat-en').value = '';
    $('#field-tags').value = '';
    $('#field-cover-url').value = '';
    $('#field-pdf-url').value = '';
    $('#field-source-url').value = '';
    $('#field-references').value = '';
    $('#field-date').value = new Date().toISOString().slice(0, 10);
    $('#field-published').checked = true;
    $('#editor-mm').innerHTML = '';
    $('#editor-en').innerHTML = '';
    $('#html-source-mm').value = '';
    $('#html-source-en').value = '';
    $('#cover-preview-box').classList.add('hidden');
    updateWordStats();
    localStorage.removeItem(DRAFT_KEY);
  }

  function loadItemIntoComposer(kind, item) {
    setKind(kind);
    state.editingId = item.id;
    $('#editing-banner').classList.remove('hidden');
    $('#editing-item-id').textContent = item.id;
    $('#field-title-mm').value = item.title_mm || '';
    $('#field-title-en').value = item.title_en || '';
    $('#field-excerpt-mm').value = item.excerpt_mm || item.abstract_mm || '';
    $('#field-excerpt-en').value = item.excerpt_en || item.abstract_en || '';
    $('#field-slug').value = item.slug || item.id || '';
    $('#field-date').value = (item.date || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    $('#field-cat-mm').value = item.category_mm || item.tag_mm || '';
    $('#field-cat-en').value = item.category_en || item.tag_en || '';
    $('#field-tags').value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
    $('#field-cover-url').value = item.image || item.cover_image || '';
    $('#field-pdf-url').value = item.pdf_download || item.pdf_url || '';
    $('#field-source-url').value = item.source_url || '';
    $('#field-references').value = Array.isArray(item.references) ? item.references.join('\n') : '';
    $('#field-published').checked = item.published !== false;
    if (item.reading_time) $('#field-read-mins').value = String(item.reading_time);
    if (kind === 'posts' && item.type) $('#field-post-type').value = item.type;
    if (kind === 'articles' && item.category) $('#field-category-key').value = item.category;
    if (kind === 'publications') {
      $('#field-publisher').value = item.publisher || '';
      $('#field-pages').value = item.pages || '';
    }

    const cover = item.image || item.cover_image || '';
    if (cover) {
      $('#cover-preview-img').src = cover;
      $('#cover-preview-box').classList.remove('hidden');
    } else {
      $('#cover-preview-box').classList.add('hidden');
    }

    $('#editor-mm').innerHTML = item.content_mm || item.abstract_mm || '';
    $('#editor-en').innerHTML = item.content_en || item.abstract_en || '';
    $('#html-source-mm').value = $('#editor-mm').innerHTML;
    $('#html-source-en').value = $('#editor-en').innerHTML;

    switchStudioTab('compose');
    updateWordStats();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  let draftTimer = null;
  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (state.editingId) return;
      try {
        const draft = collectPayload();
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind: state.kind, payload: draft }));
        $('#draft-autosave-status').textContent = `Draft saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } catch {}
    }, 800);
  }

  function restoreLocalDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed?.payload) return;
      const p = parsed.payload;
      if (!p.title_mm && !p.content_mm) return;
      setKind(parsed.kind || 'articles');
      $('#field-title-mm').value = p.title_mm || '';
      $('#field-title-en').value = p.title_en || '';
      $('#field-excerpt-mm').value = p.excerpt_mm || p.abstract_mm || '';
      $('#field-excerpt-en').value = p.excerpt_en || p.abstract_en || '';
      $('#editor-mm').innerHTML = p.content_mm || '';
      $('#editor-en').innerHTML = p.content_en || '';
      $('#draft-autosave-status').textContent = 'Restored local draft';
    } catch {}
  }

  /* ========================================================================
   * Library, Analytics & Security Tabs Data Loading
   * ====================================================================== */
  async function loadWorkspaceData() {
    $('#field-date').value = new Date().toISOString().slice(0, 10);
    restoreLocalDraft();
    await Promise.all([
      loadLibraryAndSiteItems(),
      refreshAnalyticsTab(),
      refreshSecurityTab()
    ]);
  }

  async function loadLibraryAndSiteItems() {
    try {
      const [adminRes, siteArticles, sitePosts, sitePubs] = await Promise.all([
        apiFetch('/api/admin/items'),
        window.HtetData ? window.HtetData.getArticles() : Promise.resolve([]),
        window.HtetData ? window.HtetData.getPosts() : Promise.resolve([]),
        window.HtetData ? window.HtetData.getPublications() : Promise.resolve([])
      ]);
      state.adminItems = adminRes;
      state.siteItems = {
        articles: siteArticles || [],
        posts: sitePosts || [],
        publications: sitePubs || []
      };
      renderLibraryList();
    } catch (err) {
      toast(err.message || 'Could not load items', 'error');
    }
  }

  function renderLibraryList() {
    const kind = $('#library-filter-kind').value;
    const query = ($('#library-search-input').value || '').trim().toLowerCase();
    const container = $('#library-list-container');
    container.innerHTML = '';

    if (kind === 'deleted') {
      const deleted = state.adminItems.deleted || [];
      if (!deleted.length) {
        container.innerHTML = '<div class="py-10 text-center text-xs text-muted">ဖျက်ထားသော စာမူများ မရှိပါ။</div>';
        return;
      }
      deleted.forEach(d => {
        const row = document.createElement('div');
        row.className = 'py-3.5 flex items-center justify-between gap-3';
        row.innerHTML = `
          <div>
            <span class="px-2 py-0.5 rounded bg-cream border border-hairline text-[10px] font-mono uppercase">${escapeHtml(d.kind)}</span>
            <strong class="text-xs sm:text-sm ml-2 font-mono">${escapeHtml(d.id)}</strong>
          </div>
          <button type="button" class="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-semibold cursor-pointer">Restore</button>
        `;
        row.querySelector('button').addEventListener('click', async () => {
          await apiFetch(`/api/admin/restore/${encodeURIComponent(d.kind)}/${encodeURIComponent(d.id)}`, { method: 'POST', body: '{}' });
          toast('Restored ✓', 'ok');
          await loadLibraryAndSiteItems();
        });
        container.appendChild(row);
      });
      return;
    }

    const d1Map = new Map((state.adminItems[kind] || []).map(i => [i.id, { ...i, _cloud: true }]));
    const combinedMap = new Map(d1Map);
    (state.siteItems[kind] || []).forEach(i => {
      if (i && i.id && !combinedMap.has(i.id)) combinedMap.set(i.id, i);
    });

    const items = Array.from(combinedMap.values())
      .filter(i => {
        if (!query) return true;
        return `${i.title_mm || ''} ${i.title_en || ''} ${i.id || ''}`.toLowerCase().includes(query);
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    if (!items.length) {
      container.innerHTML = '<div class="py-10 text-center text-xs text-muted">စာမူများ မတွေ့ရှိပါ။</div>';
      return;
    }

    items.slice(0, 80).forEach(item => {
      const row = document.createElement('div');
      row.className = 'py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3';
      const title = item.title_mm || item.title_en || item.id;
      const badge = item._cloud
        ? '<span class="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-semibold">Cloud D1</span>'
        : '<span class="px-2 py-0.5 rounded-md bg-cream text-muted border border-hairline text-[10px]">Static</span>';
      const draftBadge = item.published === false
        ? '<span class="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 text-[10px] font-semibold">Draft</span>'
        : '';

      row.innerHTML = `
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            ${badge} ${draftBadge}
            <span class="text-[11px] text-muted font-mono">${escapeHtml(item.date || '')}</span>
          </div>
          <div class="font-serif-editorial font-bold text-sm sm:text-base text-charcoal truncate">${escapeHtml(title)}</div>
          <div class="text-[11px] font-mono text-faint truncate">${escapeHtml(item.id)}</div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${kind === 'articles' ? `<a href="article.html?id=${encodeURIComponent(item.id)}" target="_blank" class="px-2.5 py-1.5 rounded-xl border border-hairline bg-cream text-xs hover:bg-taupe-light/40" title="Open"><i class="ri-external-link-line"></i></a>` : ''}
          <button type="button" class="edit-btn px-3 py-1.5 rounded-xl bg-cream border border-hairline hover:border-vermilion/40 text-xs font-semibold cursor-pointer">Edit</button>
          <button type="button" class="del-btn px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-xs font-semibold cursor-pointer">Delete</button>
        </div>
      `;

      row.querySelector('.edit-btn').addEventListener('click', () => loadItemIntoComposer(kind, item));
      row.querySelector('.del-btn').addEventListener('click', async () => {
        if (!window.confirm(`"${title}" ကို ဖျက်သိမ်းရန် သေချာပါသလား?`)) return;
        await apiFetch(`/api/admin/${kind}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        toast('ဖျက်သိမ်းပြီးပါပြီ ✓', 'ok');
        await loadLibraryAndSiteItems();
      });

      container.appendChild(row);
    });
  }

  async function refreshAnalyticsTab() {
    try {
      const data = await apiFetch('/api/admin/analytics');
      $('#ana-total-views').textContent = String(data.totalViews || 0);
      const totalCloud = (state.adminItems.articles?.length || 0) + (state.adminItems.posts?.length || 0) + (state.adminItems.publications?.length || 0);
      $('#ana-cloud-items').textContent = String(totalCloud);

      const topEl = $('#ana-top-list');
      topEl.innerHTML = (data.top || []).length
        ? data.top.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span class="font-mono truncate pr-3">${escapeHtml(r.path)}${r.item_id ? ` · ${escapeHtml(r.item_id)}` : ''}</span><strong>${r.views}</strong></div>`).join('')
        : '<p class="text-muted">မှတ်တမ်းမရှိသေးပါ။</p>';

      const dailyEl = $('#ana-daily-list');
      dailyEl.innerHTML = (data.daily || []).length
        ? data.daily.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span class="font-mono">${escapeHtml(r.day)}</span><strong>${r.views} views</strong></div>`).join('')
        : '<p class="text-muted">နေ့စဉ်မှတ်တမ်း မရှိသေးပါ။</p>';
    } catch {}
  }

  async function refreshSecurityTab() {
    try {
      const [pkRes, auditRes] = await Promise.all([
        apiFetch('/api/admin/passkeys'),
        apiFetch('/api/admin/security/audit')
      ]);

      const passkeys = pkRes.passkeys || [];
      $('#ana-passkey-count').textContent = String(passkeys.length);

      const pkList = $('#passkeys-list');
      pkList.innerHTML = passkeys.length ? '' : '<p class="text-xs text-muted py-2">Passkey မထည့်သွင်းရသေးပါ။</p>';
      passkeys.forEach(pk => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between gap-3 p-3 rounded-2xl border border-hairline bg-cream';
        const used = pk.last_used_at ? new Date(pk.last_used_at).toLocaleString() : 'Never used yet';
        div.innerHTML = `
          <div class="min-w-0">
            <div class="font-semibold text-xs sm:text-sm flex items-center gap-1.5">
              <i class="ri-key-fill text-emerald-600"></i>
              <span class="truncate">${escapeHtml(pk.label)}</span>
            </div>
            <div class="text-[11px] text-muted">Created ${new Date(pk.created_at).toLocaleDateString()} • Last used: ${escapeHtml(used)}</div>
          </div>
          <button type="button" class="px-2.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-xs font-semibold cursor-pointer">Remove</button>
        `;
        div.querySelector('button').addEventListener('click', async () => {
          await apiFetch(`/api/admin/passkeys/${encodeURIComponent(pk.id)}`, { method: 'DELETE' });
          toast('Passkey removed', 'ok');
          await refreshSecurityTab();
        });
        pkList.appendChild(div);
      });

      const tbody = $('#audit-log-tbody');
      tbody.innerHTML = (auditRes.logs || []).map(l => `
        <tr>
          <td class="py-2 pr-3 font-mono whitespace-nowrap text-muted">${new Date(l.created_at).toLocaleString()}</td>
          <td class="py-2 pr-3 font-semibold">${escapeHtml(l.event)}</td>
          <td class="py-2 pr-3 text-muted">${escapeHtml(l.details || '')}</td>
          <td class="py-2 font-mono text-faint">${escapeHtml(l.ip_hash || '')}</td>
        </tr>
      `).join('');
    } catch (err) {
      console.error('Security refresh error:', err);
    }
  }

  function switchStudioTab(tabName) {
    state.activeTab = tabName;
    $$('.studio-tab-btn').forEach(btn => {
      const active = btn.getAttribute('data-studio-tab') === tabName;
      btn.className = active
        ? 'studio-tab-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 bg-vermilion text-white cursor-pointer'
        : 'studio-tab-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 text-muted hover:text-charcoal hover:bg-cream cursor-pointer';
    });
    $$('.studio-tab-panel').forEach(p => p.classList.add('hidden'));
    $(`#tab-${tabName}`)?.classList.remove('hidden');

    if (tabName === 'manage') renderLibraryList();
    if (tabName === 'analytics') refreshAnalyticsTab();
    if (tabName === 'security') refreshSecurityTab();
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ========================================================================
   * Event Wiring & Bootstrap
   * ====================================================================== */
  function init() {
    $('#studio-login-form')?.addEventListener('submit', handlePasswordSignIn);
    $('#btn-passkey-signin')?.addEventListener('click', handlePasskeySignIn);
    $('#studio-logout-btn')?.addEventListener('click', handleLogout);

    $('#toggle-pw-vis')?.addEventListener('click', () => {
      const inp = $('#login-password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('#studio-theme-cycle-btn')?.addEventListener('click', () => {
      if (window.HtetTheme && typeof window.HtetTheme.cycleTheme === 'function') {
        window.HtetTheme.cycleTheme();
      } else {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        document.documentElement.classList.toggle('dark', next === 'dark');
        try { localStorage.setItem('htet-theme', next); } catch {}
      }
    });

    $$('.studio-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchStudioTab(btn.getAttribute('data-studio-tab')));
    });

    $$('.kind-switch-btn').forEach(btn => {
      btn.addEventListener('click', () => setKind(btn.getAttribute('data-kind')));
    });

    $$('.editor-lang-btn').forEach(btn => {
      btn.addEventListener('click', () => switchEditorLang(btn.getAttribute('data-editor-lang')));
    });

    $('#btn-publish-item')?.addEventListener('click', publishCurrentItem);
    $('#btn-reset-composer')?.addEventListener('click', resetComposer);
    $('#btn-cancel-edit')?.addEventListener('click', resetComposer);

    $('#btn-preview-item')?.addEventListener('click', () => {
      const p = collectPayload();
      $('#preview-modal-title').textContent = state.editorLang === 'mm' ? p.title_mm : (p.title_en || p.title_mm);
      $('#preview-body').innerHTML = state.editorLang === 'mm' ? p.content_mm : (p.content_en || p.content_mm);
      if (p.image) {
        $('#preview-cover').src = p.image;
        $('#preview-cover').classList.remove('hidden');
      } else {
        $('#preview-cover').classList.add('hidden');
      }
      $('#studio-preview-modal').classList.remove('hidden');
    });
    $('#btn-close-preview')?.addEventListener('click', () => $('#studio-preview-modal').classList.add('hidden'));

    // File uploads
    $('#cover-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const res = await uploadFileToR2(file, 'media');
        $('#field-cover-url').value = res.url;
        $('#cover-preview-img').src = res.url;
        $('#cover-preview-box').classList.remove('hidden');
      } catch (err) {
        toast(err.message, 'error');
      }
      e.target.value = '';
    });

    $('#inline-image-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const res = await uploadFileToR2(file, 'media');
        insertHtmlAtCursor(`<figure class="my-5 text-center"><img src="${escapeHtml(res.url)}" alt="${escapeHtml(file.name)}" class="rounded-2xl shadow-sm mx-auto max-w-full"></figure><p><br></p>`);
      } catch (err) {
        toast(err.message, 'error');
      }
      e.target.value = '';
    });

    $('#doc-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const res = await uploadFileToR2(file, 'downloads');
        $('#field-pdf-url').value = res.url;
      } catch (err) {
        toast(err.message, 'error');
      }
      e.target.value = '';
    });

    $('#import-md-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const html = file.name.toLowerCase().endsWith('.html') ? text : simpleMarkdownToHtml(text);
      activeEditor().innerHTML = html;
      updateWordStats();
      scheduleDraftSave();
      toast(`Imported ${file.name} ✓`, 'ok');
      e.target.value = '';
    });

    // Library filters
    $('#library-filter-kind')?.addEventListener('change', renderLibraryList);
    $('#library-search-input')?.addEventListener('input', renderLibraryList);
    $('#btn-refresh-library')?.addEventListener('click', loadLibraryAndSiteItems);

    // Security tab actions
    $('#btn-register-passkey')?.addEventListener('click', handleRegisterPasskey);
    $('#btn-refresh-audit')?.addEventListener('click', refreshSecurityTab);
    $('#btn-revoke-sessions')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/security/revoke-sessions', { method: 'POST', body: '{}' });
        toast('အခြား Session များအားလုံးကို ပိတ်သိမ်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('#change-credentials-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/security/credentials', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: $('#sec-current-pw').value,
            newPassword: $('#sec-new-pw').value,
            newPasscode: $('#sec-new-pin').value.trim()
          })
        });
        $('#sec-current-pw').value = '';
        $('#sec-new-pw').value = '';
        $('#sec-new-pin').value = '';
        toast('Master Password / PIN အသစ်သိမ်းဆည်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    bindToolbarEvents();
    checkSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
