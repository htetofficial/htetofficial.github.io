/**
 * Htet Official — Single-Author Studio v4.0 Client Controller
 * Modular editorial CMS: Focus Mode, Bilingual Split, Editorial Workflow, Version Diff,
 * Research Citations (DOI/BibTeX), R2 Media Library, Calendar, P0 Audit, Backup & Export.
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

  const DRAFT_KEY = 'htet_studio_draft_v2';

  const state = {
    authenticated: false,
    method: null,
    activeTab: 'compose',
    kind: 'articles',
    writingMode: 'essay',
    editorLang: 'mm',
    lastFocusedEditor: 'mm',
    lastEditorRange: { mm: null, en: null },
    focusMode: false,
    htmlMode: false,
    editingId: null,
    libraryView: 'list',
    calDate: new Date(),
    adminItems: { articles: [], posts: [], publications: [], deleted: [] },
    siteItems: { articles: [], posts: [], publications: [] },
    mediaItems: [],
    viewCounts: {},
    pickerTarget: 'inline',
    lockdownActive: false,
    radarFilter: 'all',
    radarCollapseDups: true,
    lastAlertsPayload: null,
    vaultPassphrase: '',
    vaultItems: [],
    vaultAutoLockTimer: 0,
    lastRecoveryCodes: [],
    visitorFilter: 'all',
    lastVisitors: [],
    sitePages: {},
    contactMessages: []
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg, type = 'info') {
    const box = $('#studio-toast-container');
    if (!box) return;
    const el = document.createElement('div');
    const colors = {
      ok: 'bg-emerald-600 text-white border-emerald-500',
      error: 'bg-rose-600 text-white border-rose-500',
      info: 'bg-charcoal text-ivory border-hairline'
    };
    el.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-semibold flex items-center gap-2 transition-opacity ${colors[type] || colors.info}`;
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
    box.classList.toggle('hidden', !msg);
    txt.textContent = msg || '';
  }

  let stepUpResolver = null;
  function promptStepUpReauth() {
    return new Promise((resolve) => {
      const dlg = document.getElementById('studio-stepup-dialog');
      if (!dlg || typeof dlg.showModal !== 'function') return resolve(null);
      stepUpResolver = resolve;
      dlg.addEventListener('close', () => {
        if (stepUpResolver) { const r = stepUpResolver; stepUpResolver = null; r(null); }
      }, { once: true });
      dlg.showModal();
    });
  }

  async function apiFetch(path, options = {}, _retried = false) {
    const headers = new Headers(options.headers || {});
    headers.set('X-Requested-With', 'HtetStudio');
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 428 && data.stepUpRequired && !_retried) {
      const tok = await promptStepUpReauth();
      if (tok) {
        headers.set('X-Studio-StepUp', tok);
        return apiFetch(path, { ...options, headers }, true);
      }
    }
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /* ========================================================================
   * WebAuthn Utilities & Auth
   * ====================================================================== */
  function b64UrlToBuf(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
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

  function formatPasskeyCredential(cred, isReg) {
    const r = cred.response;
    const base = { id: cred.id, rawId: bufToB64Url(cred.rawId), type: cred.type, response: { clientDataJSON: bufToB64Url(r.clientDataJSON) } };
    if (isReg) {
      base.response.attestationObject = bufToB64Url(r.attestationObject);
      if (typeof r.getPublicKey === 'function' && r.getPublicKey()) base.response.publicKey = bufToB64Url(r.getPublicKey());
      if (typeof r.getPublicKeyAlgorithm === 'function') base.response.publicKeyAlgorithm = r.getPublicKeyAlgorithm();
      if (typeof r.getTransports === 'function') base.response.transports = r.getTransports();
    } else {
      base.response.authenticatorData = bufToB64Url(r.authenticatorData);
      base.response.signature = bufToB64Url(r.signature);
      if (r.userHandle) base.response.userHandle = bufToB64Url(r.userHandle);
    }
    return base;
  }

  const isNativeMacShell = () => Boolean(window.webkit?.messageHandlers?.htetStudioMac || navigator.userAgent.includes('HtetStudioMac'));
  const macPendingCalls = new Map();
  let macCallSeq = 0;
  function invokeMacNative(type, payload = {}) {
    if (!window.webkit?.messageHandlers?.htetStudioMac) {
      return Promise.resolve({ unsupported: true });
    }
    const requestId = `mac_${++macCallSeq}_${Date.now()}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        macPendingCalls.delete(requestId);
        resolve({ error: 'macOS Touch ID request timed out' });
      }, 65000);
      macPendingCalls.set(requestId, (res) => {
        clearTimeout(timer);
        resolve(res || {});
      });
      try {
        window.webkit.messageHandlers.htetStudioMac.postMessage({ type, requestId, ...payload });
      } catch (err) {
        clearTimeout(timer);
        macPendingCalls.delete(requestId);
        resolve({ error: err?.message || 'Bridge postMessage failed' });
      }
    });
  }
  window.__htetMacResolve = function(requestId, resultObj) {
    const fn = macPendingCalls.get(requestId);
    if (fn) {
      macPendingCalls.delete(requestId);
      fn(resultObj);
    }
  };

  async function checkSession() {
    try {
      const s = await apiFetch('/api/auth/session');
      state.authenticated = Boolean(s.authenticated);
      state.method = s.method || null;
      state.lockdownActive = Boolean(s.lockdown?.active);
      $('#lockdown-auth-banner')?.classList.toggle('hidden', !state.lockdownActive);
      $('#recovery-lockdown-pw')?.classList.toggle('hidden', !state.lockdownActive);
      if (state.lockdownActive) $('#recovery-login-box')?.classList.remove('hidden');
      if (s.passkeyOnly && !state.authenticated) {
        showAuthError('🔒 Passkey-only Mode ဖွင့်ထားပါသည် — Touch ID / Passkey (သို့) Recovery Code ဖြင့်သာ ဝင်ရောက်ပါ။');
      } else if (s.security?.locked && s.security.lockedUntil) {
        const mins = Math.max(1, Math.ceil((s.security.lockedUntil * 1000 - Date.now()) / 60000));
        showAuthError(`လုံခြုံရေးအရ ${mins} မိနစ် ခေတ္တပိတ်ထားပါသည်။`);
      }
      const pkPanel = $('#passkey-login-panel');
      if (isNativeMacShell()) {
        pkPanel?.classList.remove('hidden');
        const macStatus = await invokeMacNative('passkey_status', {
          allowIds: s.passkeyCount > 0 ? undefined : []
        });
        if ($('#passkey-hint-text')) {
          $('#passkey-hint-text').textContent = macStatus?.hasKey
            ? '🍎 macOS Touch ID Keychain Passkey အသင့်ရှိနေပါသည် (၁ ချက်နှိပ်၍ ဝင်နိုင်သည်)'
            : (s.passkeyCount > 0
                ? '🍎 ဤ Mac App တွင် Touch ID ချိတ်ဆက်ရန် Password + PIN ဖြင့် ၁ ကြိမ်ဝင်ပြီး Security Tab တွင် Add Passkey နှိပ်ပါ'
                : '🍎 Password + PIN ဖြင့် ဝင်ပြီး Security Tab တွင် Mac Touch ID Passkey ထည့်သွင်းနိုင်ပါသည်');
        }
      } else if (pkPanel && !window.PublicKeyCredential) pkPanel.classList.add('hidden');
      else if ($('#passkey-hint-text')) {
        $('#passkey-hint-text').textContent = s.passkeyCount > 0
          ? `စာရင်းသွင်းထားသော Passkey ${s.passkeyCount} ခု အသင့်ရှိနေပါသည်`
          : 'ဝင်ရောက်ပြီးပါက Security tab တွင် Touch ID / Passkey ထည့်သွင်းနိုင်ပါသည်';
      }
      renderAuthState();
      if (state.authenticated) await loadWorkspaceData();
    } catch (err) {
      console.error('Session check failed:', err);
      renderAuthState();
    }
  }

  function renderAuthState() {
    const auth = state.authenticated;
    $('#studio-auth-gate').classList.toggle('hidden', auth);
    $('#studio-workspace').classList.toggle('hidden', !auth);
    $('#studio-logout-btn').classList.toggle('hidden', !auth);
    $('#studio-logout-btn').classList.toggle('flex', auth);
    $('#studio-session-pill').classList.toggle('hidden', !auth);
    $('#studio-session-pill').classList.toggle('xl:flex', auth);
    if (!auth && $('#studio-intrusion-pill')) {
      $('#studio-intrusion-pill').classList.add('hidden');
      $('#studio-intrusion-pill').classList.remove('flex');
    }
    if (auth && $('#studio-auth-method-label')) {
      $('#studio-auth-method-label').textContent = state.method ? `Owner (${state.method})` : 'Owner Active';
    }
    syncStickyHeaderVisibility();
  }

  function updateStickyHeaderTitle() {
    const titleMm = $('#field-title-mm')?.value.trim() || '';
    const titleEn = $('#field-title-en')?.value.trim() || '';
    const title = activeEditorLang() === 'en' ? (titleEn || titleMm) : (titleMm || titleEn);
    const out = $('#sticky-article-title-text');
    if (out) out.textContent = title || 'စာမူအသစ် (Untitled Draft)';
    const btn = $('#studio-sticky-title-btn');
    if (btn) btn.title = title ? `${title} — Click to edit title` : 'Click to jump to Article Title';
  }

  function syncStickyHeaderVisibility() {
    const auth = state.authenticated;
    const isCompose = state.activeTab === 'compose';
    const menuWrap = $('#studio-header-menu-wrap');
    const centerWrap = $('#studio-sticky-center');
    const langWrap = $('#sticky-lang-group');

    if (menuWrap) menuWrap.classList.toggle('hidden', !auth);
    if (centerWrap) {
      centerWrap.classList.toggle('hidden', !(auth && isCompose));
      centerWrap.classList.toggle('flex', auth && isCompose);
    }
    if (langWrap) {
      langWrap.classList.toggle('hidden', !(auth && isCompose));
      langWrap.classList.toggle('inline-flex', auth && isCompose);
    }
    const dock = $('#studio-floating-dock');
    if (dock) {
      dock.classList.toggle('hidden', !(auth && isCompose));
      dock.classList.toggle('inline-flex', auth && isCompose);
    }
    const tabLabels = {
      compose: 'Compose',
      manage: 'Library',
      media: 'Media',
      calendar: 'Calendar',
      analytics: 'Analytics',
      pages: 'Pages & Inbox',
      vault: 'Vault',
      local: 'Local + AI',
      voice: 'Voice & Models',
      design: 'Cover & Design',
      downloads: 'Downloads',
      telegram: 'Bot & Readers',
      security: 'Security'
    };
    if ($('#studio-nav-menu-label')) $('#studio-nav-menu-label').textContent = tabLabels[state.activeTab] || 'Menu';
    $$('#studio-nav-menu-dropdown [data-menu-tab]').forEach(it => {
      const on = it.getAttribute('data-menu-tab') === state.activeTab;
      it.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (auth) updateStickyHeaderTitle();
  }

  async function handlePasswordSignIn(e) {
    e.preventDefault();
    showAuthError('');
    const btn = $('#btn-password-signin');
    btn.disabled = true;
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password: $('#login-password').value, passcode: $('#login-passcode').value.trim() })
      });
      state.authenticated = true;
      state.method = res.method || 'password+pin';
      $('#login-password').value = '';
      $('#login-passcode').value = '';
      toast('Htet Studio ကို ဖွင့်လှစ်ပြီးပါပြီ ✓', 'ok');
      renderAuthState();
      await loadWorkspaceData();
      if (isNativeMacShell()) {
        const st = await invokeMacNative('passkey_status', {});
        if (st && !st.unsupported && !st.hasKey) {
          toast('💡 Security Tab (⌘7) -> Add Passkey နှိပ်၍ ဤ Mac ၏ Touch ID ကို ချိတ်ဆက်ထားနိုင်ပါသည်', 'info');
        }
      }
    } catch (err) {
      const rem = err.data?.remaining !== undefined ? ` (ကျန်ရှိသည့်အကြိမ်: ${err.data.remaining})` : '';
      showAuthError(`${err.message}${rem}`);
    } finally {
      btn.disabled = false;
    }
  }

  async function handlePasskeySignIn() {
    showAuthError('');
    const btn = $('#btn-passkey-signin');
    btn.disabled = true;
    const startedAt = Date.now();
    try {
      const optRes = await apiFetch('/api/auth/passkey/login-options', { method: 'POST', body: '{}' });
      if (!optRes.hasPasskeys) {
        return showAuthError('Passkey မထည့်သွင်းရသေးပါ။ Master Password + PIN ဖြင့်ဝင်၍ Security Tab တွင် Passkey ထည့်ပါ။');
      }

      let serializedCred = null;
      if (isNativeMacShell()) {
        const macRes = await invokeMacNative('passkey_assert', { options: optRes.options });
        if (macRes?.noLocalKey) {
          showAuthError('🍎 ဤ Mac App ထဲတွင် Touch ID Passkey မချိတ်ဆက်ရသေးပါ — Master Password + PIN ဖြင့် ၁ ကြိမ်ဝင်ရောက်ပြီး Security Tab (⌘7) တွင် Passkey ထည့်သွင်းပါ။');
          $('#login-password')?.focus();
          return;
        }
        if (macRes?.cancelled) {
          return showAuthError('Touch ID စစ်ဆေးမှုကို ပိတ်လိုက်ပါသည် — ထပ်မံနှိပ်၍ ကြိုးစားနိုင်သည် (သို့) Password + PIN ဖြင့် ဝင်နိုင်ပါသည်။');
        }
        if (macRes?.error) throw new Error(macRes.error);
        serializedCred = macRes?.credential || null;
      }

      if (!serializedCred) {
        if (!window.PublicKeyCredential) return showAuthError('ဤ Browser သည် Passkey ကို မပံ့ပိုးသေးပါ။');
        const pk = optRes.options;
        pk.challenge = b64UrlToBuf(pk.challenge);
        if (Array.isArray(pk.allowCredentials)) pk.allowCredentials = pk.allowCredentials.map(c => ({ ...c, id: b64UrlToBuf(c.id) }));
        const cred = await navigator.credentials.get({ publicKey: pk });
        if (!cred) throw new Error('Cancelled');
        serializedCred = formatPasskeyCredential(cred, false);
      }

      const endpoint = state.lockdownActive ? '/api/auth/lockdown/deactivate' : '/api/auth/passkey/login-verify';
      const v = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ challengeId: optRes.challengeId, credential: serializedCred })
      });
      state.authenticated = true;
      state.lockdownActive = false;
      $('#lockdown-auth-banner')?.classList.add('hidden');
      state.method = v.method || 'passkey';
      toast(v.lockdownDeactivated ? '🔓 Emergency Lockdown ဖြုတ်ချပြီး Passkey ဖြင့် ဝင်ရောက်ပြီးပါပြီ ✓' : 'Touch ID / Passkey ဖြင့် ဝင်ရောက်ပြီးပါပြီ ✓', 'ok');
      renderAuthState();
      await loadWorkspaceData();
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        const fastRejected = (Date.now() - startedAt) < 450;
        showAuthError(fastRejected
          ? 'ဤ Browser / စက်တွင် အသုံးပြုနိုင်သော Passkey မတွေ့ပါ (သို့) OS Security Context က ပိတ်ထားပါသည် — အောက်ပါ Master Password + PIN ဖြင့် ဝင်၍ Security Tab တွင် ဤစက်အတွက် Passkey ထည့်ပါ။'
          : 'Touch ID / Passkey စစ်ဆေးမှုကို ပိတ်လိုက်ပါသည် — ထပ်မံနှိပ်၍ စမ်းနိုင်သည် (သို့) Password + PIN ဖြင့် ဝင်နိုင်ပါသည်။');
      } else {
        showAuthError(err?.message || 'Passkey sign-in failed');
      }
    } finally {
      btn.disabled = false;
    }
  }

  async function handleRegisterPasskey() {
    const label = ($('#passkey-label-input').value || '').trim()
      || (isNativeMacShell() ? 'Htet Studio Mac Touch ID' : `${navigator.platform || 'Device'} Passkey`);
    try {
      const optRes = await apiFetch('/api/auth/passkey/register-options', { method: 'POST', body: JSON.stringify({ label }) });
      let serializedCred = null;

      if (isNativeMacShell()) {
        const macRes = await invokeMacNative('passkey_register', { options: optRes.options, label });
        if (macRes?.cancelled) return toast('Touch ID Registration ကို ပိတ်လိုက်ပါသည်', 'info');
        if (macRes?.error) throw new Error(macRes.error);
        serializedCred = macRes?.credential || null;
      }

      if (!serializedCred) {
        if (!window.PublicKeyCredential) return toast('Passkeys not supported.', 'error');
        const pk = optRes.options;
        pk.challenge = b64UrlToBuf(pk.challenge);
        pk.user.id = b64UrlToBuf(pk.user.id);
        if (Array.isArray(pk.excludeCredentials)) pk.excludeCredentials = pk.excludeCredentials.map(c => ({ ...c, id: b64UrlToBuf(c.id) }));
        const cred = await navigator.credentials.create({ publicKey: pk });
        if (!cred) throw new Error('Cancelled');
        serializedCred = formatPasskeyCredential(cred, true);
      }

      await apiFetch('/api/auth/passkey/register-verify', {
        method: 'POST',
        body: JSON.stringify({ challengeId: optRes.challengeId, label, credential: serializedCred })
      });
      $('#passkey-label-input').value = '';
      toast(`Passkey "${label}" စာရင်းသွင်းပြီးပါပြီ ✓`, 'ok');
      await refreshSecurityTab();
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        toast('Passkey ထည့်သွင်းခြင်းကို ပိတ်လိုက်ပါသည် (သို့) ဤ Browser တွင် ခွင့်မပြုပါ', 'error');
      } else {
        toast(err.message || 'Passkey registration failed', 'error');
      }
    }
  }

  async function handleLogout() {
    try { await apiFetch('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    state.authenticated = false;
    state.method = null;
    clearTimeout(state.vaultAutoLockTimer);
    state.vaultPassphrase = '';
    state.vaultItems = [];
    if ($('#vault-passphrase-input')) $('#vault-passphrase-input').value = '';
    if ($('#vault-entry-secret')) $('#vault-entry-secret').value = '';
    if ($('#vault-items-list')) $('#vault-items-list').innerHTML = '';
    $('#vault-unlocked-area')?.classList.add('hidden');
    $('#vault-lock-screen')?.classList.remove('hidden');
    document.body.classList.remove('studio-focus-mode');
    renderAuthState();
    toast('Studio မှ ထွက်ခွာပြီးပါပြီ');
  }

  /* ========================================================================
   * Writing Interface: Focus Mode, Writing Modes, Bilingual Split & Toolbar
   * ====================================================================== */
  function activeEditorLang() {
    if (state.editorLang === 'en') return 'en';
    if (state.editorLang === 'mm') return 'mm';
    return state.lastFocusedEditor === 'en' ? 'en' : 'mm';
  }

  function activeEditor() {
    return activeEditorLang() === 'en' ? $('#editor-en') : $('#editor-mm');
  }

  function saveEditorSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const mm = $('#editor-mm'), en = $('#editor-en');
    if (mm && mm.contains(range.commonAncestorContainer)) {
      state.lastFocusedEditor = 'mm';
      state.lastEditorRange.mm = range.cloneRange();
    } else if (en && en.contains(range.commonAncestorContainer)) {
      state.lastFocusedEditor = 'en';
      state.lastEditorRange.en = range.cloneRange();
    }
  }

  function restoreEditorSelection(ed) {
    if (!ed) return;
    const lang = ed.id === 'editor-en' ? 'en' : 'mm';
    const sel = window.getSelection();
    const alreadyInside = sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer);
    ed.focus({ preventScroll: true });
    if (alreadyInside) return;
    const saved = state.lastEditorRange[lang];
    if (saved && ed.contains(saved.commonAncestorContainer)) {
      try {
        sel.removeAllRanges();
        sel.addRange(saved);
        return;
      } catch {}
    }
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  function syncHtmlToVisual() {
    const srcMm = $('#html-source-mm'), srcEn = $('#html-source-en');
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
    restoreEditorSelection(ed);
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(cmd, false, value);
    saveEditorSelection();
    updateToolbarStates();
    scheduleDraftSave();
    updateWordStats();
  }

  const BLOCK_LABELS = {
    P: 'Normal',
    H1: 'H1 Title',
    H2: 'H2 Section',
    H3: 'H3 Sub',
    H4: 'H4 Sub-sub',
    BLOCKQUOTE: 'Quote',
    PRE: 'Code'
  };

  function getBlockAncestor(node, ed) {
    let cur = node && node.nodeType === 1 ? node : node?.parentElement;
    while (cur && cur !== ed) {
      if (/^(P|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|PRE|LI|DIV)$/i.test(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function applyBlockStyle(tagName) {
    const tag = String(tagName || 'P').toUpperCase();
    const ed = activeEditor();
    restoreEditorSelection(ed);
    if (!ed.innerHTML.trim()) {
      ed.innerHTML = `<${tag.toLowerCase()}><br></${tag.toLowerCase()}>`;
      const el = ed.firstElementChild;
      if (el) {
        const r = document.createRange();
        r.setStart(el, 0);
        r.collapse(true);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
      }
    } else {
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('formatBlock', false, `<${tag}>`);
      const sel = window.getSelection();
      const blk = sel?.anchorNode ? getBlockAncestor(sel.anchorNode, ed) : null;
      if (blk && blk.tagName.toUpperCase() !== tag && !blk.closest('table, .studio-toc-block')) {
        const repl = document.createElement(tag.toLowerCase());
        repl.innerHTML = blk.innerHTML || '<br>';
        blk.replaceWith(repl);
        const r = document.createRange();
        r.selectNodeContents(repl);
        r.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(r);
      }
    }
    saveEditorSelection();
    syncHeadingIdsInEditor();
    updateToolbarStates();
    scheduleDraftSave();
    updateWordStats();
  }

  function rgbToHex(rgb) {
    const m = String(rgb || '').match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!m) return null;
    return '#' + [m[1], m[2], m[3]].map(n => Number(n).toString(16).padStart(2, '0')).join('');
  }

  function getCursorFontPt(el, ed) {
    let cur = el;
    while (cur && cur !== ed) {
      const fs = cur.style?.fontSize;
      if (fs) {
        if (fs.endsWith('pt')) return Math.round(parseFloat(fs));
        if (fs.endsWith('px')) return Math.round(parseFloat(fs) * 0.75);
      }
      cur = cur.parentElement;
    }
    const px = parseFloat(getComputedStyle(el || ed).fontSize || '16');
    return Math.max(8, Math.min(72, Math.round(px * 0.75)));
  }

  function applyFontFamily(family) {
    const ed = activeEditor();
    restoreEditorSelection(ed);
    const sel = window.getSelection();
    if (!family) {
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        ed.querySelectorAll('font[face]').forEach(f => {
          if (sel.containsNode(f, true)) f.removeAttribute('face');
        });
        document.execCommand('fontName', false, 'inherit');
      }
    } else {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('fontName', false, family);
    }
    saveEditorSelection();
    updateToolbarStates();
    scheduleDraftSave();
  }

  function applyFontSizePt(pt) {
    const sizePt = Math.max(8, Math.min(72, Math.round(Number(pt) || 12)));
    const ed = activeEditor();
    restoreEditorSelection(ed);
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (!sel.isCollapsed) {
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('fontSize', false, '7');
      const created = [];
      ed.querySelectorAll('font[size="7"]').forEach(f => {
        f.querySelectorAll('[style*="font-size"]').forEach(inner => { inner.style.fontSize = ''; });
        const span = document.createElement('span');
        span.style.fontSize = `${sizePt}pt`;
        span.innerHTML = f.innerHTML;
        f.replaceWith(span);
        created.push(span);
      });
      if (created.length) {
        const r = document.createRange();
        if (created.length === 1) {
          r.selectNodeContents(created[0]);
        } else {
          r.setStart(created[0], 0);
          const last = created[created.length - 1];
          r.setEnd(last, last.childNodes.length);
        }
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } else {
      const anchorEl = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
      const styledSpan = anchorEl?.closest?.('span[style*="font-size"]');
      if (styledSpan && ed.contains(styledSpan) && styledSpan.textContent.replace(/\u200B/g, '').length === 0) {
        styledSpan.style.fontSize = `${sizePt}pt`;
      } else {
        const span = document.createElement('span');
        span.style.fontSize = `${sizePt}pt`;
        span.textContent = '\u200B';
        const r = sel.getRangeAt(0);
        r.insertNode(span);
        const nr = document.createRange();
        nr.setStart(span.firstChild, 1);
        nr.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
    }
    saveEditorSelection();
    updateToolbarStates();
    scheduleDraftSave();
  }

  function stepFontSizePt(delta) {
    const curLabel = parseInt($('#tb-size-label')?.textContent || '12', 10) || 12;
    applyFontSizePt(curLabel + delta);
  }

  function insertHtmlAtCursor(html) {
    const ed = activeEditor();
    restoreEditorSelection(ed);
    document.execCommand('insertHTML', false, html);
    saveEditorSelection();
    scheduleDraftSave();
    updateWordStats();
  }

  function wrapSelectionWithTag(tagName) {
    const ed = activeEditor();
    restoreEditorSelection(ed);
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const anchorEl = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
    const existingTag = anchorEl?.closest?.(tagName);
    if (existingTag && ed.contains(existingTag)) {
      const textNode = document.createTextNode(existingTag.textContent || '');
      existingTag.replaceWith(textNode);
      const r = document.createRange();
      r.selectNodeContents(textNode);
      sel.removeAllRanges();
      sel.addRange(r);
      saveEditorSelection();
      updateToolbarStates();
      scheduleDraftSave();
      updateWordStats();
      return;
    }
    const text = sel.toString() || (tagName === 'mark' ? 'highlighted text' : 'code');
    insertHtmlAtCursor(`<${tagName}>${escapeHtml(text)}</${tagName}>&nbsp;`);
    updateToolbarStates();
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
    insertHtmlAtCursor(`<div class="${cfg.cls}"><p><strong>${cfg.label}</strong></p><p>${escapeHtml(selText)}</p></div><p><br></p>`);
  }

  function insertFootnoteAtCursor(kind = 'fn') {
    const ed = activeEditor();
    const isEnd = kind === 'en';
    const existing = Array.from(ed.querySelectorAll('.footnote-ref')).filter(el => (el.id || '').startsWith(isEnd ? 'enref-' : 'fnref-')).length;
    const num = existing + 1;
    const label = isEnd ? `E${num}` : `${num}`;
    const noteId = isEnd ? `en-${num}` : `fn-${num}`;
    const refId = isEnd ? `enref-${num}` : `fnref-${num}`;
    const noteText = window.prompt(`${isEnd ? 'Endnote' : 'Footnote'} [${label}] စာသား ထည့်ပါ:`, '') || `${isEnd ? 'Endnote' : 'Footnote'} reference detail.`;
    insertHtmlAtCursor(`<sup class="footnote-ref${isEnd ? ' endnote-ref' : ''}" id="${refId}"><a href="#${noteId}">[${label}]</a></sup>&nbsp;`);
    let sec = ed.querySelector('.studio-footnotes');
    if (!sec) {
      sec = document.createElement('section');
      sec.className = 'studio-footnotes';
      sec.innerHTML = '<h4>Footnotes &amp; Endnotes</h4><ol></ol>';
      ed.appendChild(sec);
    }
    const ol = sec.querySelector('ol') || (() => { const o = document.createElement('ol'); sec.appendChild(o); return o; })();
    const li = document.createElement('li');
    li.id = noteId;
    li.setAttribute('data-note-type', isEnd ? 'endnote' : 'fn');
    li.innerHTML = `<span class="fn-badge">${isEnd ? 'Endnote' : 'Note'}</span> ${escapeHtml(noteText)} <a href="#${refId}" class="fn-backref" aria-label="Return to text">↩</a>`;
    ol.appendChild(li);
    scheduleDraftSave();
    updateWordStats();
  }

  function renumberNotesInEditor() {
    const ed = activeEditor();
    if (!ed) return 0;
    const refs = Array.from(ed.querySelectorAll('.footnote-ref'));
    if (!refs.length) return 0;
    const ol = ed.querySelector('.studio-footnotes ol');
    let fnIdx = 0;
    let enIdx = 0;
    refs.forEach(sup => {
      const a = sup.querySelector('a');
      const oldTargetId = (a?.getAttribute('href') || '').replace(/^#/, '');
      const isEnd = sup.classList.contains('endnote-ref') || oldTargetId.startsWith('en-');
      const num = isEnd ? ++enIdx : ++fnIdx;
      const prefix = isEnd ? 'en' : 'fn';
      const label = isEnd ? `E${num}` : `${num}`;
      const newNoteId = `${prefix}-${num}`;
      const newRefId = `${prefix}ref-${num}`;
      sup.id = newRefId;
      if (a) {
        a.setAttribute('href', `#${newNoteId}`);
        a.textContent = `[${label}]`;
      }
      if (ol && oldTargetId) {
        const li = ol.querySelector(`[id="${CSS.escape(oldTargetId)}"]`);
        if (li) {
          li.id = newNoteId;
          const back = li.querySelector('a.fn-backref, a[href^="#fnref-"], a[href^="#enref-"]');
          if (back) back.setAttribute('href', `#${newRefId}`);
          ol.appendChild(li); // re-order in document sequence
        }
      }
    });
    scheduleDraftSave();
    updateWordStats();
    return fnIdx + enIdx;
  }

  function autoDetectHeadingsInEditor() {
    const ed = activeEditor();
    if (!ed) return 0;
    let converted = 0;
    const paras = Array.from(ed.querySelectorAll('p'));
    paras.forEach(p => {
      if (p.closest('.studio-toc-block, .studio-footnotes, table, blockquote')) return;
      const txt = (p.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 100) return;
      const txtBody = txt.replace(/^(?:[၀-၉\d]{1,2}(?:\.[၀-၉\d]{1,2})?[။\)\.]|\([၀-၉\d]{1,2}\))\s*/, '').trim();
      const sentenceCount = txtBody.split(/[။.!?]+/).filter(x => x.trim().length > 0).length;
      if (sentenceCount > 1 || /[,၊]$/.test(txt)) return;

      const startsWithProseConnector = /^(?:သို့သော်|ထို့ကြောင့်|ထို့အပြင်|ဥပမာ|သို့ဖြစ်ရာ|အမှန်စင်စစ်|တစ်နည်းအားဖြင့်|တကယ်တော့|အထူးသဖြင့်|အကယ်၍|however\b|therefore\b|moreover\b|furthermore\b|meanwhile\b|in addition\b|for example\b|additionally\b|consequently\b)/i.test(txt);
      if (startsWithProseConnector) return;

      const hasProseEnding = /(?:[။.]|(?:သည်|ပေ|မည်|ပြီ|၏|တယ်|ဘူး|ပါ)[။\s]*)$/.test(txt);
      const textNoWs = txt.replace(/\s+/g, '');
      const boldText = Array.from(p.querySelectorAll('strong, b')).map(el => el.textContent || '').join('').replace(/\s+/g, '');
      const isAllBold = boldText.length > 0 && boldText.length >= textNoWs.length * 0.85;
      const isNumberedSection = /^([၀-၉\d]{1,2}[။\)]|\([၀-၉\d]{1,2}\)|[0-9]{1,2}\.\s+\S|အခန်း\s*[\(（]?[၀-၉\d]+|(?:Chapter|Section|Part)\s+[0-9IVX]+|နိဒါန်း|နိဂုံး|အကျဉ်းချုပ်|ကိုးကားချက်များ|Introduction|Background|Methodology|Methods|Results|Discussion|Conclusion|References|Bibliography|Abstract)$/i.test(txt);
      const isSubSection = /^([၀-၉\d]+\.[၀-၉\d]+|\([က-အa-zA-Z0-9]\))/.test(txt);

      if ((isNumberedSection && txt.length <= 95 && (isAllBold || txt.length <= 80)) || (isAllBold && !hasProseEnding && txt.length <= 60)) {
        const h = document.createElement(isSubSection ? 'h3' : 'h2');
        h.innerHTML = p.innerHTML;
        p.replaceWith(h);
        converted++;
      }
    });
    if (converted) {
      syncHeadingIdsInEditor();
      updateWordStats();
      scheduleDraftSave();
    }
    return converted;
  }

  function closeToolbarMenus(exceptMenuId = null) {
    [['tb-block-menu', 'tb-block-btn'], ['tb-font-menu', 'tb-font-btn'], ['tb-size-menu', 'tb-size-btn'], ['tb-styles-menu', 'tb-styles-btn']].forEach(([menuId, btnId]) => {
      if (menuId === exceptMenuId) return;
      document.getElementById(menuId)?.classList.add('hidden');
      document.getElementById(btnId)?.setAttribute('aria-expanded', 'false');
    });
  }

  function updateToolbarStates() {
    const statusEl = $('#toolbar-live-status');
    const ed = activeEditor();
    const sel = window.getSelection();
    const hasSelInEd = !!(sel && sel.rangeCount > 0 && ed && ed.contains(sel.anchorNode));
    const anchorEl = hasSelInEd
      ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)
      : null;

    $$('#rich-toolbar button[data-cmd][aria-pressed]').forEach(btn => {
      const cmd = btn.getAttribute('data-cmd');
      let on = false;
      try { on = document.queryCommandState(cmd); } catch {}
      if (!on && anchorEl) {
        if (cmd === 'superscript') on = !!anchorEl.closest('sup');
        else if (cmd === 'subscript') on = !!anchorEl.closest('sub');
      }
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (anchorEl && ed) {
      const highlightBtn = $('#rich-toolbar button[data-action="highlight"]');
      const codeBtn = $('#rich-toolbar button[data-action="inlineCode"]');
      if (highlightBtn) highlightBtn.setAttribute('aria-pressed', anchorEl.closest('mark') ? 'true' : 'false');
      if (codeBtn) codeBtn.setAttribute('aria-pressed', anchorEl.closest('code') ? 'true' : 'false');

      // Block format readout
      const blk = getBlockAncestor(anchorEl, ed);
      const blkTag = blk ? blk.tagName.toUpperCase() : 'P';
      const normalizedBlock = BLOCK_LABELS[blkTag] ? blkTag : (blkTag === 'H5' || blkTag === 'H6' ? 'H4' : 'P');
      if ($('#tb-block-label')) $('#tb-block-label').textContent = BLOCK_LABELS[normalizedBlock] || 'Normal';
      $$('#tb-block-menu [data-block]').forEach(opt => {
        opt.setAttribute('aria-selected', opt.getAttribute('data-block') === normalizedBlock ? 'true' : 'false');
      });

      // Point size readout
      const pt = getCursorFontPt(anchorEl, ed);
      if ($('#tb-size-label')) $('#tb-size-label').textContent = `${pt}pt`;
      $$('#tb-size-menu [data-size-pt]').forEach(opt => {
        opt.setAttribute('aria-selected', Number(opt.getAttribute('data-size-pt')) === pt ? 'true' : 'false');
      });

      // Font family readout
      const fam = (getComputedStyle(anchorEl).fontFamily || '').toLowerCase();
      let famKey = '';
      let famLabel = 'Font';
      if (fam.includes('monospace') || fam.includes('sfmono') || fam.includes('courier')) {
        famKey = 'ui-monospace, SFMono-Regular, monospace'; famLabel = 'Mono';
      } else if (fam.includes('playfair')) {
        famKey = "'Playfair Display', 'Pyidaungsu', serif"; famLabel = 'Serif';
      } else if (fam.includes('plus jakarta')) {
        famKey = "'Plus Jakarta Sans', 'Pyidaungsu', sans-serif"; famLabel = 'Sans';
      } else if (fam.includes('pyidaungsu')) {
        famKey = "'Pyidaungsu', sans-serif"; famLabel = 'Pyidaungsu';
      }
      if ($('#tb-font-label')) $('#tb-font-label').textContent = famLabel;
      $$('#tb-font-menu [data-font]').forEach(opt => {
        opt.setAttribute('aria-selected', opt.getAttribute('data-font') === famKey ? 'true' : 'false');
      });

      // Color indicator sync
      const fgHex = rgbToHex(getComputedStyle(anchorEl).color);
      if (fgHex && $('#tb-forecolor')) $('#tb-forecolor').value = fgHex;

      // Live cursor badge in footer
      const flags = [];
      if ($('#rich-toolbar button[data-cmd="bold"]')?.getAttribute('aria-pressed') === 'true') flags.push('B');
      if ($('#rich-toolbar button[data-cmd="italic"]')?.getAttribute('aria-pressed') === 'true') flags.push('I');
      if ($('#rich-toolbar button[data-cmd="underline"]')?.getAttribute('aria-pressed') === 'true') flags.push('U');
      const badgeParts = [BLOCK_LABELS[normalizedBlock] || 'Normal'];
      if (famLabel !== 'Font') badgeParts.push(famLabel);
      badgeParts.push(`${pt}pt`);
      if (flags.length) badgeParts.push(flags.join(''));
      if ($('#editor-cursor-badge')) $('#editor-cursor-badge').textContent = badgeParts.join(' · ');
    }

    if (statusEl) statusEl.textContent = $('#editor-cursor-badge')?.textContent || 'Formatting state updated';
  }

  function bindToolbarAndSticky() {
    const toolbar = $('#rich-toolbar');
    const sticky = $('#rich-toolbar-sticky');
    if (sticky && !CSS.supports('container-type', 'scroll-state')) {
      const sentinel = document.createElement('div');
      sentinel.style.cssText = 'height:1px;width:100%;pointer-events:none;';
      sticky.parentNode.insertBefore(sentinel, sticky);
      new IntersectionObserver(([e]) => {
        sticky.classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top < 80);
      }, { threshold: [0] }).observe(sentinel);
    }
    if (!toolbar) return;

    // Roving-tabindex fallback ONLY when native focusgroup is unavailable
    if (!('focusGroup' in HTMLElement.prototype)) {
      const items = Array.from(toolbar.querySelectorAll('button, select, input[type="color"]'));
      items.forEach((it, idx) => it.setAttribute('tabindex', idx === 0 ? '0' : '-1'));
      toolbar.addEventListener('focusin', ({ target }) => {
        if (items.includes(target)) items.forEach(b => b.setAttribute('tabindex', b === target ? '0' : '-1'));
      });
      toolbar.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
        const curIdx = items.indexOf(document.activeElement);
        if (curIdx === -1) return;
        e.preventDefault();
        const rtl = getComputedStyle(toolbar).direction === 'rtl';
        let next = curIdx;
        if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = items.length - 1;
        else if (e.key === 'ArrowRight') next = (curIdx + (rtl ? -1 : 1) + items.length) % items.length;
        else if (e.key === 'ArrowLeft') next = (curIdx + (rtl ? 1 : -1) + items.length) % items.length;
        items[curIdx].setAttribute('tabindex', '-1');
        items[next].setAttribute('tabindex', '0');
        items[next].focus();
      });
    }

    // Preserve editor selection across toolbar button clicks on Safari
    toolbar.addEventListener('mousedown', (e) => {
      const tgt = e.target;
      if (tgt.closest('button, label.studio-toolbar-btn') && !tgt.closest('input')) {
        e.preventDefault();
      }
    });

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.closest('.studio-tb-dropdown')) return; // handled by dropdown listeners
      closeToolbarMenus();
      const cmd = btn.getAttribute('data-cmd');
      const action = btn.getAttribute('data-action');
      if (cmd) return execFormat(cmd);
      if (action === 'highlight') wrapSelectionWithTag('mark');
      else if (action === 'inlineCode') wrapSelectionWithTag('code');
      else if (action === 'calloutEditorial') insertCallout('editorial');
      else if (action === 'calloutAmber') insertCallout('amber');
      else if (action === 'calloutRose') insertCallout('rose');
      else if (action === 'calloutEmerald') insertCallout('emerald');
      else if (action === 'insertFootnote') insertFootnoteAtCursor('fn');
      else if (action === 'insertEndnote') insertFootnoteAtCursor('en');
      else if (action === 'openCitations') openDialog('studio-citation-dialog');
      else if (action === 'pickMedia') { state.pickerTarget = 'inline'; openMediaPickerDialog(); }
      else if (action === 'insertLink') {
        const url = window.prompt('လင့်ခ် URL ထည့်ပါ (https://...)');
        if (url && /^https?:\/\//i.test(url.trim())) execFormat('createLink', url.trim());
      } else if (action === 'insertTable') {
        const rows = Math.min(12, Math.max(1, Number(window.prompt('Rows:', '3') || 3)));
        const cols = Math.min(8, Math.max(1, Number(window.prompt('Columns:', '3') || 3)));
        const caption = window.prompt('Table Caption (optional):', 'Data Overview') || '';
        let html = '<table>';
        if (caption) html += `<caption>${escapeHtml(caption)}</caption>`;
        html += '<thead><tr>';
        for (let c = 1; c <= cols; c++) html += `<th scope="col">ခေါင်းစဉ် ${c}</th>`;
        html += '</tr></thead><tbody>';
        for (let r = 1; r < rows; r++) {
          html += '<tr>';
          for (let c = 1; c <= cols; c++) html += '<td>စာသား</td>';
          html += '</tr>';
        }
        html += '</tbody></table><p><br></p>';
        insertHtmlAtCursor(html);
      } else if (action === 'insertToc') {
        insertTocBlockIntoEditor();
      } else if (action === 'insertYoutube') {
        const raw = window.prompt('YouTube URL ထည့်ပါ:');
        if (!raw) return;
        const m = raw.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{6,})/);
        if (!m) return toast('YouTube Link မှန်ကန်မှုမရှိပါ', 'error');
        insertHtmlAtCursor(`<iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="Embedded YouTube Video" loading="lazy" allowfullscreen class="w-full aspect-video rounded-2xl border border-hairline my-4"></iframe><p><br></p>`);
      }
    });

    // Word-Style Dropdown Triggers (Block Style, Font Family, Point Size)
    [
      ['tb-block-btn', 'tb-block-menu'],
      ['tb-font-btn', 'tb-font-menu'],
      ['tb-size-btn', 'tb-size-menu'],
      ['tb-styles-btn', 'tb-styles-menu']
    ].forEach(([btnId, menuId]) => {
      const b = document.getElementById(btnId);
      const m = document.getElementById(menuId);
      if (!b || !m) return;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = m.classList.contains('hidden');
        closeToolbarMenus(willOpen ? menuId : null);
        m.classList.toggle('hidden', !willOpen);
        b.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    });

    // Always applies even if clicking the currently active option!
    $('#tb-block-menu')?.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-block]');
      if (!opt) return;
      e.stopPropagation();
      closeToolbarMenus();
      applyBlockStyle(opt.getAttribute('data-block'));
    });

    $('#tb-font-menu')?.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-font]');
      if (!opt) return;
      e.stopPropagation();
      closeToolbarMenus();
      applyFontFamily(opt.getAttribute('data-font'));
    });

    $('#tb-size-menu')?.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-size-pt]');
      if (!opt) return;
      e.stopPropagation();
      closeToolbarMenus();
      applyFontSizePt(Number(opt.getAttribute('data-size-pt')));
    });

    $('#tb-font-dec')?.addEventListener('click', () => stepFontSizePt(-1));
    $('#tb-font-inc')?.addEventListener('click', () => stepFontSizePt(+1));
    $('#btn-shortcuts-help')?.addEventListener('click', () => openDialog('studio-shortcuts-dialog'));

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.studio-tb-dropdown')) closeToolbarMenus();
    });

    $('#tb-forecolor')?.addEventListener('input', (e) => execFormat('foreColor', e.target.value));
    $('#tb-hilitecolor')?.addEventListener('input', (e) => execFormat('hiliteColor', e.target.value));

    // Saved Text Colors, Style Presets & Default Editor Typography
    const STYLE_PRESETS_KEY = 'htet_studio_style_presets_v1';
    const COLOR_SWATCHES_KEY = 'htet_studio_color_swatches_v1';
    const DEFAULT_TYPO_KEY = 'htet_studio_default_typography_v1';
    const DEFAULT_SWATCHES = ['#B83A2D', '#15803D', '#7E22CE', '#1D4ED8', '#B45309', '#1C1917'];
    const DEFAULT_PRESETS = [
      { id: 'builtin-h1-red', name: 'Red H1 Title', block: 'H1', fontFamily: "'Pyidaungsu', sans-serif", sizePt: 24, foreColor: '#DC2626', bold: true, builtin: true },
      { id: 'builtin-h2-green', name: 'Green H2 Section', block: 'H2', fontFamily: "'Pyidaungsu', sans-serif", sizePt: 16, foreColor: '#15803D', bold: true, builtin: true },
      { id: 'builtin-sub-purple', name: 'Purple Subtitle', block: 'H3', fontFamily: "'Pyidaungsu', sans-serif", sizePt: 15, foreColor: '#7E22CE', bold: false, builtin: true },
      { id: 'builtin-body-clean', name: 'Clean Body 14pt', block: 'P', fontFamily: "'Pyidaungsu', sans-serif", sizePt: 14, foreColor: '#1C1917', bold: false, builtin: true }
    ];

    const getSavedSwatches = () => {
      try {
        const custom = JSON.parse(localStorage.getItem(COLOR_SWATCHES_KEY) || '[]');
        return { defaults: DEFAULT_SWATCHES, custom: Array.isArray(custom) ? custom : [] };
      } catch { return { defaults: DEFAULT_SWATCHES, custom: [] }; }
    };
    const getSavedPresets = () => {
      try {
        const custom = JSON.parse(localStorage.getItem(STYLE_PRESETS_KEY) || '[]');
        return [...(Array.isArray(custom) ? custom : []), ...DEFAULT_PRESETS];
      } catch { return [...DEFAULT_PRESETS]; }
    };
    const applyDefaultEditorTypography = () => {
      try {
        const cfg = JSON.parse(localStorage.getItem(DEFAULT_TYPO_KEY) || 'null');
        if (!cfg) return;
        [$('#editor-mm'), $('#editor-en')].forEach(ed => {
          if (!ed) return;
          if (cfg.fontFamily) ed.style.fontFamily = cfg.fontFamily;
          if (cfg.sizePt) ed.style.fontSize = `${cfg.sizePt}pt`;
          if (cfg.foreColor) ed.style.color = cfg.foreColor;
        });
      } catch {}
    };
    applyDefaultEditorTypography();

    const readCursorStyleSnapshot = () => {
      const ed = activeEditor();
      restoreEditorSelection(ed);
      const sel = window.getSelection();
      const anchorEl = (sel && sel.rangeCount > 0 && ed && ed.contains(sel.anchorNode))
        ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)
        : ed;
      const blk = anchorEl && ed ? getBlockAncestor(anchorEl, ed) : null;
      const blockTag = blk ? blk.tagName.toUpperCase() : 'P';
      const normBlock = BLOCK_LABELS[blockTag] ? blockTag : 'P';
      const cs = anchorEl ? getComputedStyle(anchorEl) : null;
      const fgHex = (cs && rgbToHex(cs.color)) || $('#tb-forecolor')?.value || '#1C1917';
      const bgHex = cs && cs.backgroundColor && !/rgba?\(0,\s*0,\s*0,\s*0\)/i.test(cs.backgroundColor) ? rgbToHex(cs.backgroundColor) : '';
      const sizePt = anchorEl && ed ? getCursorFontPt(anchorEl, ed) : (parseInt($('#tb-size-label')?.textContent || '14', 10) || 14);
      let bold = false, italic = false, underline = false;
      try {
        bold = document.queryCommandState('bold') || Number(cs?.fontWeight || 400) >= 600;
        italic = document.queryCommandState('italic') || cs?.fontStyle === 'italic';
        underline = document.queryCommandState('underline');
      } catch {}
      const checkedFont = document.querySelector('#tb-font-menu [data-font][aria-selected="true"]')?.getAttribute('data-font') || '';
      return {
        block: normBlock,
        fontFamily: checkedFont || cs?.fontFamily || "'Pyidaungsu', sans-serif",
        sizePt,
        foreColor: fgHex,
        hiliteColor: bgHex,
        bold,
        italic,
        underline
      };
    };

    const applySavedStylePreset = (p) => {
      closeToolbarMenus();
      if (p.block) applyBlockStyle(p.block);
      if (p.fontFamily) applyFontFamily(p.fontFamily);
      if (p.sizePt) applyFontSizePt(p.sizePt);
      if (p.foreColor) {
        if ($('#tb-forecolor')) $('#tb-forecolor').value = p.foreColor;
        execFormat('foreColor', p.foreColor);
      }
      if (p.hiliteColor) {
        if ($('#tb-hilitecolor')) $('#tb-hilitecolor').value = p.hiliteColor;
        execFormat('hiliteColor', p.hiliteColor);
      }
      const syncCmd = (cmd, want) => {
        try {
          if (Boolean(document.queryCommandState(cmd)) !== Boolean(want)) execFormat(cmd);
        } catch {}
      };
      syncCmd('bold', p.bold);
      syncCmd('italic', p.italic);
      syncCmd('underline', p.underline);
      toast(`Applied style "${p.name}" ✓`, 'ok');
    };

    const renderSavedStylesMenu = () => {
      const swBox = $('#saved-color-swatches-list');
      if (swBox) {
        const { defaults, custom } = getSavedSwatches();
        const all = [
          ...custom.map(hex => ({ hex, custom: true })),
          ...defaults.filter(h => !custom.includes(h)).map(hex => ({ hex, custom: false }))
        ];
        swBox.innerHTML = '';
        all.forEach(({ hex, custom: isCust }) => {
          const wrap = document.createElement('div');
          wrap.className = 'inline-flex items-center gap-0.5';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'w-6 h-6 rounded-full border border-hairline shadow-2xs cursor-pointer hover:scale-110 transition-transform';
          btn.style.backgroundColor = hex;
          btn.title = `Apply Text Color ${hex}`;
          btn.setAttribute('aria-label', `Apply text color ${hex}`);
          btn.addEventListener('mousedown', (ev) => ev.preventDefault());
          btn.addEventListener('click', () => {
            if ($('#tb-forecolor')) $('#tb-forecolor').value = hex;
            execFormat('foreColor', hex);
            closeToolbarMenus();
          });
          wrap.appendChild(btn);
          if (isCust) {
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'text-[10px] text-muted hover:text-rose-600 cursor-pointer leading-none';
            del.textContent = '×';
            del.title = `Remove ${hex}`;
            del.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const next = custom.filter(c => c !== hex);
              localStorage.setItem(COLOR_SWATCHES_KEY, JSON.stringify(next));
              renderSavedStylesMenu();
            });
            wrap.appendChild(del);
          }
          swBox.appendChild(wrap);
        });
      }

      const prBox = $('#saved-style-presets-list');
      if (prBox) {
        const list = getSavedPresets();
        prBox.innerHTML = '';
        list.forEach(p => {
          const row = document.createElement('div');
          row.className = 'flex items-center justify-between gap-1.5 rounded-lg hover:bg-cream border border-hairline/70 px-2 py-1.5';
          const applyBtn = document.createElement('button');
          applyBtn.type = 'button';
          applyBtn.className = 'flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer';
          applyBtn.innerHTML = `
            <span class="w-6 h-6 rounded-md border border-hairline flex items-center justify-center text-xs shrink-0 bg-card ${p.bold ? 'font-bold' : ''}" style="color:${escapeHtml(p.foreColor || '#1C1917')}${p.hiliteColor ? `;background:${escapeHtml(p.hiliteColor)}` : ''}">Aa</span>
            <span class="min-w-0 flex-1">
              <span class="block text-[11px] font-semibold text-charcoal truncate">${escapeHtml(p.name)}</span>
              <span class="block text-[9px] font-mono text-muted">${escapeHtml(p.block || 'P')} · ${p.sizePt || 14}pt${p.bold ? ' · Bold' : ''}${p.italic ? ' · Italic' : ''}</span>
            </span>`;
          applyBtn.addEventListener('mousedown', (ev) => ev.preventDefault());
          applyBtn.addEventListener('click', () => applySavedStylePreset(p));
          row.appendChild(applyBtn);
          if (!p.builtin) {
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'px-1.5 py-0.5 rounded text-muted hover:text-rose-600 text-xs cursor-pointer shrink-0';
            del.textContent = '×';
            del.title = 'Delete style preset';
            del.addEventListener('click', (ev) => {
              ev.stopPropagation();
              try {
                const cur = JSON.parse(localStorage.getItem(STYLE_PRESETS_KEY) || '[]');
                localStorage.setItem(STYLE_PRESETS_KEY, JSON.stringify(cur.filter(x => x.id !== p.id)));
              } catch {}
              renderSavedStylesMenu();
            });
            row.appendChild(del);
          }
          prBox.appendChild(row);
        });
      }
    };
    renderSavedStylesMenu();

    $('#btn-save-color-swatch')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const hex = ($('#tb-forecolor')?.value || '#B83A2D').toUpperCase();
      const { custom } = getSavedSwatches();
      if (!custom.includes(hex)) {
        custom.unshift(hex);
        localStorage.setItem(COLOR_SWATCHES_KEY, JSON.stringify(custom.slice(0, 16)));
      }
      renderSavedStylesMenu();
      toast(`🎨 Saved color swatch ${hex} ✓`, 'ok');
    });

    $('#btn-save-style-preset')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const snap = readCursorStyleSnapshot();
      const suggested = `${snap.block} ${snap.sizePt}pt ${snap.foreColor}${snap.bold ? ' Bold' : ''}`;
      const name = window.prompt('သိမ်းဆည်းမည့် Style Preset အမည် ရေးထည့်ပါ:', suggested);
      if (!name || !name.trim()) return;
      try {
        const cur = JSON.parse(localStorage.getItem(STYLE_PRESETS_KEY) || '[]');
        cur.unshift({ id: `sp-${Date.now().toString(36)}`, name: name.trim().slice(0, 40), ...snap, builtin: false });
        localStorage.setItem(STYLE_PRESETS_KEY, JSON.stringify(cur.slice(0, 20)));
      } catch {}
      renderSavedStylesMenu();
      toast(`💾 Style Preset "${name.trim()}" ကို သိမ်းဆည်းပြီးပါပြီ ✓`, 'ok');
    });

    $('#btn-save-default-typography')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const snap = readCursorStyleSnapshot();
      try {
        localStorage.setItem(DEFAULT_TYPO_KEY, JSON.stringify({
          fontFamily: snap.fontFamily,
          sizePt: snap.sizePt,
          foreColor: snap.foreColor
        }));
      } catch {}
      applyDefaultEditorTypography();
      closeToolbarMenus();
      toast(`📌 Default Editor Typography (${snap.sizePt}pt · ${snap.foreColor}) ကို သိမ်းပြီးပါပြီ ✓`, 'ok');
    });

    $('#btn-toggle-html-mode').addEventListener('click', () => {
      syncHtmlToVisual();
      state.htmlMode = !state.htmlMode;
      $('#btn-toggle-html-mode').setAttribute('aria-pressed', state.htmlMode ? 'true' : 'false');
      ['mm', 'en'].forEach(l => {
        const ed = $(`#editor-${l}`), src = $(`#html-source-${l}`);
        ed.classList.toggle('hidden', state.htmlMode);
        src.classList.toggle('hidden', !state.htmlMode);
      });
    });

    let selRaf = 0;
    const scheduleSelSync = () => {
      cancelAnimationFrame(selRaf);
      selRaf = requestAnimationFrame(() => {
        saveEditorSelection();
        updateToolbarStates();
      });
    };
    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      const mm = $('#editor-mm'), en = $('#editor-en');
      if (sel && sel.rangeCount > 0 && ((mm && mm.contains(sel.anchorNode)) || (en && en.contains(sel.anchorNode)))) {
        scheduleSelSync();
      }
    });

    [$('#editor-mm'), $('#editor-en')].forEach(ed => {
      if (!ed) return;
      const lang = ed.id === 'editor-en' ? 'en' : 'mm';
      ed.addEventListener('focus', () => { state.lastFocusedEditor = lang; saveEditorSelection(); updateToolbarStates(); });
      ed.addEventListener('keyup', scheduleSelSync);
      ed.addEventListener('mouseup', scheduleSelSync);
      ed.addEventListener('input', () => { updateWordStats(); scheduleDraftSave(); });
      ed.addEventListener('keydown', (e) => handleEditorKeydown(e, ed));
    });
  }

  function handleEditorKeydown(e, ed) {
    // 1. Tab / Shift+Tab navigation inside tables or indenting
    if (e.key === 'Tab') {
      const cell = window.getSelection()?.anchorNode?.parentElement?.closest?.('td, th');
      if (cell) {
        const table = cell.closest('table');
        const cells = Array.from(table?.querySelectorAll('th, td') || []);
        const idx = cells.indexOf(cell);
        if (idx !== -1) {
          e.preventDefault();
          const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
          const targetCell = cells[nextIdx];
          if (targetCell) {
            const r = document.createRange();
            r.selectNodeContents(targetCell);
            r.collapse(false);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(r);
            saveEditorSelection();
          }
          return;
        }
      }
    }

    // 2. Exit Heading on Enter when caret is at the end (Word-style)
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed) {
        const h = sel.anchorNode?.parentElement?.closest?.('h1, h2, h3, h4, h5, h6');
        if (h && ed.contains(h) && !h.closest('.studio-toc-block')) {
          const r = sel.getRangeAt(0);
          const afterRange = document.createRange();
          afterRange.selectNodeContents(h);
          afterRange.setStart(r.endContainer, r.endOffset);
          if (afterRange.toString().length === 0) {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            h.insertAdjacentElement('afterend', p);
            const nr = document.createRange();
            nr.setStart(p, 0);
            nr.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nr);
            saveEditorSelection();
            updateToolbarStates();
            updateWordStats();
            scheduleDraftSave();
            return;
          }
        }
      }
    }

    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const key = e.key.toLowerCase();

    // Use e.code for Option combos because macOS Option alters e.key
    if (e.altKey && !e.shiftKey) {
      if (e.code === 'Digit0') { e.preventDefault(); return applyBlockStyle('P'); }
      if (e.code === 'Digit1') { e.preventDefault(); return applyBlockStyle('H1'); }
      if (e.code === 'Digit2') { e.preventDefault(); return applyBlockStyle('H2'); }
      if (e.code === 'Digit3') { e.preventDefault(); return applyBlockStyle('H3'); }
      if (e.code === 'Digit4') { e.preventDefault(); return applyBlockStyle('H4'); }
      if (e.code === 'KeyQ') { e.preventDefault(); return applyBlockStyle('BLOCKQUOTE'); }
      if (e.code === 'KeyC') { e.preventDefault(); return applyBlockStyle('PRE'); }
      if (e.code === 'KeyF') { e.preventDefault(); return insertFootnoteAtCursor('fn'); }
      if (e.code === 'KeyM') { e.preventDefault(); return openDialog('studio-citation-dialog'); }
      if (e.code === 'Slash') { e.preventDefault(); return openDialog('studio-shortcuts-dialog'); }
    }

    if (e.shiftKey && !e.altKey) {
      if (key === 'x') { e.preventDefault(); return execFormat('strikeThrough'); }
      if (key === 'h') { e.preventDefault(); return wrapSelectionWithTag('mark'); }
      if (key === '7' || e.code === 'Digit7') { e.preventDefault(); return execFormat('insertOrderedList'); }
      if (key === '8' || e.code === 'Digit8') { e.preventDefault(); return execFormat('insertUnorderedList'); }
      if (key === 'l') { e.preventDefault(); return execFormat('justifyLeft'); }
      if (key === 'e') { e.preventDefault(); return execFormat('justifyCenter'); }
      if (key === 'r') { e.preventDefault(); return execFormat('justifyRight'); }
      if (key === 'j') { e.preventDefault(); return execFormat('justifyFull'); }
      if (e.key === '>' || e.code === 'Period' || e.key === '+') { e.preventDefault(); return stepFontSizePt(+1); }
      if (e.key === '<' || e.code === 'Comma' || e.key === '_') { e.preventDefault(); return stepFontSizePt(-1); }
    }

    if (!e.shiftKey && !e.altKey) {
      if (key === 'b') { e.preventDefault(); return execFormat('bold'); }
      if (key === 'i') { e.preventDefault(); return execFormat('italic'); }
      if (key === 'u') { e.preventDefault(); return execFormat('underline'); }
      if (key === 'e') { e.preventDefault(); return wrapSelectionWithTag('code'); }
      if (key === '\\') { e.preventDefault(); return execFormat('removeFormat'); }
      if (key === 'k') {
        e.preventDefault();
        const url = window.prompt('လင့်ခ် URL ထည့်ပါ (https://...)');
        if (url && /^https?:\/\//i.test(url.trim())) execFormat('createLink', url.trim());
      }
    }
  }

  function syncHeadingIdsInEditor() {
    const ed = activeEditor();
    if (!ed || !window.HtetStudioResearch) return [];
    const maxDepth = Number($('#toc-depth-select')?.value || 4);
    const headings = Array.from(ed.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    headings.forEach((h, idx) => {
      if (h.closest('.studio-toc-block')) return;
      if (!h.id) {
        const txt = (h.textContent || '').toLowerCase().replace(/[^\p{L}\p{N}\s-]+/gu, '').trim().replace(/\s+/g, '-').slice(0, 48);
        h.id = txt ? `sec-${idx + 1}-${txt}` : `sec-${idx + 1}`;
      }
    });
    return window.HtetStudioResearch.extractOutline(ed.innerHTML, maxDepth);
  }

  function insertTocBlockIntoEditor() {
    const ed = activeEditor();
    if (!ed || !window.HtetStudioResearch) return;
    const outline = syncHeadingIdsInEditor();
    if (!outline.length) {
      return toast('မာတိကာထည့်ရန် Heading (H1–H6) အနည်းဆုံး ၁ ခု အရင်ရေးပါ', 'error');
    }
    const itemsHtml = outline.map(o =>
      `<li style="padding-left:${o.relDepth * 16}px"><a href="#${escapeHtml(o.id)}"><span class="toc-num">${escapeHtml(o.number)}.</span> ${escapeHtml(o.text)}</a></li>`
    ).join('');
    const tocHtml = `<nav class="studio-toc-block" aria-label="မာတိကာ (Table of Contents)"><strong>မာတိကာ (Table of Contents)</strong><ol>${itemsHtml}</ol></nav><p><br></p>`;
    const existing = ed.querySelector('.studio-toc-block');
    if (existing) {
      existing.outerHTML = `<nav class="studio-toc-block" aria-label="မာတိကာ (Table of Contents)"><strong>မာတိကာ (Table of Contents)</strong><ol>${itemsHtml}</ol></nav>`;
      scheduleDraftSave();
      updateWordStats();
      toast('မာတိကာ (TOC) ကို Update လုပ်ပြီးပါပြီ ✓', 'ok');
    } else {
      insertHtmlAtCursor(tocHtml);
      toast('မာတိကာ (TOC) ကို စာမူထဲသို့ ထည့်သွင်းပြီးပါပြီ ✓', 'ok');
    }
  }

  function renderLiveOutline(html) {
    const listEl = $('#studio-outline-list');
    const statsEl = $('#studio-structure-stats');
    if (!listEl || !window.HtetStudioResearch) return;
    const maxDepth = Number($('#toc-depth-select')?.value || 4);
    const outline = window.HtetStudioResearch.extractOutline(html, maxDepth);
    const stats = window.HtetStudioResearch.extractDocumentStats ? window.HtetStudioResearch.extractDocumentStats(html) : null;

    if (!outline.length) {
      listEl.innerHTML = '<p class="text-[11px] text-muted italic">Heading (H1–H6) များ ရေးသားလိုက်ပါက မာတိကာ အလိုအလျောက် ပေါ်လာပါမည်။</p>';
    } else {
      const skippedCount = outline.filter(o => o.skippedLevel).length;
      listEl.innerHTML = outline.map((o) => `
        <div class="group flex items-center gap-1 rounded-lg hover:bg-cream border border-transparent hover:border-hairline pr-1 transition-colors">
          <button type="button" data-outline-idx="${o.index}" class="studio-focusable flex-1 min-w-0 text-left px-2 py-1.5 flex items-center gap-1.5 cursor-pointer" style="padding-left:${8 + o.relDepth * 12}px">
            <span class="px-1.5 py-0.5 rounded bg-vermilion/10 text-vermilion font-mono text-[9px] font-bold shrink-0">H${o.level}</span>
            <span class="font-mono text-[10px] text-muted shrink-0">${escapeHtml(o.number)}.</span>
            <span class="truncate text-[11px] ${o.relDepth === 0 ? 'font-semibold text-charcoal' : 'text-muted'}">${escapeHtml(o.text)}</span>
            ${o.skippedLevel ? '<span class="ml-auto text-amber-600 text-[10px]" title="Skipped heading level">⚠</span>' : ''}
          </button>
          <button type="button" data-demote-idx="${o.index}" class="studio-focusable opacity-60 group-hover:opacity-100 px-1.5 py-0.5 rounded text-[10px] font-mono text-muted hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0" title="Normal စာပိုဒ် (<p>) သို့ ပြန်ပြောင်းရန်" aria-label="Convert heading to normal paragraph">¶</button>
        </div>
      `).join('') + (skippedCount ? '<p class="text-[10px] text-amber-700 dark:text-amber-300 pt-1">⚠ Heading level ခုန်ကျော်ထားသည်များ တွေ့ရပါသည် (ဥပမာ H1 → H3)။</p>' : '');

      listEl.querySelectorAll('button[data-outline-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-outline-idx'));
          const ed = activeEditor();
          const targets = Array.from(ed.querySelectorAll('h1, h2, h3, h4, h5, h6'));
          const target = targets[idx];
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('studio-heading-flash');
            setTimeout(() => target.classList.remove('studio-heading-flash'), 1200);
          }
        });
      });

      listEl.querySelectorAll('button[data-demote-idx]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(btn.getAttribute('data-demote-idx'));
          const ed = activeEditor();
          const targets = Array.from(ed.querySelectorAll('h1, h2, h3, h4, h5, h6'));
          const target = targets[idx];
          if (target) {
            const p = document.createElement('p');
            p.innerHTML = target.innerHTML;
            target.replaceWith(p);
            updateWordStats();
            scheduleDraftSave();
            toast('Normal စာပိုဒ် (<p>) သို့ ပြန်ပြောင်းပြီးပါပြီ ✓');
          }
        });
      });
    }

    if (statsEl && stats) {
      statsEl.innerHTML = [
        `<span>¶ ${stats.paragraphs}</span>`,
        `<span>▦ Tables: ${stats.tables}</span>`,
        `<span>🖼 Images: ${stats.images}</span>`,
        `<span>🔗 Links: ${stats.links}</span>`,
        `<span>[^] Notes: ${stats.footnotes}</span>`
      ].join(' · ');
    }
  }

  function updateWordStats() {
    const html = activeEditor()?.innerHTML || '';
    const text = (activeEditor()?.innerText || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const mins = Math.max(1, Math.ceil(words / 180));
    const maxDepth = Number($('#toc-depth-select')?.value || 4);
    const outline = window.HtetStudioResearch ? window.HtetStudioResearch.extractOutline(html, maxDepth) : [];
    $('#stat-word-count').textContent = String(words);
    if ($('#stat-char-count')) $('#stat-char-count').textContent = String(chars);
    $('#stat-read-time').textContent = String(mins);
    $('#stat-heading-count').textContent = String(outline.length);
    if ($('#toc-quick-count')) $('#toc-quick-count').textContent = outline.length ? `${outline.length} sections (TOC)` : '';
    renderLiveOutline(html);
    if (typeof updateWritingGoalUi === 'function') updateWritingGoalUi(words);
  }

  function applyWritingMode(mode) {
    state.writingMode = mode;
    if (mode === 'journal') state.kind = 'posts';
    else if (mode === 'manuscript') state.kind = 'publications';
    else state.kind = 'articles';

    $('#group-post-type').classList.toggle('hidden', state.kind !== 'posts');
    $('#group-article-meta').classList.toggle('hidden', state.kind !== 'articles');
    $('#group-pub-meta').classList.toggle('hidden', state.kind !== 'publications');
    if (mode === 'research' && $('#details-research-panel')) $('#details-research-panel').open = true;
    if (mode === 'journal' && !state.editingId) setWorkflowStatus('draft');
    scheduleDraftSave();
  }

  function switchEditorLang(lang) {
    state.editorLang = lang;
    $$('.editor-lang-btn').forEach(b => {
      const active = b.getAttribute('data-editor-lang') === lang;
      const inSticky = !!b.closest('#sticky-lang-group');
      b.className = active
        ? `editor-lang-btn ${inSticky ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded-lg font-bold bg-vermilion text-white cursor-pointer`
        : `editor-lang-btn ${inSticky ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded-lg font-bold text-muted hover:text-charcoal cursor-pointer`;
    });
    const split = lang === 'split';
    $('#lang-fields-mm').classList.toggle('hidden', lang === 'en');
    $('#lang-fields-en').classList.toggle('hidden', lang === 'mm');
    $('#editor-wrap-mm').classList.toggle('hidden', lang === 'en');
    $('#editor-wrap-en').classList.toggle('hidden', lang === 'mm');
    $('#editors-grid').classList.toggle('lg:grid-cols-2', split);
    if (lang === 'en') state.lastFocusedEditor = 'en';
    else if (lang === 'mm') state.lastFocusedEditor = 'mm';
    updateStickyHeaderTitle();
    updateToolbarStates();
    updateWordStats();
  }

  function toggleFocusMode(force) {
    state.focusMode = typeof force === 'boolean' ? force : !state.focusMode;
    document.body.classList.toggle('studio-focus-mode', state.focusMode);
    $('#btn-focus-mode')?.setAttribute('aria-pressed', state.focusMode ? 'true' : 'false');
    toast(state.focusMode ? 'Focus Mode ဖွင့်ထားသည် (Ctrl+Shift+F ဖြင့် ပိတ်နိုင်သည်)' : 'Full Workspace သို့ ပြန်လည်ရောက်ရှိပါပြီ');
  }

  function setWorkflowStatus(status) {
    const sel = $('#field-workflow-status');
    if (sel) sel.value = status;
    $('#field-scheduled-at')?.classList.toggle('hidden', status !== 'scheduled');
    const labels = {
      draft: 'Save Draft',
      in_review: 'Save In Review',
      scheduled: 'Schedule Post',
      published: 'Publish Live',
      archived: 'Archive Item'
    };
    if ($('#btn-publish-label')) $('#btn-publish-label').textContent = labels[status] || 'Save';
  }

  /* ========================================================================
   * Native <dialog> Helpers
   * ====================================================================== */
  function openDialog(id) {
    const dlg = document.getElementById(id);
    if (dlg && typeof dlg.showModal === 'function') dlg.showModal();
  }

  function initDialogFallbacks() {
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dlg) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      $$('dialog[closedby="any"]').forEach(dlg => {
        let downOut = false;
        dlg.addEventListener('pointerdown', (e) => { downOut = outside(e, dlg); });
        dlg.addEventListener('pointerup', (e) => { if (downOut && outside(e, dlg)) dlg.close(); });
      });
    }
  }

  /* ========================================================================
   * Media Upload, Media Library & Media Picker
   * ====================================================================== */
  async function uploadFileToR2(file, folder = 'media', isPrivate = false) {
    let uploadTarget = file;
    if (window.HtetPrivacy?.inspectImageAndStripMetadata && /\.(jpe?g|png|webp)$/i.test(file.name)) {
      const res = await window.HtetPrivacy.inspectImageAndStripMetadata(file);
      uploadTarget = res.cleanedFile || file;
      if (res.stripped) {
        const warnNote = res.warnings?.length ? ` (${res.warnings.length} metadata/EXIF warning stripped)` : ' (EXIF/GPS stripped)';
        toast(`🛡️ Privacy Clean: ${file.name}${warnNote}`, 'info');
      }
    } else if (window.HtetPrivacy?.inspectPdfMetadata && /\.pdf$/i.test(file.name)) {
      const pdfWarns = await window.HtetPrivacy.inspectPdfMetadata(file);
      if (pdfWarns.length) {
        toast(`⚠️ PDF Metadata Found: ${pdfWarns[0]} — Consider Private upload if confidential`, 'info');
      }
    }
    const form = new FormData();
    form.append('file', uploadTarget);
    form.append('folder', folder);
    form.append('visibility', isPrivate ? 'private' : 'public');
    let res;
    if (window.HtetStudioProgress?.xhrUploadWithProgress) {
      res = await window.HtetStudioProgress.xhrUploadWithProgress(`${API_BASE}/api/admin/upload`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'HtetStudio' },
        body: form,
        taskTitle: `Upload${isPrivate ? ' 🔒' : ''}: ${uploadTarget.name}`,
        totalBytes: uploadTarget.size || 0
      });
    } else {
      toast(`Uploading ${uploadTarget.name} to ${isPrivate ? 'Private R2' : 'R2'}...`, 'info');
      res = await apiFetch('/api/admin/upload', { method: 'POST', body: form });
    }
    toast(`Uploaded ${uploadTarget.name}${isPrivate ? ' (🔒 Private)' : ''} ✓`, 'ok');
    return res;
  }

  async function refreshMediaLibrary() {
    try {
      const res = await apiFetch('/api/admin/media');
      state.mediaItems = res.items || [];
      renderMediaGrid();
    } catch {}
  }

  function renderMediaGrid() {
    const grid = $('#media-library-grid');
    if (!grid) return;
    const filter = $('#media-filter-type')?.value || 'all';
    const items = state.mediaItems.filter(m => {
      if (filter === 'all') return true;
      if (filter === 'private') return m.visibility === 'private' || String(m.key || '').startsWith('private-media/');
      return m.media_kind === filter;
    });
    if (!items.length) {
      grid.innerHTML = '<div class="col-span-full py-10 text-center text-xs text-muted">Media ဖိုင်များ မရှိသေးပါ။</div>';
      return;
    }
    grid.innerHTML = items.map(m => {
      const isPriv = m.visibility === 'private' || String(m.key || '').startsWith('private-media/');
      const preview = m.media_kind === 'image'
        ? `<img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.alt_text || m.filename)}" class="w-full h-32 object-cover">`
        : `<div class="w-full h-32 flex flex-col items-center justify-center bg-cream text-muted"><i class="${m.media_kind === 'audio' ? 'ri-music-2-line' : m.media_kind === 'video' ? 'ri-video-line' : 'ri-file-text-line'} text-3xl text-vermilion"></i><span class="text-[10px] mt-1 font-mono uppercase">${escapeHtml(m.media_kind)}</span></div>`;
      const canDel = m.key.startsWith('media/') || m.key.startsWith('private-media/') || m.key.startsWith('downloads/uploads/');
      return `
        <article class="rounded-2xl border ${isPriv ? 'border-amber-500/40 bg-amber-500/5' : 'border-hairline bg-card'} overflow-hidden flex flex-col justify-between text-xs">
          <div class="relative">
            ${preview}
            ${isPriv ? '<span class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-charcoal/90 text-ivory text-[10px] font-bold">🔒 Private</span>' : ''}
          </div>
          <div class="p-3 space-y-2">
            <div class="font-semibold truncate" title="${escapeHtml(m.filename)}">${escapeHtml(m.filename)}</div>
            <div class="text-[10px] text-muted font-mono">${(Number(m.size || 0) / 1024).toFixed(1)} KB</div>
            <input type="text" data-alt-key="${escapeHtml(m.key)}" value="${escapeHtml(m.alt_text || '')}" placeholder="Alt text..." class="media-alt-input studio-field w-full px-2 py-1 rounded-lg border border-hairline bg-cream text-[11px]">
            <div class="flex flex-wrap gap-1 pt-1">
              <button type="button" data-copy-url="${escapeHtml(m.url)}" class="px-2 py-1 rounded-lg bg-cream border border-hairline font-semibold cursor-pointer">Copy URL</button>
              <button type="button" data-insert-media="${escapeHtml(m.url)}" data-kind="${escapeHtml(m.media_kind)}" class="px-2 py-1 rounded-lg bg-vermilion/10 text-vermilion font-semibold cursor-pointer">Insert</button>
              ${canDel ? `<button type="button" data-del-media="${escapeHtml(m.key)}" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 cursor-pointer">Del</button>` : ''}
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function openMediaPickerDialog() {
    const grid = $('#media-picker-grid');
    if (!grid) return;
    if (!state.mediaItems.length) refreshMediaLibrary();
    grid.innerHTML = state.mediaItems.slice(0, 48).map(m => `
      <button type="button" data-pick-url="${escapeHtml(m.url)}" data-pick-kind="${escapeHtml(m.media_kind)}" data-pick-alt="${escapeHtml(m.alt_text || m.filename)}" class="text-left rounded-2xl border border-hairline bg-cream hover:border-vermilion overflow-hidden p-2 space-y-1.5 cursor-pointer">
        ${m.media_kind === 'image' ? `<img src="${escapeHtml(m.url)}" alt="" class="w-full h-24 object-cover rounded-xl">` : `<div class="h-24 flex items-center justify-center font-mono uppercase text-vermilion">${escapeHtml(m.media_kind)}</div>`}
        <div class="truncate font-semibold">${escapeHtml(m.filename)}</div>
      </button>`).join('') || '<p class="text-muted col-span-full">No uploaded media found.</p>';
    openDialog('studio-media-picker-dialog');
  }

  /* ========================================================================
   * Serialize, Publish, Revisions, Cloud Drafts, Preview Link & Link Check
   * ====================================================================== */
  function collectPayload() {
    if (state.htmlMode) syncHtmlToVisual();
    const titleMm = $('#field-title-mm').value.trim();
    const titleEn = $('#field-title-en').value.trim();
    const contentMm = $('#editor-mm').innerHTML.trim();
    const contentEn = $('#editor-en').innerHTML.trim();
    const excerptMm = $('#field-excerpt-mm').value.trim();
    const excerptEn = $('#field-excerpt-en').value.trim();
    const status = $('#field-workflow-status').value || 'draft';
    const scheduledAt = status === 'scheduled' ? $('#field-scheduled-at').value : '';
    const date = $('#field-date').value || (scheduledAt ? scheduledAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
    const slug = $('#field-slug').value.trim();
    const refs = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
    const readMins = Math.max(1, Number($('#field-read-mins').value || $('#stat-read-time').textContent || 3));
    const image = $('#field-cover-url').value.trim();
    const pdf = $('#field-pdf-url').value.trim();
    const customAuthor = $('#field-author-custom')?.value.trim() || 'ထက် (Htet)';
    const secondaryCats = ($('#field-secondary-cats')?.value || '').split(/[,၊]+/).map(s => s.trim()).filter(Boolean);
    const pubMeta = {
      author: customAuthor,
      articleType: $('#field-article-type')?.value.trim() || '',
      discipline: $('#field-discipline')?.value.trim() || '',
      languageLabel: $('#field-language-label')?.value.trim() || '',
      publicationVenue: $('#field-pub-venue')?.value.trim() || '',
      publicationStatus: $('#field-pub-status-note')?.value.trim() || '',
      pubVersion: $('#field-pub-version')?.value.trim() || '',
      peerReviewStatus: $('#field-peer-review')?.value.trim() || '',
      doiIssn: $('#field-doi-issn')?.value.trim() || '',
      funding: $('#field-funding')?.value.trim() || '',
      history: $('#field-pub-history')?.value.trim() || ''
    };

    const payload = {
      id: state.editingId || slug || undefined,
      slug: slug || state.editingId || undefined,
      writing_mode: state.writingMode,
      status,
      scheduled_at: scheduledAt || undefined,
      published: status === 'published',
      title_mm: titleMm || titleEn,
      title_en: titleEn || titleMm,
      content_mm: contentMm,
      content_en: contentEn || '',
      date,
      author: customAuthor,
      author_mm: customAuthor,
      author_en: customAuthor,
      category_mm: $('#field-cat-mm').value.trim() || 'ဆောင်းပါးနှင့် မှတ်စု',
      category_en: $('#field-cat-en').value.trim() || 'Essay & Notes',
      secondary_categories: secondaryCats.length ? secondaryCats : undefined,
      tags: $('#field-tags').value.split(',').map(s => s.trim()).filter(Boolean),
      image: image || undefined,
      cover_image: image || undefined,
      source_url: $('#field-source-url').value.trim() || undefined,
      methodology_mm: $('#field-methodology-mm')?.value.trim() || undefined,
      methodology_en: $('#field-methodology-en')?.value.trim() || undefined,
      article_type: pubMeta.articleType || undefined,
      discipline: pubMeta.discipline || undefined,
      language_label: pubMeta.languageLabel || undefined,
      publication_venue: pubMeta.publicationVenue || undefined,
      pub_version: pubMeta.pubVersion || undefined,
      version: pubMeta.pubVersion || undefined,
      peer_review_status: pubMeta.peerReviewStatus || undefined,
      peerReviewStatus: pubMeta.peerReviewStatus || undefined,
      doi_issn: pubMeta.doiIssn || undefined,
      doi: pubMeta.doiIssn || undefined,
      orcid: '0009-0004-7908-2949',
      license: 'CC BY-NC-SA 4.0',
      funding: pubMeta.funding || undefined,
      publication_history: pubMeta.history || undefined,
      publication_meta: Object.values(pubMeta).some(Boolean) ? pubMeta : undefined,
      references: refs,
      citations: refs,
      seo_title: $('#field-seo-title')?.value.trim() || undefined,
      seo_description: $('#field-seo-desc')?.value.trim() || undefined,
      canonical_url: $('#field-canonical-url')?.value.trim() || undefined,
      audio_url: $('#field-audio-url')?.value.trim() || undefined,
      audio_url_en: $('#field-audio-url-en')?.value.trim() || undefined,
      audio_voice: $('#field-audio-voice')?.value.trim() || undefined,
      audio_duration_sec: $('#field-audio-duration')?.value ? Number($('#field-audio-duration').value) : undefined
    };

    if (state.kind === 'articles') {
      payload.category = $('#field-category-key').value || 'research';
      payload.excerpt_mm = excerptMm;
      payload.excerpt_en = excerptEn;
      payload.reading_time = readMins;
      payload.read_time_mm = `${readMins} မိနစ်`;
      payload.read_time_en = `${readMins} min read`;
      payload.references = refs;
      payload.citations = refs;
      if (pdf) { payload.pdf_download = pdf; payload.pdf_file = pdf; }
    } else if (state.kind === 'posts') {
      payload.type = $('#field-post-type').value || 'note';
      payload.tag_mm = payload.category_mm;
      payload.tag_en = payload.category_en;
      payload.location_mm = 'ရန်ကုန်မြို့';
      payload.location_en = 'Yangon, Myanmar';
      payload.read_time_mm = `${readMins} မိနစ်`;
      payload.read_time_en = `${readMins} min`;
      if (pdf) { payload.pdf_download = pdf; payload.pdf_file = pdf; }
    } else {
      payload.category = 'monograph';
      payload.publisher = $('#field-publisher').value.trim() || 'Htet Official Archive';
      payload.publisher_mm = payload.publisher;
      payload.publisher_en = payload.publisher;
      payload.pages = $('#field-pages').value.trim() || `${readMins} min read`;
      payload.abstract_mm = excerptMm || contentMm.replace(/<[^>]*>/g, '').slice(0, 260);
      payload.abstract_en = excerptEn || contentEn.replace(/<[^>]*>/g, '').slice(0, 260);
      payload.references = refs;
      payload.citations = refs;
      if (pdf) { payload.pdf_url = pdf; payload.pdf_file = pdf; }
    }
    return payload;
  }

  async function publishCurrentItem(skipPrivacyCheck = false) {
    const payload = collectPayload();
    if (!payload.title_mm) return toast('ခေါင်းစဉ် (Title) ထည့်သွင်းပေးပါ', 'error');
    if (payload.status === 'scheduled' && !payload.scheduled_at) {
      return toast('Scheduled အတွက် ရက်စွဲနှင့် အချိန် ရွေးချယ်ပေးပါ', 'error');
    }
    if (skipPrivacyCheck !== true && payload.status === 'published' && window.HtetPrivacy?.scanContentForPiiAndTrackers) {
      const warnings = window.HtetPrivacy.scanContentForPiiAndTrackers({
        titleMm: payload.title_mm, titleEn: payload.title_en,
        excerptMm: payload.excerpt_mm, excerptEn: payload.excerpt_en,
        contentMm: payload.content_mm, contentEn: payload.content_en,
        methodologyMm: payload.methodology_mm, methodologyEn: payload.methodology_en
      });
      if (warnings.length) {
        const listEl = $('#privacy-findings-list');
        if (listEl) {
          listEl.innerHTML = warnings.map(w => `
            <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35">
              <div class="font-bold text-charcoal">${w.type === 'tracker' ? '🔗' : '⚠️'} ${escapeHtml(w.label)}</div>
              <div class="text-[11px] font-mono text-muted mt-0.5 break-all">${escapeHtml(w.detail)}</div>
            </div>`).join('');
        }
        $('#btn-clean-tracking-links')?.classList.toggle('hidden', !warnings.some(w => w.type === 'tracker'));
        openDialog('studio-privacy-dialog');
        return;
      }
    }
    const btn = $('#btn-publish-item');
    btn.disabled = true;
    $('#btn-publish-label').textContent = 'Saving...';
    try {
      const res = await apiFetch(`/api/admin/${state.kind}`, { method: 'POST', body: JSON.stringify(payload) });
      localStorage.removeItem(DRAFT_KEY);
      try { localStorage.removeItem('htet_studio_emergency_recovery_v1'); $('#studio-recovery-banner')?.classList.add('hidden'); } catch {}
      $('#draft-autosave-status').textContent = `Saved (${res.status}) ✓`;
      toast(`"${payload.title_mm.slice(0, 28)}" ကို ${res.status} အဖြစ် သိမ်းဆည်းပြီးပါပြီ ✓`, 'ok');
      try { window.webkit?.messageHandlers?.htetStudioMac?.postMessage({ type: 'notify', title: 'Htet Studio Saved', body: `"${payload.title_mm.slice(0, 42)}" (${res.status})` }); } catch {}
      state.editingId = res.id;
      $('#editing-banner').classList.remove('hidden');
      $('#editing-item-id').textContent = res.id;
      $('#editing-status-pill').textContent = res.status;
      await loadLibraryAndSiteItems();
    } catch (err) {
      toast(err.message || 'Save failed', 'error');
    } finally {
      btn.disabled = false;
      setWorkflowStatus($('#field-workflow-status').value);
    }
  }

  function resetComposer() {
    state.editingId = null;
    $('#editing-banner').classList.add('hidden');
    $('#editing-item-id').textContent = '';
    ['#field-title-mm', '#field-title-en', '#field-excerpt-mm', '#field-excerpt-en', '#field-slug', '#field-cat-mm', '#field-cat-en', '#field-secondary-cats', '#field-tags', '#field-cover-url', '#field-pdf-url', '#field-audio-url', '#field-audio-url-en', '#field-audio-voice', '#field-audio-duration', '#field-source-url', '#field-references', '#field-methodology-mm', '#field-methodology-en', '#field-author-custom', '#field-article-type', '#field-discipline', '#field-language-label', '#field-pub-venue', '#field-pub-status-note', '#field-pub-version', '#field-peer-review', '#field-doi-issn', '#field-funding', '#field-pub-history', '#field-seo-title', '#field-seo-desc', '#field-canonical-url', '#field-scheduled-at', '#private-preview-url-out'].forEach(sel => {
      if ($(sel)) $(sel).value = '';
    });
    $('#compose-audio-preview-wrap')?.classList.add('hidden');
    $('#private-preview-url-out')?.classList.add('hidden');
    $('#field-date').value = new Date().toISOString().slice(0, 10);
    setWorkflowStatus('draft'); // Draft by default!
    $('#editor-mm').innerHTML = '';
    $('#editor-en').innerHTML = '';
    $('#html-source-mm').value = '';
    $('#html-source-en').value = '';
    $('#cover-preview-box').classList.add('hidden');
    renderStudioReferencesList();
    updateStickyHeaderTitle();
    updateToolbarStates();
    updateWordStats();
    localStorage.removeItem(DRAFT_KEY);
  }

  function loadItemIntoComposer(kind, item, asDuplicate = false) {
    const mode = item.writing_mode || (kind === 'posts' ? 'journal' : kind === 'publications' ? 'manuscript' : 'essay');
    $('#compose-writing-mode').value = mode;
    applyWritingMode(mode);
    state.kind = kind;
    state.editingId = asDuplicate ? null : item.id;
    $('#editing-banner').classList.toggle('hidden', asDuplicate);
    $('#editing-item-id').textContent = asDuplicate ? '' : item.id;
    const status = asDuplicate ? 'draft' : (item.status || (item.published === false ? 'draft' : 'published'));
    $('#editing-status-pill').textContent = status;
    setWorkflowStatus(status);
    if (item.scheduled_at) $('#field-scheduled-at').value = String(item.scheduled_at).slice(0, 16);

    $('#field-title-mm').value = asDuplicate ? `${item.title_mm || ''} (Copy)` : (item.title_mm || '');
    $('#field-title-en').value = asDuplicate ? `${item.title_en || ''} (Copy)` : (item.title_en || '');
    $('#field-excerpt-mm').value = item.excerpt_mm || item.abstract_mm || '';
    $('#field-excerpt-en').value = item.excerpt_en || item.abstract_en || '';
    $('#field-slug').value = asDuplicate ? '' : (item.slug || item.id || '');
    $('#field-date').value = (item.date || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    $('#field-cat-mm').value = item.category_mm || item.tag_mm || '';
    $('#field-cat-en').value = item.category_en || item.tag_en || '';
    if ($('#field-secondary-cats')) {
      $('#field-secondary-cats').value = Array.isArray(item.secondary_categories) ? item.secondary_categories.join(', ') : '';
    }
    $('#field-tags').value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
    $('#field-cover-url').value = item.image || item.cover_image || '';
    $('#field-pdf-url').value = item.pdf_file || item.pdf_download || item.pdf_url || '';
    $('#field-source-url').value = item.source_url || '';
    $('#field-references').value = Array.isArray(item.references || item.citations) ? (item.references || item.citations).join('\n') : '';
    $('#field-methodology-mm').value = item.methodology_mm || '';
    if ($('#field-methodology-en')) $('#field-methodology-en').value = item.methodology_en || '';
    const pm = item.publication_meta || {};
    if ($('#field-author-custom')) $('#field-author-custom').value = item.author || pm.author || '';
    if ($('#field-article-type')) $('#field-article-type').value = item.article_type || pm.articleType || '';
    if ($('#field-discipline')) $('#field-discipline').value = item.discipline || pm.discipline || '';
    if ($('#field-language-label')) $('#field-language-label').value = item.language_label || pm.languageLabel || '';
    if ($('#field-pub-venue')) $('#field-pub-venue').value = item.publication_venue || pm.publicationVenue || '';
    if ($('#field-pub-status-note')) $('#field-pub-status-note').value = pm.publicationStatus || '';
    if ($('#field-pub-version')) $('#field-pub-version').value = item.pub_version || pm.pubVersion || '';
    if ($('#field-peer-review')) $('#field-peer-review').value = item.peer_review_status || pm.peerReviewStatus || '';
    if ($('#field-doi-issn')) $('#field-doi-issn').value = item.doi_issn || pm.doiIssn || '';
    if ($('#field-funding')) $('#field-funding').value = item.funding || pm.funding || '';
    $('#field-pub-history').value = item.publication_history || pm.history || '';
    $('#field-seo-title').value = item.seo_title || '';
    $('#field-seo-desc').value = item.seo_description || '';
    $('#field-canonical-url').value = item.canonical_url || '';
    if ($('#field-audio-url')) $('#field-audio-url').value = item.audio_url || '';
    if ($('#field-audio-url-en')) $('#field-audio-url-en').value = item.audio_url_en || '';
    if ($('#field-audio-voice')) $('#field-audio-voice').value = item.audio_voice || '';
    if ($('#field-audio-duration')) $('#field-audio-duration').value = item.audio_duration_sec ? String(item.audio_duration_sec) : '';
    const prevAud = item.audio_url || item.audio_url_en || '';
    $('#compose-audio-preview-wrap')?.classList.toggle('hidden', !prevAud);
    if (prevAud && $('#compose-audio-preview')) $('#compose-audio-preview').src = prevAud;
    if (item.reading_time) $('#field-read-mins').value = String(item.reading_time);
    if (kind === 'posts' && item.type) $('#field-post-type').value = item.type;
    if (kind === 'articles' && item.category) $('#field-category-key').value = item.category;
    if (kind === 'publications') {
      $('#field-publisher').value = item.publisher || '';
      $('#field-pages').value = item.pages || '';
    }
    const cover = item.image || item.cover_image || '';
    $('#cover-preview-box').classList.toggle('hidden', !cover);
    if (cover) $('#cover-preview-img').src = cover;

    $('#editor-mm').innerHTML = item.content_mm || item.abstract_mm || '';
    $('#editor-en').innerHTML = item.content_en || item.abstract_en || '';
    $('#html-source-mm').value = $('#editor-mm').innerHTML;
    $('#html-source-en').value = $('#editor-en').innerHTML;

    switchStudioTab('compose');
    renderStudioReferencesList();
    updateStickyHeaderTitle();
    updateWordStats();
    localController?.renderCopilotAudit?.(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  let draftTimer = null;
  let localController = null;
  let voiceController = null;
  const EMERGENCY_RECOVERY_KEY = 'htet_studio_emergency_recovery_v1';

  let writingGoalTarget = (() => {
    try { return Math.max(100, Number(localStorage.getItem('htet_studio_word_goal_v1')) || 1500); } catch { return 1500; }
  })();

  function updateWritingGoalUi(words = null) {
    const btn = $('#btn-writing-goal');
    if (!btn) return;
    if (words === null) {
      const txt = (activeEditor()?.innerText || '').trim();
      words = txt ? txt.split(/\s+/).length : 0;
    }
    const pct = Math.min(100, Math.round((words / Math.max(1, writingGoalTarget)) * 100));
    btn.textContent = `🎯 ${words.toLocaleString()} / ${writingGoalTarget.toLocaleString()} (${pct}%)`;
    btn.classList.toggle('border-emerald-500/60', pct >= 100);
    btn.classList.toggle('text-emerald-700', pct >= 100);
  }

  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        const draft = collectPayload();
        const hasBody = (draft.title_mm || draft.title_en || (draft.content_mm || '').replace(/<[^>]+>/g, '').trim() || (draft.content_en || '').replace(/<[^>]+>/g, '').trim());
        if (hasBody) {
          localStorage.setItem(EMERGENCY_RECOVERY_KEY, JSON.stringify({
            savedAt: Date.now(),
            editingId: state.editingId || null,
            kind: state.kind,
            writingMode: state.writingMode,
            payload: draft
          }));
        }
        if (state.editingId) {
          $('#draft-autosave-status').textContent = `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
          return;
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind: state.kind, writingMode: state.writingMode, payload: draft }));
        $('#draft-autosave-status').textContent = `Draft saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } catch {}
    }, 800);
  }

  function restoreLocalDraft() {
    try {
      const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (!parsed?.payload || (!parsed.payload.title_mm && !parsed.payload.title_en && !parsed.payload.content_mm && !parsed.payload.content_en)) return;
      const p = parsed.payload;
      if (parsed.writingMode) { $('#compose-writing-mode').value = parsed.writingMode; applyWritingMode(parsed.writingMode); }
      $('#field-title-mm').value = p.title_mm || '';
      $('#field-title-en').value = p.title_en || '';
      $('#field-excerpt-mm').value = p.excerpt_mm || p.abstract_mm || '';
      $('#field-excerpt-en').value = p.excerpt_en || p.abstract_en || '';
      if ($('#field-methodology-mm')) $('#field-methodology-mm').value = p.methodology_mm || '';
      if ($('#field-methodology-en')) $('#field-methodology-en').value = p.methodology_en || '';
      if ($('#field-secondary-cats') && Array.isArray(p.secondary_categories)) $('#field-secondary-cats').value = p.secondary_categories.join(', ');
      if ($('#field-pub-history') && p.publication_history) $('#field-pub-history').value = p.publication_history;
      if (Array.isArray(p.references) && $('#field-references')) $('#field-references').value = p.references.join('\n');
      $('#editor-mm').innerHTML = p.content_mm || '';
      $('#editor-en').innerHTML = p.content_en || '';
      renderStudioReferencesList();
      updateStickyHeaderTitle();
      $('#draft-autosave-status').textContent = 'Restored local draft';
    } catch {}
  }

  function renderStudioReferencesList() {
    const raw = ($('#field-references')?.value || '');
    const items = raw.split('\n').map(s => s.trim()).filter(Boolean);
    const targets = [$('#studio-refs-visual-list'), $('#cite-modal-refs-list')].filter(Boolean);
    if ($('#cite-modal-count')) $('#cite-modal-count').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

    const makeHtml = () => {
      if (!items.length) {
        return '<p class="text-[11px] text-muted italic py-1">References မထည့်ရသေးပါ။ အပေါ် Box ထဲတွင် တစ်ကြောင်းလျှင် ၁ ခု ရေးထည့်ပါ။</p>';
      }
      return items.map((ref, idx) => {
        const n = idx + 1;
        const p = window.HtetStudioResearch?.parseReferenceItem
          ? window.HtetStudioResearch.parseReferenceItem(ref, idx)
          : { shortBadge: `[${n}]`, raw: ref.replace(/^\[\d+\]\s*|^\d+\.\s*/, ''), url: '' };
        return `
          <div class="group flex items-start justify-between gap-2 p-2 rounded-xl bg-card border border-hairline text-[11px] leading-snug">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                <span class="font-mono font-bold text-vermilion">[${n}]</span>
                <span class="px-1.5 py-0.5 rounded bg-vermilion/10 text-vermilion font-semibold text-[10px]">${escapeHtml(p.shortBadge)}</span>
              </div>
              <span class="text-charcoal break-words">${escapeHtml(p.raw)}</span>
              ${p.url ? `<div class="mt-0.5 truncate"><a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="text-[10px] font-mono text-vermilion hover:underline">${escapeHtml(p.url)} ↗</a></div>` : ''}
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-ref-insert="${n}" class="px-1.5 py-0.5 rounded bg-vermilion/10 text-vermilion font-mono font-bold hover:bg-vermilion hover:text-white transition-colors cursor-pointer" title="Insert interactive (${p.shortBadge}) [${n}] citation at cursor">+Cite</button>
              <button type="button" data-ref-copy="${idx}" class="px-1.5 py-0.5 rounded bg-cream border border-hairline text-muted hover:text-charcoal cursor-pointer" title="Copy">Copy</button>
              <button type="button" data-ref-remove="${idx}" class="px-1.5 py-0.5 rounded text-muted hover:text-rose-600 cursor-pointer" aria-label="Remove reference ${n}" title="Remove">×</button>
            </div>
          </div>`;
      }).join('');
    };

    const html = makeHtml();
    targets.forEach(el => { el.innerHTML = html; });
  }

  async function syncDraftToCloud() {
    const p = collectPayload();
    if (!p.title_mm && !p.content_mm) return toast('Draft အလွတ်ဖြစ်နေပါသည်', 'error');
    const id = state.editingId || p.slug || 'working-draft';
    await apiFetch('/api/admin/drafts', {
      method: 'POST',
      body: JSON.stringify({ id, kind: state.kind, title: p.title_mm || 'Untitled Draft', payload: p, device_label: navigator.platform || 'Browser' })
    });
    $('#draft-autosave-status').textContent = 'Cloud Draft Synced ✓';
    toast('Draft ကို Cloud တွင် သိမ်းဆည်းပြီးပါပြီ (Device စုံမှ ဖွင့်နိုင်သည်)', 'ok');
    await refreshCloudDrafts();
  }

  async function refreshCloudDrafts() {
    const list = $('#cloud-drafts-list');
    if (!list) return;
    try {
      const res = await apiFetch('/api/admin/drafts');
      const drafts = res.drafts || [];
      if (!drafts.length) {
        list.innerHTML = '<p class="text-[11px] text-muted">Cloud draft မရှိသေးပါ။</p>';
        return;
      }
      list.innerHTML = drafts.map(d => `
        <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-cream border border-hairline">
          <div class="min-w-0">
            <div class="font-semibold truncate">${escapeHtml(d.title)}</div>
            <div class="text-[10px] text-muted">${escapeHtml(d.device_label)} · ${new Date(d.updated_at).toLocaleString()}</div>
          </div>
          <div class="flex gap-1 shrink-0">
            <button type="button" data-load-draft="${escapeHtml(d.id)}" class="px-2 py-1 rounded-lg bg-card border border-hairline text-[10px] font-bold cursor-pointer">Load</button>
            <button type="button" data-del-draft="${escapeHtml(d.id)}" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 text-[10px] font-bold cursor-pointer">×</button>
          </div>
        </div>`).join('');
      list.querySelectorAll('[data-load-draft]').forEach(b => b.addEventListener('click', () => {
        const found = drafts.find(x => x.id === b.getAttribute('data-load-draft'));
        if (found?.payload) loadItemIntoComposer(found.kind || 'articles', found.payload, false);
      }));
      list.querySelectorAll('[data-del-draft]').forEach(b => b.addEventListener('click', async () => {
        await apiFetch(`/api/admin/drafts/${encodeURIComponent(b.getAttribute('data-del-draft'))}`, { method: 'DELETE' });
        refreshCloudDrafts();
      }));
    } catch {}
  }

  async function openVersionHistoryModal(kind = state.kind, id = state.editingId) {
    if (!id) return toast('Save the item first to view version history.', 'error');
    const listCol = $('#revisions-list-col'), diffCol = $('#revisions-diff-col');
    listCol.innerHTML = '<p class="text-muted">Loading revisions...</p>';
    diffCol.innerHTML = '<p class="text-muted">Select a revision to compare against current body.</p>';
    openDialog('studio-revisions-dialog');
    try {
      const res = await apiFetch(`/api/admin/revisions/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`);
      const revs = res.revisions || [];
      if (!revs.length) {
        listCol.innerHTML = '<p class="text-muted">Version မှတ်တမ်း မရှိသေးပါ။</p>';
        return;
      }
      listCol.innerHTML = '';
      const curBody = $('#editor-mm')?.innerHTML || '';
      revs.forEach((rev, i) => {
        const el = document.createElement('div');
        el.className = 'p-3 rounded-2xl border border-hairline bg-cream space-y-1.5';
        el.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <strong>v${rev.version_num} · ${escapeHtml(rev.status || 'draft')}</strong>
            <span class="text-[10px] text-muted">${new Date(rev.created_at).toLocaleString()}</span>
          </div>
          <div class="text-[11px] text-muted">${escapeHtml(rev.note || '')}</div>
          <div class="flex gap-2 pt-1">
            <button type="button" class="diff-rev-btn px-2.5 py-1 rounded-lg bg-card border border-hairline font-semibold cursor-pointer">Compare Diff</button>
            <button type="button" class="restore-rev-btn px-2.5 py-1 rounded-lg bg-vermilion text-white font-semibold cursor-pointer">Restore</button>
          </div>`;
        el.querySelector('.diff-rev-btn').addEventListener('click', () => {
          const oldHtml = rev.payload?.content_mm || '';
          const nextHtml = i === 0 ? curBody : (revs[i - 1]?.payload?.content_mm || curBody);
          const diff = window.HtetStudioResearch.wordDiffHtml(oldHtml, nextHtml);
          diffCol.innerHTML = `<div class="font-bold">Comparing v${rev.version_num} → Current</div><div class="p-3 rounded-xl bg-cream border border-hairline leading-relaxed max-h-[55vh] overflow-y-auto">${diff || '<em>No text differences.</em>'}</div>`;
        });
        el.querySelector('.restore-rev-btn').addEventListener('click', async () => {
          const r = await apiFetch(`/api/admin/revisions/restore/${encodeURIComponent(rev.id)}`, { method: 'POST', body: '{}' });
          toast(`Restored to v${rev.version_num} ✓`, 'ok');
          $('#studio-revisions-dialog').close();
          if (r.item) loadItemIntoComposer(r.kind, r.item, false);
          await loadLibraryAndSiteItems();
        });
        listCol.appendChild(el);
      });
    } catch (err) {
      listCol.innerHTML = `<p class="text-rose-600">${escapeHtml(err.message)}</p>`;
    }
  }

  /* ========================================================================
   * Library (3 Display Modes + Filters + Sorting + Duplicate + Bulk Export)
   * ====================================================================== */
  async function loadWorkspaceData() {
    $('#field-date').value = new Date().toISOString().slice(0, 10);
    setWorkflowStatus('draft');
    restoreLocalDraft();
    await Promise.all([
      loadLibraryAndSiteItems(),
      refreshMediaLibrary(),
      refreshAnalyticsTab(),
      refreshPagesAndInbox(),
      refreshSecurityTab(true),
      refreshCloudDrafts()
    ]);
    $('#btn-refresh-previews')?.click();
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
      state.siteItems = { articles: siteArticles || [], posts: sitePosts || [], publications: sitePubs || [] };
      populateYearFilter();
      populateCategoryPresets();
      renderLibraryList();
      renderCalendar();
    } catch (err) {
      toast(err.message || 'Could not load items', 'error');
    }
  }

  function getMergedKindList(kind) {
    const d1Map = new Map((state.adminItems[kind] || []).map(i => [i.id, { ...i, _cloud: true }]));
    const combinedMap = new Map(d1Map);
    (state.siteItems[kind] || []).forEach(i => { if (i?.id && !combinedMap.has(i.id)) combinedMap.set(i.id, i); });
    return Array.from(combinedMap.values());
  }

  function populateYearFilter() {
    const sel = $('#library-filter-year');
    if (!sel) return;
    const years = new Set();
    ['articles', 'posts', 'publications'].forEach(k => getMergedKindList(k).forEach(i => {
      const y = String(i.date || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }));
    const cur = sel.value;
    sel.innerHTML = '<option value="all">All Years</option>' + Array.from(years).sort().reverse().map(y => `<option value="${y}">${y}</option>`).join('');
    if (years.has(cur)) sel.value = cur;
  }

  function itemStatusOf(item) {
    return item.status || (item.published === false ? 'draft' : 'published');
  }

  function renderLibraryStats(showingCount, collectionTotal) {
    const articles = getMergedKindList('articles');
    const posts = getMergedKindList('posts');
    const pubs = getMergedKindList('publications');
    const deleted = state.adminItems.deleted || [];
    const grandTotal = articles.length + posts.length + pubs.length;

    if ($('#tab-lib-count-badge')) $('#tab-lib-count-badge').textContent = String(grandTotal);
    if ($('#menu-lib-count-badge')) $('#menu-lib-count-badge').textContent = String(grandTotal);

    const strip = $('#library-stats-strip');
    if (!strip) return;
    const curKind = $('#library-filter-kind')?.value || 'articles';
    const baseList = curKind === 'deleted' ? deleted : getMergedKindList(curKind);
    const countsBySt = { published: 0, draft: 0, scheduled: 0, in_review: 0, archived: 0 };
    if (curKind !== 'deleted') {
      baseList.forEach(item => {
        const s = itemStatusOf(item);
        if (s in countsBySt) countsBySt[s]++;
      });
    }

    strip.innerHTML = `
      <span class="px-2.5 py-1 rounded-xl bg-charcoal text-ivory font-semibold">စုစုပေါင်း: <strong class="font-mono">${grandTotal}</strong></span>
      <button type="button" data-lib-quick-kind="articles" class="px-2.5 py-1 rounded-xl border ${curKind === 'articles' ? 'border-vermilion bg-vermilion/10 text-vermilion font-bold' : 'border-hairline bg-cream text-charcoal hover:border-vermilion/40'} cursor-pointer">Articles: <strong class="font-mono">${articles.length}</strong></button>
      <button type="button" data-lib-quick-kind="posts" class="px-2.5 py-1 rounded-xl border ${curKind === 'posts' ? 'border-vermilion bg-vermilion/10 text-vermilion font-bold' : 'border-hairline bg-cream text-charcoal hover:border-vermilion/40'} cursor-pointer">Posts: <strong class="font-mono">${posts.length}</strong></button>
      <button type="button" data-lib-quick-kind="publications" class="px-2.5 py-1 rounded-xl border ${curKind === 'publications' ? 'border-vermilion bg-vermilion/10 text-vermilion font-bold' : 'border-hairline bg-cream text-charcoal hover:border-vermilion/40'} cursor-pointer">Publications: <strong class="font-mono">${pubs.length}</strong></button>
      <button type="button" data-lib-quick-kind="deleted" class="px-2.5 py-1 rounded-xl border ${curKind === 'deleted' ? 'border-rose-500 bg-rose-500/10 text-rose-700 font-bold' : 'border-hairline bg-cream text-muted hover:text-charcoal'} cursor-pointer">Trash: <strong class="font-mono">${deleted.length}</strong></button>
      ${curKind !== 'deleted' ? `
        <span class="hidden sm:inline text-muted">|</span>
        <button type="button" data-lib-quick-status="published" class="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer">Published: ${countsBySt.published}</button>
        <button type="button" data-lib-quick-status="draft" class="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer">Draft: ${countsBySt.draft}</button>
        <button type="button" data-lib-quick-status="scheduled" class="px-2 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer">Scheduled: ${countsBySt.scheduled}</button>
      ` : ''}
      <span class="ml-auto text-[11px] font-mono text-muted">Showing <strong class="text-charcoal">${showingCount}</strong> of ${collectionTotal}</span>
    `;
  }

  function renderLibraryList() {
    const kind = $('#library-filter-kind').value;
    const stFilter = $('#library-filter-status')?.value || 'all';
    const yrFilter = $('#library-filter-year')?.value || 'all';
    const syncFilter = $('#library-filter-sync')?.value || 'all';
    const sortBy = $('#library-sort-by')?.value || 'newest';
    const query = ($('#library-search-input').value || '').trim().toLowerCase();
    const container = $('#library-list-container');
    container.innerHTML = '';

    if (kind === 'deleted') {
      container.className = 'divide-y divide-hairline';
      const deleted = state.adminItems.deleted || [];
      renderLibraryStats(deleted.length, deleted.length);
      if (!deleted.length) return (container.innerHTML = '<div class="py-10 text-center text-xs text-muted">ဖျက်ထားသော စာမူများ မရှိပါ။</div>');
      deleted.forEach(d => {
        const row = document.createElement('div');
        row.className = 'py-3.5 flex items-center justify-between gap-3';
        row.innerHTML = `
          <div><span class="px-2 py-0.5 rounded bg-cream border border-hairline text-[10px] font-mono uppercase">${escapeHtml(d.kind)}</span>
          <strong class="text-xs sm:text-sm ml-2 font-mono">${escapeHtml(d.id)}</strong></div>
          <button type="button" class="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-semibold cursor-pointer">Restore</button>`;
        row.querySelector('button').addEventListener('click', async () => {
          await apiFetch(`/api/admin/restore/${encodeURIComponent(d.kind)}/${encodeURIComponent(d.id)}`, { method: 'POST', body: '{}' });
          toast('Restored ✓', 'ok');
          await loadLibraryAndSiteItems();
        });
        container.appendChild(row);
      });
      return;
    }

    const rawKindList = getMergedKindList(kind);
    let items = rawKindList.filter(i => {
      const st = itemStatusOf(i);
      if (stFilter !== 'all' && st !== stFilter) return false;
      if (yrFilter !== 'all' && !String(i.date || '').startsWith(yrFilter)) return false;
      if (syncFilter === 'cloud' && !i._cloud) return false;
      if (syncFilter === 'static' && i._cloud) return false;
      if (query) {
        const hay = `${i.title_mm || ''} ${i.title_en || ''} ${i.id || ''} ${(i.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    items.sort((a, b) => {
      if (sortBy === 'oldest') return String(a.date || '').localeCompare(String(b.date || ''));
      if (sortBy === 'title') return String(a.title_mm || a.title_en || '').localeCompare(String(b.title_mm || b.title_en || ''));
      if (sortBy === 'views') return (state.viewCounts[b.id] || 0) - (state.viewCounts[a.id] || 0);
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

    renderLibraryStats(items.length, rawKindList.length);
    if (!items.length) return (container.innerHTML = '<div class="py-10 text-center text-xs text-muted">စာမူများ မတွေ့ရှိပါ။</div>');

    const statusBadge = {
      draft: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      in_review: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
      scheduled: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
      published: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      archived: 'bg-stone-500/15 text-stone-600 dark:text-stone-300'
    };

    const isCard = state.libraryView === 'card';
    const isCompact = state.libraryView === 'compact';
    container.className = isCard ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2' : 'divide-y divide-hairline';

    items.slice(0, 100).forEach(item => {
      const title = item.title_mm || item.title_en || item.id;
      const st = itemStatusOf(item);
      const syncTag = item._cloud
        ? '<span class="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">Cloud D1</span>'
        : '<span class="px-2 py-0.5 rounded bg-cream text-muted border border-hairline text-[10px]">Static</span>';
      const stTag = `<span class="px-2 py-0.5 rounded text-[10px] font-semibold ${statusBadge[st] || statusBadge.draft}">${escapeHtml(st)}</span>`;
      const views = state.viewCounts[item.id] ? `<span class="text-[10px] text-muted">${state.viewCounts[item.id]} views</span>` : '';

      const row = document.createElement('div');
      if (isCard) {
        const cover = item.image || item.cover_image || '';
        row.className = 'rounded-2xl border border-hairline bg-cream/60 overflow-hidden flex flex-col justify-between';
        row.innerHTML = `
          <div>
            ${cover ? `<img src="${escapeHtml(cover)}" alt="" class="w-full h-32 object-cover">` : ''}
            <div class="p-4 space-y-1.5">
              <div class="flex flex-wrap items-center gap-1.5">${syncTag} ${stTag} <span class="text-[10px] text-muted font-mono">${escapeHtml(item.date || '')}</span></div>
              <div class="font-serif-editorial font-bold text-sm text-charcoal line-clamp-2">${escapeHtml(title)}</div>
              <div class="text-[10px] font-mono text-muted truncate">${escapeHtml(item.id)}</div>
            </div>
          </div>
          <div class="px-4 py-2.5 border-t border-hairline flex flex-wrap gap-1.5 bg-card/70">
            <button type="button" class="edit-btn px-2.5 py-1 rounded-lg bg-cream border border-hairline text-xs font-semibold cursor-pointer">Edit</button>
            <button type="button" class="dup-btn px-2.5 py-1 rounded-lg bg-cream border border-hairline text-xs cursor-pointer" title="Duplicate as template">Clone</button>
            ${item._cloud ? '<button type="button" class="rev-btn px-2.5 py-1 rounded-lg bg-cream border border-hairline text-xs cursor-pointer">History</button>' : ''}
            <button type="button" class="del-btn px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 text-xs font-semibold cursor-pointer ml-auto">Delete</button>
          </div>`;
      } else {
        row.className = `${isCompact ? 'py-2' : 'py-3.5'} flex flex-wrap sm:flex-nowrap items-center justify-between gap-3`;
        row.innerHTML = `
          <div class="min-w-0 flex-1 ${isCompact ? 'flex flex-wrap items-center gap-2' : 'space-y-1'}">
            <div class="flex flex-wrap items-center gap-1.5">${syncTag} ${stTag} <span class="text-[11px] text-muted font-mono">${escapeHtml(item.date || '')}</span> ${views}</div>
            <div class="font-serif-editorial font-bold ${isCompact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} text-charcoal truncate">${escapeHtml(title)}</div>
            ${isCompact ? '' : `<div class="text-[11px] font-mono text-muted truncate">${escapeHtml(item.id)}</div>`}
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${kind === 'articles' ? `<a href="article.html?id=${encodeURIComponent(item.id)}" target="_blank" aria-label="Open article" class="px-2 py-1.5 rounded-xl border border-hairline bg-cream text-xs"><i class="ri-external-link-line" aria-hidden="true"></i></a>` : ''}
            <button type="button" class="edit-btn px-2.5 py-1.5 rounded-xl bg-cream border border-hairline hover:border-vermilion/40 text-xs font-semibold cursor-pointer">Edit</button>
            <button type="button" class="dup-btn px-2.5 py-1.5 rounded-xl bg-cream border border-hairline text-xs cursor-pointer" title="Duplicate as template">Clone</button>
            ${item._cloud ? '<button type="button" class="rev-btn px-2.5 py-1.5 rounded-xl bg-cream border border-hairline text-xs cursor-pointer">History</button>' : ''}
            <button type="button" class="del-btn px-2.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-700 border border-rose-500/25 text-xs font-semibold cursor-pointer">Delete</button>
          </div>`;
      }

      row.querySelector('.edit-btn').addEventListener('click', () => loadItemIntoComposer(kind, item, false));
      row.querySelector('.dup-btn').addEventListener('click', () => loadItemIntoComposer(kind, item, true));
      row.querySelector('.rev-btn')?.addEventListener('click', () => openVersionHistoryModal(kind, item.id));
      row.querySelector('.del-btn').addEventListener('click', async () => {
        if (!window.confirm(`"${title}" ကို ဖျက်သိမ်းရန် သေချာပါသလား?`)) return;
        await apiFetch(`/api/admin/${kind}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        toast('ဖျက်သိမ်းပြီးပါပြီ (Trash မှ ပြန်ယူနိုင်သည်) ✓', 'ok');
        await loadLibraryAndSiteItems();
      });
      container.appendChild(row);
    });
  }

  /* ========================================================================
   * Content Calendar
   * ====================================================================== */
  function renderCalendar() {
    const gridEl = $('#calendar-grid-container');
    if (!gridEl) return;
    const d = new Date(state.calDate.getFullYear(), state.calDate.getMonth(), 1);
    const y = d.getFullYear(), m = d.getMonth();
    const monthFullName = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    $('#cal-month-label').textContent = monthFullName;

    const itemsByDay = {};
    const monthCounts = Array.from({ length: 12 }, () => ({ total: 0, articles: 0, posts: 0, publications: 0 }));
    let yearTotal = 0;
    const yearKind = { articles: 0, posts: 0, publications: 0 };

    ['articles', 'posts', 'publications'].forEach(k => {
      getMergedKindList(k).forEach(it => {
        const ds = String(it.scheduled_at || it.date || '').slice(0, 10);
        if (ds.startsWith(`${y}-`)) {
          const mmIdx = parseInt(ds.slice(5, 7), 10) - 1;
          if (mmIdx >= 0 && mmIdx < 12) {
            monthCounts[mmIdx].total++;
            monthCounts[mmIdx][k]++;
            yearTotal++;
            yearKind[k]++;
          }
        }
        if (ds.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)) {
          itemsByDay[ds] = itemsByDay[ds] || [];
          itemsByDay[ds].push({ kind: k, item: it });
        }
      });
    });

    const curMc = monthCounts[m];
    const summaryEl = $('#cal-stats-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <span class="px-3 py-1 rounded-xl bg-vermilion/10 text-vermilion border border-vermilion/25 font-bold">📅 ${escapeHtml(monthFullName)}: <span class="font-mono">${curMc.total}</span> ခု</span>
        <span class="px-2.5 py-1 rounded-xl bg-cream border border-hairline text-charcoal">Articles: <strong>${curMc.articles}</strong> · Posts: <strong>${curMc.posts}</strong> · Pubs: <strong>${curMc.publications}</strong></span>
        <span class="px-3 py-1 rounded-xl bg-charcoal text-ivory font-bold ml-auto">🗓️ ${y} တစ်နှစ်စာ စုစုပေါင်း: <span class="font-mono">${yearTotal}</span> ခု <span class="font-normal opacity-80">(A:${yearKind.articles} · P:${yearKind.posts} · B:${yearKind.publications})</span></span>
      `;
    }

    const breakdownEl = $('#cal-year-breakdown');
    if (breakdownEl) {
      const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      breakdownEl.innerHTML = shortMonths.map((mn, idx) => {
        const cnt = monthCounts[idx].total;
        const active = idx === m;
        return `
          <button type="button" data-cal-jump-month="${idx}" class="px-2 py-1.5 rounded-xl border text-center transition-colors cursor-pointer ${active ? 'border-vermilion bg-vermilion/12 text-vermilion font-bold shadow-2xs' : (cnt > 0 ? 'border-hairline bg-cream text-charcoal hover:border-vermilion/40 font-semibold' : 'border-hairline/60 bg-cream/40 text-muted hover:text-charcoal')}">
            <div class="text-[10px] uppercase tracking-wider">${mn}</div>
            <div class="font-mono text-xs ${cnt > 0 ? '' : 'opacity-60'}">${cnt}</div>
          </button>`;
      }).join('');
      breakdownEl.querySelectorAll('[data-cal-jump-month]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.calDate.setMonth(Number(btn.getAttribute('data-cal-jump-month')));
          renderCalendar();
        });
      });
    }

    const firstDay = d.getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    let html = '<div class="grid grid-cols-7 gap-1.5 min-w-[640px] text-xs">';
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(wd => {
      html += `<div class="text-center font-bold text-muted py-1">${wd}</div>`;
    });
    for (let i = 0; i < firstDay; i++) html += '<div class="min-h-[84px] rounded-xl bg-cream/30"></div>';
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const entries = itemsByDay[ds] || [];
      html += `<div class="min-h-[84px] rounded-xl border border-hairline bg-cream/70 p-1.5 space-y-1">
        <div class="text-[11px] font-mono font-bold text-muted">${day}</div>
        ${entries.slice(0, 3).map(e => `<button type="button" data-cal-kind="${e.kind}" data-cal-id="${escapeHtml(e.item.id)}" class="block w-full text-left truncate px-1.5 py-0.5 rounded bg-card border border-hairline hover:border-vermilion text-[10px] font-semibold cursor-pointer">${escapeHtml(e.item.title_mm || e.item.title_en || e.item.id)}</button>`).join('')}
      </div>`;
    }
    html += '</div>';
    gridEl.innerHTML = html;
    gridEl.querySelectorAll('[data-cal-id]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-cal-kind'), id = b.getAttribute('data-cal-id');
      const found = getMergedKindList(k).find(x => x.id === id);
      if (found) loadItemIntoComposer(k, found, false);
    }));
  }

  /* ========================================================================
   * Analytics, Security Self-Audit & Backup/Restore
   * ====================================================================== */
  function renderVisitorsFeed() {
    const feedEl = $('#ana-visitors-feed');
    if (!feedEl) return;
    const all = Array.isArray(state.lastVisitors) ? state.lastVisitors : [];
    const list = all.filter(v => {
      if (state.visitorFilter === 'foreign') return Boolean(v.isForeign);
      if (state.visitorFilter === 'about') return v.path === '/about.html' || v.path === '/contact.html';
      return true;
    });
    if (!list.length) {
      feedEl.innerHTML = `<div class="p-4 rounded-2xl bg-cream border border-hairline text-muted text-xs">${
        state.visitorFilter === 'foreign'
          ? 'နိုင်ငံခြား (Foreign) မှ ဝင်ရောက်သူ မှတ်တမ်း မရှိသေးပါ (သို့) စတင်မှတ်တမ်းတင်နေဆဲဖြစ်ပါသည်။'
          : 'Public page ဝင်ရောက်သူ မှတ်တမ်း မရှိသေးပါ။'
      }</div>`;
      return;
    }
    feedEl.innerHTML = list.map(v => {
      const dt = v.timestamp ? new Date(v.timestamp).toLocaleString('en-GB', { timeZone: 'Asia/Yangon', hour12: false }) : '';
      const badgeCls = v.isForeign
        ? 'bg-sky-600 text-white'
        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25';
      const engMeta = (v.engagedSec > 0 || v.scrollPct > 0) ? ` · ⏱️ ${v.engagedSec || 0}s (${v.scrollPct || 0}% scroll)` : '';
      return `
        <div class="p-3 rounded-2xl bg-cream border ${v.isForeign ? 'border-sky-500/35' : 'border-hairline'} flex flex-wrap items-start justify-between gap-2">
          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}">${escapeHtml(v.flag || '🌐')} ${escapeHtml(v.country || 'XX')}${v.isForeign ? ' FOREIGN' : ' MM'}</span>
              <span class="font-bold text-charcoal">${escapeHtml(v.location || 'Unknown Location')}</span>
              <span class="px-2 py-0.5 rounded-md bg-card border border-hairline font-mono text-[10px] text-vermilion font-bold">${escapeHtml(v.path || '/')}</span>
              ${v.itemId ? `<span class="text-[10px] font-mono text-muted truncate max-w-[160px]">· ${escapeHtml(v.itemId)}</span>` : ''}
            </div>
            <div class="text-[11px] text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>💻 ${escapeHtml(v.device || 'Browser')}</span>
              <span>🌐 ${escapeHtml(v.asOrganization || (v.asn ? `AS${v.asn}` : 'Unknown ISP'))}</span>
              <span>🔗 ${escapeHtml(v.source || 'direct')}</span>
              <span>${escapeHtml(v.ipMasked || 'hidden')}${escapeHtml(engMeta)}</span>
            </div>
          </div>
          <time class="text-[10px] font-mono text-muted shrink-0">${escapeHtml(dt)} MMT</time>
        </div>`;
    }).join('');
  }

  async function refreshAnalyticsTab() {
    try {
      const data = await apiFetch('/api/admin/analytics');
      state.viewCounts = {};
      (data.top || []).forEach(r => { if (r.item_id) state.viewCounts[r.item_id] = r.views; });
      state.lastVisitors = Array.isArray(data.visitors) ? data.visitors : [];
      $('#ana-total-views').textContent = String(data.totalViews || 0);
      if ($('#ana-foreign-views')) $('#ana-foreign-views').textContent = String(data.foreignViewsTotal || 0);
      if ($('#ana-about-views')) $('#ana-about-views').textContent = String(data.aboutViewsTotal || 0);
      if ($('#ana-visitor-alert-mode') && data.visitorAlertMode) {
        $('#ana-visitor-alert-mode').value = data.visitorAlertMode;
      }
      const totalCloud = (state.adminItems.articles?.length || 0) + (state.adminItems.posts?.length || 0) + (state.adminItems.publications?.length || 0);
      $('#ana-cloud-items').textContent = String(totalCloud);
      const eng = data.engagement || {};
      if ($('#ana-engagement')) $('#ana-engagement').textContent = `${eng.avgEngagedSec || 0}s · ${eng.avgScrollPct || 0}%`;

      if ($('#ana-countries-list')) {
        const cList = data.countries || [];
        $('#ana-countries-list').innerHTML = cList.length
          ? cList.map(c => `<div class="flex items-center justify-between py-1.5 border-b border-hairline/60">
              <span class="flex items-center gap-2 font-medium">${escapeHtml(c.flag || '🌐')} <span class="font-mono font-bold">${escapeHtml(c.country)}</span> ${c.isForeign ? '<span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9px] font-bold">FOREIGN</span>' : ''}</span>
              <strong>${c.views} views</strong>
            </div>`).join('')
          : '<p class="text-muted">နိုင်ငံအလိုက် မှတ်တမ်းမရှိသေးပါ။</p>';
      }

      renderVisitorsFeed();

      $('#ana-top-list').innerHTML = (data.top || []).length
        ? data.top.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span class="font-mono truncate pr-3">${escapeHtml(r.path)}${r.item_id ? ` · ${escapeHtml(r.item_id)}` : ''}</span><strong>${r.views}</strong></div>`).join('')
        : '<p class="text-muted">မှတ်တမ်းမရှိသေးပါ။</p>';
      $('#ana-daily-list').innerHTML = (data.daily || []).length
        ? data.daily.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span class="font-mono">${escapeHtml(r.day)}</span><strong>${r.views} views</strong></div>`).join('')
        : '<p class="text-muted">နေ့စဉ်မှတ်တမ်း မရှိသေးပါ။</p>';
      $('#ana-sources-list').innerHTML = (data.sources || []).length
        ? data.sources.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span>${escapeHtml(r.source)}</span><strong>${r.views}</strong></div>`).join('')
        : '<p class="text-muted">Traffic source မှတ်တမ်း မရှိသေးပါ။</p>';
      $('#ana-keywords-list').innerHTML = (data.keywords || []).length
        ? data.keywords.map(r => `<div class="flex justify-between py-1.5 border-b border-hairline/60"><span>#${escapeHtml(r.keyword)}</span><strong>${r.views}</strong></div>`).join('')
        : '<p class="text-muted">Search keyword မှတ်တမ်း မရှိသေးပါ။</p>';
    } catch {}
    refreshOutreachTab();
  }

  function switchMonitoringPillar(pillar = 'visitors') {
    if (pillar === 'security') {
      switchTab('security');
      return;
    }
    const showOutreach = pillar === 'outreach';
    $('#mon-pane-visitors')?.classList.toggle('hidden', showOutreach);
    $('#mon-pane-outreach')?.classList.toggle('hidden', !showOutreach);
    $$('.mon-pillar-btn').forEach(btn => {
      const target = btn.getAttribute('data-monitoring-pillar');
      const isAct = target === pillar;
      btn.className = isAct
        ? `mon-pillar-btn text-left p-4 rounded-3xl border-2 ${showOutreach ? 'border-emerald-600' : 'border-vermilion'} bg-card shadow-sm transition-all cursor-pointer`
        : 'mon-pillar-btn text-left p-4 rounded-3xl border border-hairline bg-card hover:border-vermilion/40 transition-all cursor-pointer';
    });
    if (showOutreach) refreshOutreachTab();
  }

  function renderOutreachVisitsFeed() {
    const feedEl = $('#out-visits-feed');
    if (!feedEl) return;
    const filterSlug = $('#out-visit-filter')?.value || 'all';
    const all = Array.isArray(state.outreachData?.visits) ? state.outreachData.visits : [];
    const list = filterSlug === 'all' ? all : all.filter(v => (v.campaignSlug || v.campaignName) === filterSlug);
    if (!list.length) {
      feedEl.innerHTML = '<div class="p-4 rounded-2xl bg-cream border border-hairline text-muted text-xs">Outreach Link ဝင်ရောက်မှု မှတ်တမ်း မရှိသေးပါ — Campaign Link ဖန်တီးပြီး မိတ်ဆက်ပေးပို့လိုက်ပါ။</div>';
      return;
    }
    feedEl.innerHTML = list.map(v => {
      const mmt = v.createdAt ? new Date(v.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Yangon', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
      const dateStr = v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Yangon' }) : '';
      const badgeCls = v.isForeign
        ? 'bg-emerald-600 text-white'
        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25';
      const engMeta = (v.engagedSec > 0 || v.scrollPct > 0) ? ` · ⏱️ ${v.engagedSec || 0}s (${v.scrollPct || 0}% scroll)` : '';
      return `
        <div class="p-3.5 rounded-2xl bg-cream border ${v.isForeign ? 'border-emerald-500/35' : 'border-hairline'} space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}">${escapeHtml(v.flag || '🌍')} ${escapeHtml(v.countryName || v.country || 'International')}</span>
              <span class="font-bold text-charcoal">📨 ${escapeHtml(v.campaignName || v.campaignSlug || 'Outreach')}</span>
              <span class="px-2 py-0.5 rounded-md bg-card border border-hairline font-mono text-[10px] text-vermilion font-bold">${escapeHtml(v.pageLabel || v.path || '/')}</span>
            </div>
            <time class="text-[10px] font-mono text-muted shrink-0">${escapeHtml(mmt)} MMT · ${escapeHtml(dateStr)}</time>
          </div>
          <div class="text-[11px] text-muted flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span>🔗 Source: <b class="text-charcoal">${escapeHtml(v.utmSource || 'Email Outreach')}</b></span>
            ${v.recipient ? `<span>🏛️ ${escapeHtml(v.recipient)}</span>` : ''}
            <span>💻 ${escapeHtml(v.device || 'Browser')}${escapeHtml(engMeta)}</span>
          </div>
        </div>`;
    }).join('');
  }

  async function refreshOutreachTab() {
    try {
      const data = await apiFetch('/api/admin/outreach');
      state.outreachData = data;
      const sum = data.summary || {};
      if ($('#out-total-visits')) $('#out-total-visits').textContent = String(sum.totalVisits || 0);
      if ($('#out-active-campaigns')) $('#out-active-campaigns').textContent = String(sum.activeCampaigns || 0);
      if ($('#out-foreign-visits')) $('#out-foreign-visits').textContent = String(sum.foreignVisits || 0);
      if ($('#out-top-campaign')) $('#out-top-campaign').textContent = String(sum.topCampaign || '—');
      if ($('#out-tab-badge')) $('#out-tab-badge').textContent = `${sum.totalVisits || 0} visits`;
      if ($('#out-alert-mode') && data.alertMode) $('#out-alert-mode').value = data.alertMode;

      const filterEl = $('#out-visit-filter');
      if (filterEl) {
        const curVal = filterEl.value || 'all';
        filterEl.innerHTML = '<option value="all">All Campaigns</option>' + (data.campaigns || []).map(c =>
          `<option value="${escapeAttr(c.slug)}">${escapeHtml(c.campaignName)} (${c.clicks || 0})</option>`
        ).join('');
        filterEl.value = curVal;
      }

      const listEl = $('#out-campaigns-list');
      if (listEl) {
        const camps = data.campaigns || [];
        listEl.innerHTML = camps.length ? camps.map(c => {
          const qs = new URLSearchParams({ utm_source: c.utmSource || 'Email Outreach', utm_medium: c.utmMedium || 'outreach', utm_campaign: c.slug }).toString();
          const fullUrl = `https://htet.uk${c.targetPath || '/about.html'}?${qs}`;
          const lastMmt = c.lastVisitAt ? new Date(c.lastVisitAt).toLocaleString('en-GB', { timeZone: 'Asia/Yangon', hour12: false }) + ' MMT' : 'No visits yet';
          return `
            <div class="p-3 rounded-2xl bg-cream border border-hairline space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-charcoal truncate">${escapeHtml(c.campaignName)}</div>
                  <div class="text-[10px] text-muted">${escapeHtml(c.utmSource)} · ${escapeHtml(c.targetPath)}${c.recipient ? ` · ${escapeHtml(c.recipient)}` : ''}</div>
                </div>
                <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold shrink-0">${c.clicks || 0} hits</span>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px]">
                <span class="text-muted font-mono">${escapeHtml(lastMmt)}</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-copy-out-url="${escapeAttr(fullUrl)}" class="px-2 py-1 rounded-lg bg-card border border-hairline font-bold cursor-pointer hover:border-emerald-500/40">📋 Copy Link</button>
                  <button type="button" data-del-out-camp="${escapeAttr(c.id)}" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 border border-rose-500/20 font-bold cursor-pointer">🗑</button>
                </div>
              </div>
            </div>`;
        }).join('') : '<p class="text-muted">Campaign မရှိသေးပါ — ဘယ်/အပေါ် Form မှ ဖန်တီးနိုင်ပါသည်။</p>';

        listEl.querySelectorAll('[data-copy-out-url]').forEach(btn => {
          btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-out-url'), 'Outreach UTM Link copied ✓'));
        });
        listEl.querySelectorAll('[data-del-out-camp]').forEach(btn => {
          btn.addEventListener('click', async () => {
            if (!window.confirm('Delete this Outreach campaign?')) return;
            try {
              await apiFetch(`/api/admin/outreach/campaign/${encodeURIComponent(btn.getAttribute('data-del-out-camp'))}`, { method: 'DELETE' });
              toast('🗑 Deleted outreach campaign', 'ok');
              refreshOutreachTab();
            } catch (err) { toast(err.message, 'error'); }
          });
        });
      }
      renderOutreachVisitsFeed();
    } catch {}
  }

  function populatePageCmsForm(slug) {
    const data = state.sitePages?.[slug] || {};
    $('#cms-pane-about')?.classList.toggle('hidden', slug !== 'about');
    $('#cms-pane-banner')?.classList.toggle('hidden', !['home', 'contact', 'global'].includes(slug));
    $('#cms-pane-glossary')?.classList.toggle('hidden', slug !== 'glossary');
    $('#pg-banner-active-wrap')?.classList.toggle('hidden', slug !== 'global');

    if (slug === 'about') {
      if ($('#pg-about-status-mm')) $('#pg-about-status-mm').value = data.status_mm || '';
      if ($('#pg-about-status-en')) $('#pg-about-status-en').value = data.status_en || '';
      if ($('#pg-about-p1-mm')) $('#pg-about-p1-mm').value = data.bio_p1_mm || '';
      if ($('#pg-about-p1-en')) $('#pg-about-p1-en').value = data.bio_p1_en || '';
      if ($('#pg-about-notice-mm')) $('#pg-about-notice-mm').value = data.notice_mm || '';
      if ($('#pg-about-notice-en')) $('#pg-about-notice-en').value = data.notice_en || '';
    } else if (slug === 'glossary') {
      if ($('#pg-glossary-json')) $('#pg-glossary-json').value = JSON.stringify(Array.isArray(data.extra_terms) ? data.extra_terms : [], null, 2);
    } else if (slug === 'contact') {
      if ($('#pg-banner-mm')) $('#pg-banner-mm').value = data.sla_mm || '';
      if ($('#pg-banner-en')) $('#pg-banner-en').value = data.sla_en || '';
      if ($('#pg-banner-link')) $('#pg-banner-link').value = '';
    } else {
      if ($('#pg-banner-active')) $('#pg-banner-active').checked = Boolean(data.banner_active);
      if ($('#pg-banner-mm')) $('#pg-banner-mm').value = data.banner_mm || '';
      if ($('#pg-banner-en')) $('#pg-banner-en').value = data.banner_en || '';
      if ($('#pg-banner-link')) $('#pg-banner-link').value = data.banner_link || '';
    }
  }

  function renderContactInbox() {
    const listEl = $('#pages-contact-inbox-list');
    const msgs = Array.isArray(state.contactMessages) ? state.contactMessages : [];
    const unread = msgs.filter(m => m.status !== 'read').length;
    if ($('#pages-inbox-count')) $('#pages-inbox-count').textContent = `${unread} Unread / ${msgs.length}`;
    [$('#tab-inbox-badge'), $('#menu-inbox-badge')].forEach(b => {
      if (!b) return;
      b.classList.toggle('hidden', unread === 0);
      b.textContent = String(unread);
    });
    if (!listEl) return;
    if (!msgs.length) {
      listEl.innerHTML = '<div class="p-4 rounded-2xl bg-cream border border-hairline text-muted text-xs">contact.html မှ ပေးပို့ထားသော စာလွှာ မရှိသေးပါ။</div>';
      return;
    }
    listEl.innerHTML = '';
    msgs.forEach(m => {
      const isUnread = m.status !== 'read';
      const dt = m.created_at ? new Date(Number(m.created_at)).toLocaleString('en-GB', { timeZone: 'Asia/Yangon', hour12: false }) : '';
      const card = document.createElement('article');
      card.className = `p-3.5 rounded-2xl border ${isUnread ? 'border-vermilion/50 bg-vermilion/5' : 'border-hairline bg-cream'} space-y-2`;
      card.innerHTML = `
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-charcoal flex items-center gap-1.5 flex-wrap">
              ${isUnread ? '<span class="px-1.5 py-0.5 rounded bg-vermilion text-white text-[9px] font-bold">NEW</span>' : ''}
              <span>${escapeHtml(m.name || 'Visitor')}</span>
              <span class="px-1.5 py-0.5 rounded bg-card border border-hairline text-[10px] font-mono">${escapeHtml(m.country || 'XX')}${m.city ? ` · ${escapeHtml(m.city)}` : ''}</span>
            </div>
            <div class="text-[11px] font-mono text-muted truncate">${escapeHtml(m.email || 'No email')} · Topic: ${escapeHtml(m.subject || 'general')}</div>
          </div>
          <time class="text-[10px] font-mono text-muted shrink-0">${escapeHtml(dt)}</time>
        </div>
        <p class="text-xs text-charcoal whitespace-pre-wrap leading-relaxed bg-card p-2.5 rounded-xl border border-hairline/70">${escapeHtml(m.message || '')}</p>
        <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted">
          <span class="truncate">${escapeHtml(m.device || 'Device')} · ${escapeHtml(m.as_org || m.ip_masked || '')}</span>
          <div class="flex items-center gap-1.5 shrink-0">
            ${m.email ? `<a href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: ' + (m.subject || 'Htet Official'))}" class="px-2 py-1 rounded-lg bg-card border border-hairline font-bold text-charcoal hover:border-vermilion">↩ Reply</a>` : ''}
            <button type="button" class="msg-toggle-btn px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold cursor-pointer">${isUnread ? '✓ Mark Read' : '↺ Mark Unread'}</button>
            <button type="button" class="msg-del-btn px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 border border-rose-500/25 font-bold cursor-pointer">🗑 Delete</button>
          </div>
        </div>`;
      card.querySelector('.msg-toggle-btn').addEventListener('click', async () => {
        try {
          await apiFetch(`/api/admin/messages/${encodeURIComponent(m.id)}/read`, {
            method: 'POST',
            body: JSON.stringify({ status: isUnread ? 'read' : 'unread' })
          });
          await refreshPagesAndInbox();
        } catch (err) { toast(err.message, 'error'); }
      });
      card.querySelector('.msg-del-btn').addEventListener('click', async () => {
        if (!window.confirm('ဤစာလွှာကို ဖျက်သိမ်းမည်လား?')) return;
        try {
          await apiFetch(`/api/admin/messages/${encodeURIComponent(m.id)}`, { method: 'DELETE' });
          await refreshPagesAndInbox();
        } catch (err) { toast(err.message, 'error'); }
      });
      listEl.appendChild(card);
    });
  }

  async function refreshChristmasAdmin() {
    try {
      const res = await apiFetch('/api/admin/christmas');
      state.christmasConfig = res.config || {};
      state.christmasClaims = res.claims || [];
      state.christmasStats = res.stats || { total: 0, pending: 0, sent: 0 };
      renderChristmasAdmin();
    } catch {}
  }

  function csvSafeCell(val) {
    let s = String(val ?? '').replace(/\r?\n/g, ' ');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }

  function renderChristmasAdmin() {
    const cfg = state.christmasConfig || {};
    const claims = Array.isArray(state.christmasClaims) ? state.christmasClaims : [];
    const st = state.christmasStats || { total: claims.length, pending: 0, sent: 0 };

    if ($('#xmas-admin-count')) $('#xmas-admin-count').textContent = `${st.pending} Pending / ${claims.length}`;
    if ($('#xmas-cfg-open')) $('#xmas-cfg-open').checked = cfg.isOpen !== false;
    if ($('#xmas-cfg-max')) $('#xmas-cfg-max').value = String(cfg.maxClaims || 0);
    if ($('#xmas-cfg-invite-status')) {
      $('#xmas-cfg-invite-status').textContent = cfg.requiresInviteCode
        ? 'Invite Lock: 🔒 ON (Secret code required)'
        : 'Invite Lock: Off (Open via shared link)';
    }
    if ($('#xmas-admin-stats')) {
      $('#xmas-admin-stats').textContent = `Total: ${st.total || 0} · Pending: ${st.pending || 0} · Sent: ${st.sent || 0}`;
    }

    const listEl = $('#xmas-admin-claims-list');
    if (!listEl) return;
    if (!claims.length) {
      listEl.innerHTML = '<div class="p-4 rounded-2xl bg-cream border border-hairline text-muted text-xs">ခရစ်စမတ်မုန့်ဖိုး စာရင်းသွင်းမှု မရှိသေးပါ။</div>';
      return;
    }

    listEl.innerHTML = '';
    claims.forEach(c => {
      const isPending = c.status !== 'sent';
      const dt = c.created_at ? new Date(Number(c.created_at)).toLocaleString('en-GB', { timeZone: 'Asia/Yangon', hour12: false }) : '';
      const genderLabel = c.gender === 'other' && c.gender_custom ? `Other: ${c.gender_custom}` : c.gender;
      const payLabel = c.pay_type === 'other' && c.pay_type_custom ? `Other: ${c.pay_type_custom}` : String(c.pay_type || '').toUpperCase();

      const card = document.createElement('article');
      card.className = `p-3.5 rounded-2xl border ${isPending ? 'border-amber-500/45 bg-amber-500/5' : 'border-emerald-500/35 bg-emerald-500/5'} space-y-2`;
      card.innerHTML = `
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-charcoal flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${isPending ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'}">${isPending ? 'PENDING' : 'SENT'}</span>
              <span>${escapeHtml(c.recipient_name || '')}</span>
              <span class="px-1.5 py-0.5 rounded bg-card border border-hairline text-[10px] font-mono">${escapeHtml(genderLabel)}</span>
            </div>
            <div class="text-[11px] font-mono text-charcoal mt-1 flex flex-wrap items-center gap-1.5">
              <span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold">${escapeHtml(payLabel)}</span>
              <span class="font-bold select-all">${escapeHtml(c.pay_account || '')}</span>
              ${c.pay_account_name ? `<span class="text-muted">(${escapeHtml(c.pay_account_name)})</span>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-[10px] font-mono font-bold text-vermilion">${escapeHtml(c.claim_code || '')}</div>
            <time class="text-[10px] font-mono text-muted">${escapeHtml(dt)}</time>
          </div>
        </div>
        ${c.note ? `<p class="text-xs text-charcoal bg-card p-2 rounded-xl border border-hairline/70 whitespace-pre-wrap">${escapeHtml(c.note)}</p>` : ''}
        <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted">
          <span class="truncate">${escapeHtml(c.country || 'XX')}${c.city ? ` · ${escapeHtml(c.city)}` : ''} · ${escapeHtml(c.device || '')}</span>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" class="xmas-copy-btn px-2 py-1 rounded-lg bg-card border border-hairline font-bold text-charcoal cursor-pointer">📋 Copy Pay</button>
            <button type="button" class="xmas-status-btn px-2 py-1 rounded-lg ${isPending ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-amber-500/15 text-amber-700 border-amber-500/30'} border font-bold cursor-pointer">${isPending ? '✓ Mark Sent' : '↺ Mark Pending'}</button>
            <button type="button" class="xmas-del-btn px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 border border-rose-500/25 font-bold cursor-pointer">🗑</button>
          </div>
        </div>`;
      card.querySelector('.xmas-copy-btn')?.addEventListener('click', () => copyText(c.pay_account || '', 'Pay account copied ✓'));
      card.querySelector('.xmas-status-btn')?.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/admin/christmas/claims/${encodeURIComponent(c.id)}/status`, {
            method: 'POST',
            body: JSON.stringify({ status: isPending ? 'sent' : 'pending' })
          });
          await refreshChristmasAdmin();
        } catch (err) { toast(err.message, 'error'); }
      });
      card.querySelector('.xmas-del-btn')?.addEventListener('click', async () => {
        if (!window.confirm(`Delete claim ${c.claim_code}?`)) return;
        try {
          await apiFetch(`/api/admin/christmas/claims/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
          await refreshChristmasAdmin();
        } catch (err) { toast(err.message, 'error'); }
      });
      listEl.appendChild(card);
    });
  }

  async function refreshPagesAndInbox() {
    try {
      const res = await apiFetch('/api/admin/pages');
      state.sitePages = res.pages || {};
      state.contactMessages = res.messages || [];
      populatePageCmsForm($('#page-cms-slug')?.value || 'about');
      renderContactInbox();
    } catch {}
    await refreshChristmasAdmin();
  }

  async function refreshTelegramTab() {
    try {
      const data = await apiFetch('/api/admin/telegram/status');
      const st = data.stats || {};
      if ($('#tg-stat-readers')) $('#tg-stat-readers').textContent = String(data.readersCount || 0);
      if ($('#tg-stat-inline')) $('#tg-stat-inline').textContent = String(st.inlineQueries || 0);
      if ($('#tg-stat-queries')) $('#tg-stat-queries').textContent = String((st.ragQueries || 0) + (st.searches || 0) + (st.totalMessages || 0));
      if ($('#tg-stat-audio-fid')) $('#tg-stat-audio-fid').textContent = String(data.cachedAudioCount || 0);
      if ($('#tg-stat-cites')) $('#tg-stat-cites').textContent = String(st.citations || 0);

      if ($('#tg-bot-username-input')) $('#tg-bot-username-input').value = data.botUsername || 'HtetOfficialBot';
      if ($('#tg-admin-ids-input')) $('#tg-admin-ids-input').value = (data.adminIds || []).join(', ');
      if ($('#tg-retention-days-input')) $('#tg-retention-days-input').value = String(data.retentionDays || 90);
      if ($('#tg-ai-enabled-chk')) $('#tg-ai-enabled-chk').checked = data.aiEnabled !== false;

      if ($('#tg-webhook-status-pill')) {
        const wi = data.webhookInfo;
        const okUrl = wi?.url || 'Not set yet';
        $('#tg-webhook-status-pill').innerHTML = data.tokenConfigured
          ? `✅ Bot Token: <b>${escapeHtml(data.tokenMasked)}</b> · Webhook: <b>${escapeHtml(okUrl)}</b> · Pending: <b>${wi?.pending_update_count || 0}</b>${data.totpConfigured ? ' · TOTP 2FA ✓' : ''}${data.webhookSecretConfigured ? ' · Webhook Secret ✓' : ''}${wi?.last_error_message ? `<div class="text-rose-600 mt-1">⚠️ ${escapeHtml(wi.last_error_message)}</div>` : ''}`
          : '⚠️ Telegram Bot Token မထည့်ရသေးပါ — အောက်တွင် Bot Token ထည့်ပြီး "⚡ 1-Click Activate" နှိပ်ပါ။';
      }

      const artSel = $('#tg-broadcast-article');
      if (artSel) {
        const items = (state.siteItems?.articles || state.adminItems?.articles || []).slice(0, 40);
        const cur = artSel.value;
        artSel.innerHTML = '<option value="">-- Optional Attach Article --</option>' + items.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml((a.title_mm || a.title_en || a.id).slice(0, 52))}</option>`).join('');
        if (cur) artSel.value = cur;
      }

      if ($('#tg-readers-badge')) $('#tg-readers-badge').textContent = String(data.readersCount || 0);
      if ($('#tg-readers-list')) {
        const list = data.readers || [];
        $('#tg-readers-list').innerHTML = list.length
          ? list.map(r => `
            <div class="p-2.5 rounded-xl bg-cream border border-hairline flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-charcoal truncate">${escapeHtml(r.first_name || 'Reader')} ${r.username ? `<span class="text-[#2AABEE] font-mono">@${escapeHtml(r.username)}</span>` : ''}</div>
                <div class="text-[10px] text-muted font-mono">ID ${escapeHtml(r.tg_id)} · ${(r.lang || 'mm').toUpperCase()} · 🔖 ${r.bookmarksCount} · 🔔 ${escapeHtml((r.subscriptions || []).join(','))}</div>
              </div>
            </div>`).join('')
          : '<p class="text-muted">Registered Telegram reader မရှိသေးပါ။</p>';
      }
      if ($('#tg-audits-list')) {
        const logs = data.audits || [];
        $('#tg-audits-list').innerHTML = logs.length
          ? logs.map(l => `<div class="p-2 rounded-lg bg-cream border border-hairline"><strong>${escapeHtml(l.event)}</strong>: ${escapeHtml(l.details)}</div>`).join('')
          : '<p class="text-muted">Bot audit log မရှိသေးပါ။</p>';
      }
    } catch {}
  }

  async function saveCurrentPageCms() {
    const slug = $('#page-cms-slug')?.value || 'about';
    let payload = {};
    if (slug === 'about') {
      payload = {
        status_mm: $('#pg-about-status-mm')?.value.trim() || '',
        status_en: $('#pg-about-status-en')?.value.trim() || '',
        bio_p1_mm: $('#pg-about-p1-mm')?.value.trim() || '',
        bio_p1_en: $('#pg-about-p1-en')?.value.trim() || '',
        notice_mm: $('#pg-about-notice-mm')?.value.trim() || '',
        notice_en: $('#pg-about-notice-en')?.value.trim() || ''
      };
    } else if (slug === 'glossary') {
      let parsed = [];
      const raw = ($('#pg-glossary-json')?.value || '').trim();
      if (raw) {
        try { parsed = JSON.parse(raw); } catch { return toast('Glossary JSON format မှားယွင်းနေပါသည်', 'error'); }
        if (!Array.isArray(parsed)) return toast('Glossary JSON သည် Array `[...]` ဖြစ်ရပါမည်', 'error');
      }
      payload = { extra_terms: parsed };
    } else if (slug === 'contact') {
      payload = {
        sla_mm: $('#pg-banner-mm')?.value.trim() || '',
        sla_en: $('#pg-banner-en')?.value.trim() || ''
      };
    } else {
      payload = {
        banner_active: Boolean($('#pg-banner-active')?.checked),
        banner_mm: $('#pg-banner-mm')?.value.trim() || '',
        banner_en: $('#pg-banner-en')?.value.trim() || '',
        banner_link: $('#pg-banner-link')?.value.trim() || ''
      };
    }
    try {
      await apiFetch(`/api/admin/pages/${encodeURIComponent(slug)}`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      state.sitePages[slug] = payload;
      toast(`☁️ Saved "${slug}" Live Backend config to Cloudflare D1 ✓`, 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function refreshR2Backups() {
    const box = $('#r2-backups-list');
    if (!box) return;
    try {
      const res = await apiFetch('/api/admin/backups');
      const list = res.snapshots || [];
      if ($('#tracker-r2-status')) {
        $('#tracker-r2-status').textContent = list.length
          ? `${list.length} snapshot(s) · Latest: ${new Date(list[0].uploaded).toLocaleDateString()}`
          : 'No R2 snapshot saved yet — click Save Snapshot';
      }
      if ($('#tracker-local-status')) {
        try {
          const ts = localStorage.getItem('htet_last_local_backup_at');
          $('#tracker-local-status').textContent = ts ? `Saved locally: ${new Date(Number(ts)).toLocaleString()}` : 'Not downloaded from this browser yet';
        } catch {}
      }
      if (!list.length) {
        box.innerHTML = '<p class="text-[11px] text-muted italic">R2 တွင် Snapshot Backup မသိမ်းရသေးပါ။</p>';
        return;
      }
      box.innerHTML = '';
      list.forEach(s => {
        const name = s.key.split('/').pop();
        const kb = (Number(s.size || 0) / 1024).toFixed(1);
        const dt = s.uploaded ? new Date(s.uploaded).toLocaleString() : '';
        const row = document.createElement('div');
        row.className = 'flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-cream border border-hairline';
        row.innerHTML = `
          <div class="min-w-0 flex-1">
            <div class="font-mono text-[11px] font-semibold text-charcoal truncate" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
            <div class="text-[10px] text-muted">${escapeHtml(dt)} · ${kb} KB</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" class="r2-dl-btn px-2 py-1 rounded-lg bg-card border border-hairline hover:border-vermilion/40 text-[11px] font-semibold cursor-pointer">Download</button>
            <button type="button" class="r2-rest-btn px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold cursor-pointer">Restore</button>
          </div>`;
        row.querySelector('.r2-dl-btn').addEventListener('click', () => {
          window.open(`${API_BASE}/api/admin/backup/r2?key=${encodeURIComponent(s.key)}`, '_blank', 'noopener');
        });
        row.querySelector('.r2-rest-btn').addEventListener('click', async () => {
          if (!window.confirm(`R2 Snapshot "${name}" မှ ပြန်လည် Restore လုပ်ရန် သေချာပါသလား?`)) return;
          const r = await apiFetch('/api/admin/backup/restore-r2', { method: 'POST', body: JSON.stringify({ key: s.key }) });
          toast(`R2 Snapshot မှ ${r.restored} items Restore လုပ်ပြီးပါပြီ ✓`, 'ok');
          await loadLibraryAndSiteItems();
        });
        box.appendChild(row);
      });
    } catch (err) {
      box.innerHTML = `<p class="text-[11px] text-rose-600">${escapeHtml(err.message)}</p>`;
    }
  }

  function renderIntrusionAlerts(payload, alertConfig = null, notifyNew = false) {
    if (payload) state.lastAlertsPayload = payload;
    const activePayload = payload || state.lastAlertsPayload || { items: [], unreadCount: 0, readAt: 0 };
    const rawItems = Array.isArray(activePayload?.items) ? activePayload.items : [];
    const unread = Number(activePayload?.unreadCount || 0);
    const readAt = Number(activePayload?.readAt || 0);

    const pill = $('#studio-intrusion-pill');
    const pillLbl = $('#studio-intrusion-pill-label');
    if (pill && pillLbl) {
      pill.classList.toggle('hidden', unread === 0);
      pill.classList.toggle('flex', unread > 0);
      pillLbl.textContent = unread === 1 ? '1 Alert' : `${unread} Alerts`;
    }

    const countBadge = $('#intrusion-alerts-count');
    if (countBadge) {
      countBadge.textContent = `${unread} Unread`;
      countBadge.className = unread > 0
        ? 'px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-mono font-bold'
        : 'px-2 py-0.5 rounded-full bg-cream border border-hairline text-muted text-[11px] font-mono font-bold';
    }

    const sumBox = $('#security-daily-summary');
    if (sumBox) {
      const w24 = activePayload?.dailySummary?.window24h || {};
      const uniq = Number(activePayload?.dailySummary?.uniqueIps24h || 0);
      const cards = [
        { k: 'Critical', val: Number(w24.critical || 0), cls: 'text-rose-700 dark:text-rose-300 border-rose-500/35 bg-rose-500/10' },
        { k: 'High', val: Number(w24.high || 0), cls: 'text-orange-700 dark:text-orange-300 border-orange-500/35 bg-orange-500/10' },
        { k: 'Medium', val: Number(w24.medium || 0), cls: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/10' },
        { k: 'Low', val: Number(w24.low || 0), cls: 'text-sky-700 dark:text-sky-300 border-sky-500/30 bg-sky-500/10' },
        { k: 'Informational', val: Number(w24.informational || 0), cls: 'text-charcoal border-hairline bg-cream' },
        { k: 'Unique IPs (24h)', val: uniq, cls: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/5' }
      ];
      sumBox.innerHTML = cards.map(c => `<div class="p-2.5 rounded-xl border ${c.cls}"><div class="text-[10px] uppercase tracking-wider opacity-80 font-semibold">${c.k}</div><div class="text-lg font-mono font-bold mt-0.5">${c.val}</div></div>`).join('');
    }

    if (alertConfig && $('#alert-config-status')) {
      const parts = [];
      if (alertConfig.telegramConfigured) parts.push(`Telegram (${alertConfig.telegramChatMasked || 'configured'})`);
      if (alertConfig.webhookConfigured) parts.push(`Webhook (${alertConfig.webhookHost || 'HTTPS'})`);
      $('#alert-config-status').textContent = parts.length
        ? `Active: ${parts.join(' + ')}`
        : 'Not configured (In-Studio Radar Active)';
    }

    if (notifyNew && unread > 0 && unread > (state._lastUnreadAlerts || 0)) {
      toast(`🚨 လုံခြုံရေးသတိပေးချက်: Threat event အသစ် ${unread} ခု တွေ့ရှိထားပါသည်`, 'error');
    }
    state._lastUnreadAlerts = unread;

    const listEl = $('#intrusion-alerts-list');
    if (!listEl) return;

    let filtered = rawItems.filter(a => state.radarFilter === 'all' || String(a.severity || '').toLowerCase() === state.radarFilter);
    if (state.radarCollapseDups) {
      const grouped = new Map();
      for (const a of filtered) {
        const key = `${a.event}|${a.ipHash}|${a.path}|${a.severity}`;
        if (!grouped.has(key)) grouped.set(key, { ...a, _dupCount: 1 });
        else grouped.get(key)._dupCount++;
      }
      filtered = Array.from(grouped.values());
    }

    if (!filtered.length) {
      listEl.innerHTML = `<div class="p-4 rounded-2xl bg-cream border border-hairline text-xs text-muted flex items-center gap-2"><i class="ri-shield-check-line text-emerald-600 text-base" aria-hidden="true"></i><span>${rawItems.length ? 'ရွေးချယ်ထားသော Threat Level အတွက် Alert မရှိပါ။' : 'မည်သည့် ခွင့်ပြုချက်မရှိ ဝင်ရောက်မှုမှတ်တမ်းမျှ မရှိသေးပါ။'}</span></div>`;
      return;
    }

    const sevStyles = {
      critical: { badge: 'bg-rose-600 text-white', border: 'border-rose-500/60 bg-rose-500/5' },
      high: { badge: 'bg-orange-600 text-white', border: 'border-orange-500/50 bg-orange-500/5' },
      medium: { badge: 'bg-amber-500 text-white', border: 'border-amber-500/50 bg-amber-500/5' },
      low: { badge: 'bg-sky-600 text-white', border: 'border-sky-500/40 bg-sky-500/5' },
      informational: { badge: 'bg-slate-600 text-white', border: 'border-hairline bg-cream' }
    };

    listEl.innerHTML = filtered.map(a => {
      const isUnread = Number(a.timestamp || 0) > readAt;
      const sevKey = String(a.severity || 'informational').toLowerCase();
      const st = sevStyles[sevKey] || sevStyles.informational;
      const cardBorder = isUnread ? st.border : 'border-hairline bg-cream';
      const dt = a.timestamp ? new Date(a.timestamp).toLocaleString() : '';
      const hasCoords = Boolean(a.latitude && a.longitude);
      const mapUrl = hasCoords ? `https://maps.google.com/?q=${encodeURIComponent(`${a.latitude},${a.longitude}`)}` : '';
      const ownerBadge = a.ownerSignedInMethod
        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-semibold">Owner Later Signed In (${escapeHtml(a.ownerSignedInMethod)})</span>`
        : '<span class="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px] font-semibold">Unverified Visitor</span>';
      const dupBadge = a._dupCount > 1
        ? `<span class="px-1.5 py-0.5 rounded-full bg-charcoal text-ivory font-mono text-[10px] font-bold">×${a._dupCount} repeated</span>`
        : '';
      const ispText = [a.asOrganization || 'Unknown ISP', a.asn ? `AS${a.asn}` : ''].filter(Boolean).join(' · ');
      const geoMeta = [a.location || 'Unknown', a.postalCode ? `ZIP ${a.postalCode}` : '', a.timezone ? `TZ ${a.timezone}` : '', a.continent ? `Region ${a.continent}` : '', a.colo ? `CF Edge ${a.colo}` : ''].filter(Boolean).join(' · ');

      return `
        <article class="p-3.5 rounded-2xl border ${cardBorder} space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase ${st.badge}">${escapeHtml(sevKey)}</span>
              ${isUnread ? '<span class="px-1.5 py-0.5 rounded-md bg-vermilion text-white text-[10px] font-bold">NEW</span>' : ''}
              <span class="font-bold text-charcoal text-xs sm:text-sm">${escapeHtml(a.title || a.event)}</span>
              <span class="px-1.5 py-0.5 rounded bg-card border border-hairline font-mono text-[10px] text-muted">${escapeHtml(a.event || '')}</span>
              ${dupBadge}
              ${ownerBadge}
            </div>
            <time class="text-[11px] font-mono text-muted">${escapeHtml(dt)}</time>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
            <div class="p-2 rounded-xl bg-card border border-hairline">
              <div class="text-[10px] uppercase tracking-wider text-muted font-semibold mb-0.5">📍 Approx Location &amp; Edge</div>
              <div class="font-semibold text-charcoal">${escapeHtml(geoMeta)}</div>
              ${hasCoords ? `<div class="mt-0.5 flex items-center gap-2"><span class="font-mono text-muted">${escapeHtml(a.latitude)}, ${escapeHtml(a.longitude)}</span><a href="${mapUrl}" target="_blank" rel="noopener noreferrer" class="text-vermilion font-bold hover:underline">Open Map ↗</a></div>` : ''}
            </div>
            <div class="p-2 rounded-xl bg-card border border-hairline">
              <div class="text-[10px] uppercase tracking-wider text-muted font-semibold mb-0.5">🌐 IP &amp; Network</div>
              <div class="font-mono font-bold text-charcoal">${escapeHtml(a.ipMasked || a.ip || 'hidden')} <span class="font-normal text-muted">(hash ${escapeHtml(a.ipHash || '-')})</span></div>
              <div class="text-muted truncate" title="${escapeHtml(ispText)}">${escapeHtml(ispText)}${a.tlsVersion ? ` · ${escapeHtml(a.tlsVersion)}` : ''}</div>
            </div>
            <div class="p-2 rounded-xl bg-card border border-hairline">
              <div class="text-[10px] uppercase tracking-wider text-muted font-semibold mb-0.5">💻 Device, Path &amp; Referer</div>
              <div class="font-semibold text-charcoal">${escapeHtml(a.device || 'Unknown')} · <span class="font-mono text-vermilion">${escapeHtml(a.method || 'GET')} ${escapeHtml(a.path || '/studio')}</span></div>
              <div class="text-muted truncate" title="${escapeHtml(a.referer || 'Direct / No Referer')}">${a.referer ? `From: ${escapeHtml(a.referer)}` : 'Direct URL Entry (No Referer)'}${a.acceptLanguage ? ` · Lang: ${escapeHtml(a.acceptLanguage)}` : ''}</div>
            </div>
          </div>
          ${a.details || a.ua ? `<div class="text-[10px] font-mono text-muted break-all pt-0.5">${a.details ? `${escapeHtml(a.details)} — ` : ''}UA: ${escapeHtml(a.ua || '-')}</div>` : ''}
        </article>`;
    }).join('');
  }

  async function refreshSecurityTab(notifyNew = false) {
    try {
      const [pkRes, auditRes] = await Promise.all([
        apiFetch('/api/admin/passkeys'),
        apiFetch('/api/admin/security/audit'),
        refreshR2Backups()
      ]);
      const passkeys = pkRes.passkeys || [];
      $('#ana-passkey-count').textContent = String(passkeys.length);
      const pkList = $('#passkeys-list');
      pkList.innerHTML = passkeys.length ? '' : '<p class="text-xs text-muted py-2">Passkey မထည့်သွင်းရသေးပါ။</p>';
      passkeys.forEach(pk => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between gap-3 p-3 rounded-2xl border border-hairline bg-cream';
        const used = pk.last_used_at ? new Date(pk.last_used_at).toLocaleString() : 'Never used yet';
        div.innerHTML = `<div class="min-w-0"><div class="font-semibold text-xs sm:text-sm flex items-center gap-1.5"><i class="ri-key-fill text-emerald-600" aria-hidden="true"></i><span class="truncate">${escapeHtml(pk.label)}</span></div><div class="text-[11px] text-muted">Created ${new Date(pk.created_at).toLocaleDateString()} • Last used: ${escapeHtml(used)}</div></div><button type="button" class="px-2.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-700 border border-rose-500/25 text-xs font-semibold cursor-pointer">Remove</button>`;
        div.querySelector('button').addEventListener('click', async () => {
          await apiFetch(`/api/admin/passkeys/${encodeURIComponent(pk.id)}`, { method: 'DELETE' });
          toast('Passkey removed', 'ok');
          await refreshSecurityTab();
        });
        pkList.appendChild(div);
      });

      const pol = auditRes.securityPolicy || {};
      const polBox = $('#security-policy-badges');
      if (polBox) {
        polBox.innerHTML = [
          `<span class="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">🛡️ Cookie: HttpOnly + SameSite=${escapeHtml(pol.sameSite || 'Strict')}</span>`,
          `<span class="px-2.5 py-1 rounded-full bg-cream border border-hairline text-charcoal">🔐 IP Lockout: ${pol.maxFailsPerIp || 5} fails / ${pol.lockMinutes || 15}m</span>`,
          `<span class="px-2.5 py-1 rounded-full ${pol.globalLocked ? 'bg-rose-500/15 text-rose-700 border-rose-500/30 font-bold' : 'bg-cream border-hairline text-charcoal'}">🌐 Global Shield: ${pol.globalFailsActive || 0}/${pol.globalMaxFails || 15} fails</span>`,
          `<span class="px-2.5 py-1 rounded-full bg-cream border border-hairline text-charcoal">⏱️ Session TTL: ${pol.sessionTtlHours || 12}h (v${auditRes.sessionVersion || 1})</span>`
        ].join('');
      }

      const sessions = auditRes.activeSessions || [];
      if ($('#active-sessions-count')) $('#active-sessions-count').textContent = String(sessions.length);
      const sessList = $('#active-sessions-list');
      if (sessList) {
        sessList.innerHTML = sessions.length ? '' : '<p class="text-xs text-muted col-span-full py-2">Active session မှတ်တမ်း မရှိသေးပါ (အသစ် Login ဝင်ပြီးပါက ဤနေရာတွင် ပေါ်လာပါမည်)။</p>';
        sessions.forEach(s => {
          const card = document.createElement('div');
          card.className = `p-3.5 rounded-2xl border ${s.current ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-hairline bg-cream'} flex items-start justify-between gap-3`;
          card.innerHTML = `
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold text-charcoal">${escapeHtml(s.device || 'Browser')}</span>
                ${s.current ? '<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">This Device</span>' : ''}
                <span class="px-1.5 py-0.5 rounded bg-card border border-hairline font-mono text-[10px] text-vermilion">${escapeHtml(s.method || 'owner')}</span>
              </div>
              <div class="text-[11px] text-muted">📍 ${escapeHtml(s.location || 'Edge')} · IP: <span class="font-mono">${escapeHtml(s.ipMasked || 'hidden')}</span> (${escapeHtml(s.ipHash || '')})</div>
              <div class="text-[10px] text-muted">Login: ${new Date(s.createdAt).toLocaleString()} · Active: ${new Date(s.lastSeenAt || s.createdAt).toLocaleTimeString()}</div>
            </div>
            ${s.current
              ? '<span class="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">Active Now</span>'
              : `<button type="button" data-revoke-jti="${escapeHtml(s.jti)}" class="px-2.5 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[11px] font-bold cursor-pointer shrink-0">Kick Out</button>`
            }`;
          const btn = card.querySelector('[data-revoke-jti]');
          if (btn) {
            btn.addEventListener('click', async () => {
              await apiFetch(`/api/admin/security/sessions/${encodeURIComponent(s.jti)}`, { method: 'DELETE' });
              toast(`${s.device || 'Device'} session ကို ဖြုတ်ချပြီးပါပြီ ✓`, 'ok');
              await refreshSecurityTab();
            });
          }
          sessList.appendChild(card);
        });
      }

      renderIntrusionAlerts(auditRes.intrusionAlerts, auditRes.alertConfig, notifyNew);

      const passkeyOnlyChk = $('#chk-passkey-only');
      if (passkeyOnlyChk) {
        passkeyOnlyChk.checked = Boolean(auditRes.authPolicy?.passkeyOnly);
        if ($('#passkey-only-label')) $('#passkey-only-label').textContent = passkeyOnlyChk.checked ? 'On (Strict)' : 'Off';
      }
      const rcMeta = auditRes.recoveryCodes || {};
      if ($('#recovery-codes-status')) {
        $('#recovery-codes-status').textContent = rcMeta.configured
          ? `${rcMeta.remaining}/${rcMeta.total} unused emergency recovery codes available`
          : 'Not generated yet — generate 10 offline codes for emergency access';
      }
      const tdList = $('#trusted-devices-list');
      if (tdList) {
        const devs = auditRes.trustedDevices || [];
        tdList.innerHTML = devs.length ? '' : '<p class="text-[11px] text-muted italic">Trusted device fingerprints will appear after sign-in.</p>';
        devs.forEach(d => {
          const row = document.createElement('div');
          row.className = 'flex items-center justify-between gap-2 p-2 rounded-xl bg-cream border border-hairline';
          row.innerHTML = `<div class="min-w-0"><div class="font-semibold truncate">${escapeHtml(d.device || 'Device')} · <span class="text-muted">${escapeHtml(d.location || '')}</span></div><div class="text-[10px] font-mono text-muted">${escapeHtml(d.ipMasked || '')} · Seen ${new Date(d.lastSeenAt).toLocaleDateString()}</div></div><button type="button" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 text-[10px] font-bold cursor-pointer">Remove</button>`;
          row.querySelector('button').addEventListener('click', async () => {
            await apiFetch(`/api/admin/security/trusted-devices/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
            toast('Trusted device removed ✓', 'ok');
            await refreshSecurityTab(false);
          });
          tdList.appendChild(row);
        });
      }

      $('#audit-log-tbody').innerHTML = (auditRes.logs || []).map(l => `<tr><td class="py-2 pr-3 font-mono whitespace-nowrap text-muted">${new Date(l.created_at).toLocaleString()}</td><td class="py-2 pr-3 font-semibold">${escapeHtml(l.event)}</td><td class="py-2 pr-3 text-muted">${escapeHtml(l.details || '')}</td><td class="py-2 font-mono text-muted">${escapeHtml(l.ip_hash || '')}</td></tr>`).join('');
    } catch (err) {
      console.error('Security refresh error:', err);
    }
  }

  async function runSelfAudit() {
    const box = $('#self-audit-results');
    if (!box) return;
    box.innerHTML = '<p class="text-muted">Running live P0 domain, database &amp; sanitizer checks...</p>';
    try {
      const res = await apiFetch('/api/admin/security/self-audit');
      box.innerHTML = (res.checks || []).map(c => `
        <div class="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-cream border border-hairline">
          <div>
            <div class="font-semibold">${c.ok ? (c.warn ? '⚠️' : '✅') : '❌'} ${escapeHtml(c.name)}</div>
            <div class="text-[11px] text-muted">${escapeHtml(c.detail)}</div>
          </div>
          <span class="text-[10px] font-mono font-bold uppercase ${c.ok ? (c.warn ? 'text-amber-600' : 'text-emerald-600') : 'text-rose-600'}">${c.ok ? (c.warn ? 'Action Suggested' : 'Pass') : 'Fail'}</span>
        </div>`).join('');
    } catch (err) {
      box.innerHTML = `<p class="text-rose-600">${escapeHtml(err.message)}</p>`;
    }
  }

  function switchStudioTab(tabName) {
    state.activeTab = tabName;
    $$('.studio-tab-btn').forEach(btn => {
      const active = btn.getAttribute('data-studio-tab') === tabName;
      btn.className = active
        ? 'studio-tab-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-vermilion text-white cursor-pointer'
        : 'studio-tab-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-muted hover:text-charcoal hover:bg-cream cursor-pointer';
    });
    $$('.studio-tab-panel').forEach(p => p.classList.add('hidden'));
    $(`#tab-${tabName}`)?.classList.remove('hidden');
    syncStickyHeaderVisibility();
    if (tabName === 'manage') renderLibraryList();
    if (tabName === 'media') refreshMediaLibrary();
    if (tabName === 'calendar') renderCalendar();
    if (tabName === 'analytics') refreshAnalyticsTab();
    if (tabName === 'pages') refreshPagesAndInbox();
    if (tabName === 'local') localController?.refreshStatusAndFiles?.();
    if (tabName === 'voice') voiceController?.syncPreferencesFromMac?.();
    if (tabName === 'downloads') global.HtetStudioProgress?.refreshRemoteJobs?.();
    if (tabName === 'telegram') refreshTelegramTab();
    if (tabName === 'security') { refreshSecurityTab(); runSelfAudit(); }
  }

  /* ========================================================================
   * Event Wiring & Bootstrap
   * ====================================================================== */
  const CATEGORY_PRESETS = [
    { mm: 'ရုပ်ရှင်နှင့် မီဒီယာလေ့လာရေး', en: 'Film & Media Studies', key: 'gender' },
    { mm: 'ကျား၊မ တန်းတူရေးနှင့် ဖီမင်နစ်အမြင်', en: 'Gender Justice & Feminism', key: 'gender' },
    { mm: 'LGBTQ+ နှင့် Queer လေ့လာရေး', en: 'LGBTQ+ & Queer Studies', key: 'gender' },
    { mm: 'နိုင်ငံရေးနှင့် လူ့အခွင့်အရေး', en: 'Politics & Rights', key: 'human-rights' },
    { mm: 'နိုင်ငံရေးဒဿနိကဗေဒ', en: 'Political Philosophy', key: 'philosophy' },
    { mm: 'ကျန်းမာရေး၊ အာရုံကြောနှင့် သိပ္ပံ', en: 'Health, Neuroscience & Science', key: 'research' },
    { mm: 'ပညာရေးနှင့် သုတေသန', en: 'Education & Research', key: 'research' },
    { mm: 'သဘာဝဘေးနှင့် ပြည်သူ့လုံခြုံရေး', en: 'Disaster Risk & Public Safety', key: 'research' },
    { mm: 'လူမှုရေးနှင့် ယဉ်ကျေးမှုဝေဖန်ရေး', en: 'Sociology & Cultural Critique', key: 'research' },
    { mm: 'သမိုင်းနှင့် မော်ကွန်းစာတမ်း', en: 'History & Archival Studies', key: 'philosophy' },
    { mm: 'စာပေ၊ ကဗျာနှင့် အက်ဆေး', en: 'Literature, Poetry & Essays', key: 'poetry' },
    { mm: 'နည်းပညာနှင့် ဒစ်ဂျစ်တယ်လုံခြုံရေး', en: 'Technology & Digital Security', key: 'research' },
    { mm: 'ကိုယ်ပိုင်မှတ်စုနှင့် ဂျာနယ်', en: 'Personal Notes & Journal', key: 'research' }
  ];

  function loadCustomCategories() {
    try {
      const raw = localStorage.getItem('htet_studio_custom_categories');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function populateCategoryPresets() {
    const sel = $('#field-cat-preset');
    if (!sel) return;
    const seen = new Map();
    const addOpt = (mm, en, key, isCustom = false) => {
      const k = `${mm}||${en}`.toLowerCase();
      if ((!mm && !en) || seen.has(k)) return;
      seen.set(k, { mm, en, key: key || 'research', isCustom });
    };
    CATEGORY_PRESETS.forEach(c => addOpt(c.mm, c.en, c.key, false));
    loadCustomCategories().forEach(c => addOpt(c.mm, c.en, c.key, true));
    ['articles', 'publications', 'posts'].forEach(kind => {
      (state.siteItems?.[kind] || []).forEach(it => addOpt((it.category_mm || '').trim(), (it.category_en || '').trim(), it.category_key || '', false));
      (state.adminItems?.[kind] || []).forEach(it => addOpt((it.category_mm || '').trim(), (it.category_en || '').trim(), it.category_key || '', false));
    });

    const curVal = sel.value;
    sel.innerHTML = '<option value="">-- အဆင်သင့် ကဏ္ဍ ရွေးပါ (သို့) အောက်တွင် အသစ်ရိုက်ထည့်ပါ --</option>';
    for (const [valKey, c] of seen.entries()) {
      const opt = document.createElement('option');
      opt.value = valKey;
      opt.dataset.mm = c.mm;
      opt.dataset.en = c.en;
      opt.dataset.key = c.key;
      opt.textContent = `${c.isCustom ? '★ ' : ''}${c.mm || c.en}${c.mm && c.en ? ` (${c.en})` : ''}`;
      sel.appendChild(opt);
    }
    if (curVal && seen.has(curVal)) sel.value = curVal;
  }

  function init() {
    initDialogFallbacks();
    bindToolbarAndSticky();
    populateCategoryPresets();

    $('#studio-login-form')?.addEventListener('submit', handlePasswordSignIn);
    $('#btn-passkey-signin')?.addEventListener('click', handlePasskeySignIn);
    $('#studio-logout-btn')?.addEventListener('click', handleLogout);
    $('#toggle-pw-vis')?.addEventListener('click', () => {
      const inp = $('#login-password'); inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    $('#studio-theme-cycle-btn')?.addEventListener('click', () => {
      if (window.HtetTheme?.cycleTheme) window.HtetTheme.cycleTheme();
      else {
        const next = (document.documentElement.getAttribute('data-theme') || 'light') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
    });

    $$('.studio-tab-btn').forEach(b => b.addEventListener('click', () => switchStudioTab(b.getAttribute('data-studio-tab'))));
    $$('.editor-lang-btn').forEach(b => b.addEventListener('click', () => switchEditorLang(b.getAttribute('data-editor-lang'))));

    const positionNavMenu = () => {
      const menu = $('#studio-nav-menu-dropdown');
      const btn = $('#studio-nav-menu-btn');
      if (!menu || !btn || menu.classList.contains('hidden')) return;
      const rect = btn.getBoundingClientRect();
      menu.style.top = `${Math.round(rect.bottom + 8)}px`;
      menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 260, Math.round(rect.left)))}px`;
    };
    $('#studio-nav-menu-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const menu = $('#studio-nav-menu-dropdown');
      const btn = $('#studio-nav-menu-btn');
      if (!menu || !btn) return;
      const open = menu.classList.contains('hidden');
      menu.classList.toggle('hidden', !open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) positionNavMenu();
    });
    window.addEventListener('resize', positionNavMenu);
    $('#studio-nav-menu-dropdown')?.addEventListener('click', (e) => {
      const item = e.target.closest('[data-menu-tab]');
      if (!item) return;
      const targetTab = item.getAttribute('data-menu-tab');
      $('#studio-nav-menu-dropdown')?.classList.add('hidden');
      $('#studio-nav-menu-btn')?.setAttribute('aria-expanded', 'false');
      switchStudioTab(targetTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#studio-header-menu-wrap') && !e.target.closest('#studio-nav-menu-dropdown')) {
        $('#studio-nav-menu-dropdown')?.classList.add('hidden');
        $('#studio-nav-menu-btn')?.setAttribute('aria-expanded', 'false');
      }
    });
    $('#studio-sticky-title-btn')?.addEventListener('click', () => {
      const fld = activeEditorLang() === 'en' ? $('#field-title-en') : $('#field-title-mm');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => fld?.focus(), 250);
    });
    ['#field-title-mm', '#field-title-en'].forEach(sel => {
      $(sel)?.addEventListener('input', () => { updateStickyHeaderTitle(); scheduleDraftSave(); });
    });

    $('#compose-writing-mode')?.addEventListener('change', (e) => applyWritingMode(e.target.value));
    $('#field-workflow-status')?.addEventListener('change', (e) => setWorkflowStatus(e.target.value));
    $('#btn-focus-mode')?.addEventListener('click', () => toggleFocusMode());
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFocusMode(); }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && state.activeTab === 'compose') {
        const k = e.key.toLowerCase();
        if (k === 's') {
          e.preventDefault();
          if (state.editingId) publishCurrentItem();
          else syncDraftToCloud().catch(err => toast(err.message, 'error'));
        } else if (k === 'f' || k === 'h') {
          e.preventDefault();
          $('#studio-find-replace-bar')?.classList.remove('hidden');
          $('#find-input')?.focus();
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'Slash') {
        e.preventDefault();
        openDialog('studio-shortcuts-dialog');
      }
    });

    $('#btn-publish-item')?.addEventListener('click', publishCurrentItem);
    $('#btn-save-cloud-draft')?.addEventListener('click', () => syncDraftToCloud().catch(e => toast(e.message, 'error')));
    $('#btn-refresh-drafts')?.addEventListener('click', refreshCloudDrafts);
    $('#btn-reset-composer')?.addEventListener('click', resetComposer);
    $('#btn-cancel-edit')?.addEventListener('click', resetComposer);
    $('#btn-open-revisions')?.addEventListener('click', () => openVersionHistoryModal());
    $('#btn-open-citation-modal')?.addEventListener('click', () => { renderStudioReferencesList(); openDialog('studio-citation-dialog'); });
    $('#btn-open-cite-from-refs')?.addEventListener('click', () => { renderStudioReferencesList(); openDialog('studio-citation-dialog'); });
    $('#field-references')?.addEventListener('input', () => { renderStudioReferencesList(); scheduleDraftSave(); });
    $('#field-methodology-mm')?.addEventListener('input', scheduleDraftSave);
    $('#field-methodology-en')?.addEventListener('input', scheduleDraftSave);

    const runAutoLinkCitations = (quiet = false) => {
      const refs = ($('#field-references')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
      if (!refs.length) {
        if (!quiet) toast('References List ထဲတွင် ကိုးကားချက်များ အရင်ထည့်ပါ', 'info');
        return 0;
      }
      if (!window.HtetStudioResearch?.autoLinkCitationsInHtml) return 0;
      let total = 0;
      [$('#editor-mm'), $('#editor-en')].forEach(ed => {
        if (!ed || !ed.innerHTML.trim()) return;
        const r = window.HtetStudioResearch.autoLinkCitationsInHtml(ed.innerHTML, refs);
        if (r.linkedCount > 0) {
          ed.innerHTML = r.html;
          total += r.linkedCount;
        }
      });
      if (state.htmlMode) {
        if ($('#html-source-mm')) $('#html-source-mm').value = $('#editor-mm').innerHTML;
        if ($('#html-source-en')) $('#html-source-en').value = $('#editor-en').innerHTML;
      }
      if (total > 0) scheduleDraftSave();
      if (!quiet) {
        toast(total > 0 ? `✨ Inline Citations ${total} ခုကို References နှင့် အလိုအလျောက်ချိတ်ဆက်ပြီးပါပြီ ✓` : 'စာသားထဲတွင် [1]..[N] (သို့) (Author, Year) မတွေ့ရှိပါ', total > 0 ? 'ok' : 'info');
      }
      return total;
    };

    const runExtractMetadataFromManuscript = (cleanBody = true, quiet = false) => {
      if (!window.HtetStudioResearch?.extractManuscriptFromBody) return;
      const ext = window.HtetStudioResearch.extractManuscriptFromBody($('#editor-mm').innerHTML, $('#editor-en').innerHTML);
      const updated = [];
      const setIf = (sel, val, label) => {
        if (val && $(sel)) { $(sel).value = val; updated.push(label); }
      };
      setIf('#field-title-mm', ext.titleMm, 'Title (MM)');
      setIf('#field-title-en', ext.titleEn, 'Title (EN)');
      if (!$('#field-slug').value.trim() && (ext.titleEn || ext.titleMm)) {
        const base = (ext.titleEn || ext.titleMm).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
        if (base) $('#field-slug').value = base;
      }
      setIf('#field-date', ext.manuscriptDateIso, 'Date');
      setIf('#field-author-custom', ext.author, 'Author');
      setIf('#field-article-type', ext.articleType, 'Article Type');
      setIf('#field-discipline', ext.discipline, 'Discipline');
      setIf('#field-language-label', ext.languageLabel, 'Language');
      setIf('#field-pub-venue', ext.publicationVenue, 'Venue');
      setIf('#field-pub-status-note', ext.publicationStatus, 'Status');
      setIf('#field-pub-version', ext.pubVersion, 'Version');
      setIf('#field-peer-review', ext.peerReviewStatus, 'Peer Review');
      setIf('#field-doi-issn', ext.doiIssn, 'DOI/ISSN');
      setIf('#field-funding', ext.funding, 'Funding');
      setIf('#field-pub-history', ext.publicationHistory, 'Publication History');
      setIf('#field-cat-mm', ext.categoryMm, 'Category MM');
      setIf('#field-cat-en', ext.categoryEn, 'Category EN');
      if (ext.categoryKey && $('#field-category-key')) $('#field-category-key').value = ext.categoryKey;
      if (ext.secondaryCategories?.length && $('#field-secondary-cats')) {
        $('#field-secondary-cats').value = ext.secondaryCategories.join(', ');
        updated.push('Secondary Categories');
      }
      if (ext.tags?.length && $('#field-tags')) {
        $('#field-tags').value = Array.from(new Set(ext.tags)).join(', ');
        updated.push(`${ext.tags.length} Tags`);
      }
      const mergeMethodField = (sel, extractedText, label) => {
        const el = $(sel);
        if (!extractedText || !el) return;
        const cur = (el.value || '').trim();
        if (!cur) {
          el.value = extractedText;
          updated.push(label);
          return;
        }
        const curLines = cur.split('\n').map(s => s.trim()).filter(Boolean);
        const addLines = extractedText.split('\n').map(s => s.trim()).filter(l => l && !cur.includes(l));
        if (addLines.length) {
          el.value = [...curLines, '', ...addLines].join('\n');
          updated.push(label);
        }
      };
      mergeMethodField('#field-methodology-mm', ext.methodologyMm, 'Methodology (MM)');
      mergeMethodField('#field-methodology-en', ext.methodologyEn, 'Methodology (EN)');
      if (ext.references?.length && $('#field-references')) {
        $('#field-references').value = ext.references.join('\n');
        renderStudioReferencesList();
        updated.push(`${ext.references.length} References`);
      }
      if (cleanBody && ext.extractedBlockCount > 0 && ext.cleanedHtml !== undefined) {
        const targetEd = $('#editor-mm').innerHTML.trim() ? $('#editor-mm') : $('#editor-en');
        targetEd.innerHTML = ext.cleanedHtml;
        if (state.htmlMode) {
          if ($('#html-source-mm')) $('#html-source-mm').value = $('#editor-mm').innerHTML;
          if ($('#html-source-en')) $('#html-source-en').value = $('#editor-en').innerHTML;
        }
      }
      if (updated.length && $('#details-research-panel')) $('#details-research-panel').open = true;
      const cited = runAutoLinkCitations(true);
      if (cited > 0) updated.push(`${cited} Citations Linked`);
      updateStickyHeaderTitle();
      renderLiveOutline();
      updateWordStats();
      scheduleDraftSave();
      if (!quiet) {
        toast(updated.length ? `🪄 Extracted: ${updated.slice(0, 6).join(' · ')} ✓` : 'စာမူထဲတွင် Category / Methodology / Publication History / References ခေါင်းစဉ်များ မတွေ့ရှိပါ', updated.length ? 'ok' : 'info');
      }
    };

    $('#btn-extract-manuscript-meta')?.addEventListener('click', () => runExtractMetadataFromManuscript(true, false));
    $('#btn-sidebar-extract-meta')?.addEventListener('click', () => runExtractMetadataFromManuscript(true, false));
    $('#btn-auto-link-citations')?.addEventListener('click', () => runAutoLinkCitations(false));
    $('#btn-sidebar-autolink-refs')?.addEventListener('click', () => runAutoLinkCitations(false));

    document.addEventListener('click', (e) => {
      const ins = e.target.closest('[data-ref-insert]');
      if (ins) {
        const n = Number(ins.getAttribute('data-ref-insert'));
        const items = ($('#field-references')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
        const parsed = (items[n - 1] && window.HtetStudioResearch?.parseReferenceItem)
          ? window.HtetStudioResearch.parseReferenceItem(items[n - 1], n - 1)
          : { shortBadge: `Ref ${n}`, author: '', year: '', title: '' };
        if ($('#studio-citation-dialog')?.open) $('#studio-citation-dialog').close();
        insertHtmlAtCursor(`<a href="#cite-${n}" class="studio-inline-cite" data-cite-idx="${n}" title="${escapeHtml(`${parsed.author} (${parsed.year}) — ${parsed.title}`)}"><span class="cite-author-chip">${escapeHtml(parsed.shortBadge)}</span><sup class="cite-num-sup">[${n}]</sup></a>&nbsp;`);
        toast(`Inserted (${parsed.shortBadge}) [${n}] ✓`, 'ok');
        return;
      }
      const cp = e.target.closest('[data-ref-copy]');
      if (cp) {
        const idx = Number(cp.getAttribute('data-ref-copy'));
        const items = ($('#field-references')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
        if (items[idx]) {
          navigator.clipboard?.writeText(items[idx]).catch(() => {});
          toast(`Reference [${idx + 1}] copied ✓`, 'ok');
        }
        return;
      }
      const rem = e.target.closest('[data-ref-remove]');
      if (rem) {
        const idx = Number(rem.getAttribute('data-ref-remove'));
        const items = ($('#field-references')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
        items.splice(idx, 1);
        $('#field-references').value = items.join('\n');
        renderStudioReferencesList();
        scheduleDraftSave();
      }
    });

    $('#btn-preview-item')?.addEventListener('click', () => {
      const p = collectPayload();
      let bodyHtml = activeEditorLang() === 'en' ? (p.content_en || p.content_mm) : (p.content_mm || p.content_en);
      if (p.methodology_mm || p.methodology_en) {
        const methText = activeEditorLang() === 'en' ? (p.methodology_en || p.methodology_mm) : (p.methodology_mm || p.methodology_en);
        const formattedMeth = escapeHtml(methText).replace(/\n+/g, '<br>');
        bodyHtml = `<div class="p-4 rounded-2xl border border-vermilion/25 bg-cream mb-5 text-sm leading-relaxed"><strong>🔬 Research Methodology</strong><div class="mt-1.5">${formattedMeth}</div></div>` + bodyHtml;
      }
      if (window.HtetStudioResearch?.autoLinkCitationsInHtml && Array.isArray(p.references) && p.references.length) {
        bodyHtml = window.HtetStudioResearch.autoLinkCitationsInHtml(bodyHtml, p.references).html;
      }
      $('#preview-modal-title').textContent = activeEditorLang() === 'en' ? (p.title_en || p.title_mm) : (p.title_mm || p.title_en);
      $('#preview-body').innerHTML = bodyHtml;
      $('#preview-cover').classList.toggle('hidden', !p.image);
      if (p.image) $('#preview-cover').src = p.image;

      const outline = window.HtetStudioResearch ? window.HtetStudioResearch.extractOutline(bodyHtml, 6) : [];
      const tocEl = $('#preview-toc');
      tocEl.classList.toggle('hidden', !outline.length);
      if (outline.length) {
        tocEl.innerHTML = '<strong>မာတိကာ (Table of Contents)</strong>' + outline.map(o => `<div style="padding-left:${o.relDepth * 14}px"><span class="font-mono text-vermilion mr-1">${escapeHtml(o.number)}.</span>${escapeHtml(o.text)}</div>`).join('');
      }
      const refsEl = $('#preview-refs');
      const refs = p.references || [];
      refsEl.classList.toggle('hidden', !refs.length);
      if (refs.length) {
        refsEl.innerHTML = '<strong>Bibliography / References</strong><ol class="list-decimal pl-5 space-y-1.5 mt-2">' + refs.map((r, i) => `<li id="cite-${i + 1}" class="text-xs leading-relaxed">${escapeHtml(r.replace(/^\[\d+\]\s*|^\d+\.\s*/, ''))}</li>`).join('') + '</ol>';
      }
      openDialog('studio-preview-dialog');
    });

    // Citations & DOI & BibTeX
    $('#btn-fetch-doi')?.addEventListener('click', async () => {
      const doi = $('#cite-doi-input').value.trim();
      if (!doi) return;
      try {
        const res = await apiFetch(`/api/admin/doi?doi=${encodeURIComponent(doi)}`);
        const c = res.citation;
        $('#cite-author').value = (c.authors || []).map(a => a.given ? `${a.family}, ${a.given[0]}.` : a.family).join(', ');
        $('#cite-year').value = c.year || '';
        $('#cite-title').value = c.title || '';
        $('#cite-venue').value = c.journal || c.publisher || '';
        $('#cite-url').value = c.url || '';
        toast('DOI metadata loaded ✓', 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });

    $('#btn-add-formatted-cite')?.addEventListener('click', () => {
      const style = $('#cite-style').value;
      const formatted = window.HtetStudioResearch.formatCitation({
        author: $('#cite-author').value,
        year: $('#cite-year').value,
        title: $('#cite-title').value,
        venue: $('#cite-venue').value,
        url: $('#cite-url').value
      }, style);
      const cur = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
      cur.push(formatted);
      $('#field-references').value = cur.join('\n');
      renderStudioReferencesList();
      insertHtmlAtCursor(` [${cur.length}] `);
      $('#studio-citation-dialog').close();
      toast(`Added [${cur.length}] (${style.toUpperCase()}) ✓`, 'ok');
    });

    $('#btn-parse-bibtex')?.addEventListener('click', () => {
      const parsed = window.HtetStudioResearch.parseBibtex($('#cite-bibtex-input').value);
      if (!parsed.length) return toast('No valid BibTeX entries found', 'error');
      const style = $('#cite-style').value;
      const lines = parsed.map(c => window.HtetStudioResearch.formatCitation(c, style === 'bibtex' ? 'apa' : style));
      const existing = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
      $('#field-references').value = [...existing, ...lines].join('\n');
      renderStudioReferencesList();
      $('#cite-bibtex-input').value = '';
      toast(`Imported ${lines.length} citation(s) ✓`, 'ok');
    });

    $('#btn-export-bibtex')?.addEventListener('click', () => {
      const lines = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
      const bib = window.HtetStudioResearch.exportBibtexFromLines(lines);
      window.HtetStudioExport.downloadBlob(new Blob([bib], { type: 'application/x-bibtex' }), 'references.bib');
    });

    $('#btn-generate-bib')?.addEventListener('click', () => {
      const lines = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!lines.length) return openDialog('studio-citation-dialog');
      insertHtmlAtCursor(`<section class="studio-footnotes"><h2>References &amp; Bibliography</h2><ol>${lines.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ol></section><p><br></p>`);
    });

    // Export Formats & Link Checker & Private Preview (with Progress HUD!)
    $$('.export-btn').forEach(btn => btn.addEventListener('click', async () => {
      const fmt = btn.getAttribute('data-export-fmt');
      const p = collectPayload();
      const lang = state.editorLang === 'en' ? 'en' : 'mm';
      const task = window.HtetStudioProgress?.startTask({
        title: `Exporting ${(fmt || 'FILE').toUpperCase()}`,
        icon: '📦',
        detail: p.title_mm || p.title_en || 'Draft',
        indeterminate: true
      });
      try {
        task?.update({ pct: 35, phase: 'Formatting chapters & metadata...' });
        if (fmt === 'docx') await window.HtetStudioExport.exportDocx(p, lang);
        else if (fmt === 'epub') await window.HtetStudioExport.exportEpub(p, lang);
        else if (fmt === 'pdf') window.HtetStudioExport.exportPrintPdf(p, lang);
        else if (fmt === 'md') {
          const md = window.HtetStudioExport.htmlToMarkdown(p.title_mm, p.content_mm);
          const blob = new Blob([md], { type: 'text/markdown' });
          window.HtetStudioExport.downloadBlob(blob, `${p.slug || p.id || 'draft'}.md`);
          task?.complete(`Exported ${fmt.toUpperCase()} ✓`, blob.size);
          return;
        }
        task?.complete(`Exported ${fmt.toUpperCase()} ✓`);
      } catch (err) {
        task?.fail(err.message);
        toast(err.message, 'error');
      }
    }));

    $('#btn-check-links')?.addEventListener('click', async () => {
      const outEl = $('#link-check-results');
      const p = collectPayload();
      const urls = window.HtetStudioResearch.extractLinks(`${p.content_mm} ${p.content_en}`);
      if (!urls.length) return toast('No links found in manuscript', 'info');
      outEl.classList.remove('hidden');
      outEl.innerHTML = `<span class="text-muted">Checking ${urls.length} link(s)...</span>`;
      try {
        const res = await apiFetch('/api/admin/check-links', { method: 'POST', body: JSON.stringify({ urls }) });
        outEl.innerHTML = (res.results || []).map(r => `<div>${r.ok ? '✅' : '❌'} <span class="font-mono break-all">${escapeHtml(r.url)}</span> — <strong>${escapeHtml(r.note)}</strong></div>`).join('');
      } catch (err) { outEl.innerHTML = `<span class="text-rose-600">${escapeHtml(err.message)}</span>`; }
    });

    const refreshPreviewLinksList = async () => {
      const box = $('#active-preview-links-list');
      if (!box) return;
      try {
        const res = await apiFetch('/api/admin/preview-links');
        const links = res.links || [];
        if (!links.length) {
          box.innerHTML = '<p class="text-muted italic">Active preview links မရှိသေးပါ။</p>';
          return;
        }
        box.innerHTML = '';
        links.forEach(l => {
          const row = document.createElement('div');
          row.className = 'flex items-center justify-between gap-2 p-2 rounded-xl bg-cream border border-hairline';
          row.innerHTML = `
            <div class="min-w-0 flex-1">
              <div class="font-semibold truncate text-charcoal">${escapeHtml(l.label || l.id)} <span class="text-[10px] font-mono text-vermilion">(${Number(l.views || 0)} views)</span></div>
              <div class="text-[10px] text-muted truncate font-mono">${escapeHtml(l.id)} · exp ${new Date(l.expiresAt).toLocaleDateString()}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" class="pv-copy-btn px-1.5 py-0.5 rounded bg-card border border-hairline cursor-pointer">Copy</button>
              <button type="button" class="pv-revoke-btn px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 cursor-pointer" title="Revoke immediately">Revoke</button>
            </div>`;
          row.querySelector('.pv-copy-btn').addEventListener('click', () => {
            navigator.clipboard?.writeText(l.previewUrl).catch(() => {});
            toast('Preview URL copied ✓', 'ok');
          });
          row.querySelector('.pv-revoke-btn').addEventListener('click', async () => {
            await apiFetch(`/api/admin/preview-links/${encodeURIComponent(l.token)}`, { method: 'DELETE' });
            toast('Preview link revoked immediately ✓', 'ok');
            await refreshPreviewLinksList();
          });
          box.appendChild(row);
        });
      } catch {}
    };
    if (state.authenticated) refreshPreviewLinksList();
    $('#btn-refresh-previews')?.addEventListener('click', () => { if (state.authenticated) refreshPreviewLinksList(); });
    $('#btn-create-preview-link')?.addEventListener('click', async () => {
      if (!state.editingId) return toast('Save the draft to Cloud first before creating a preview link.', 'error');
      try {
        const ttlDays = Number($('#preview-link-ttl')?.value || 7);
        const label = ($('#preview-link-label')?.value || '').trim();
        const allowDownloads = $('#preview-allow-downloads') ? $('#preview-allow-downloads').checked : true;
        const res = await apiFetch('/api/admin/preview-link', { method: 'POST', body: JSON.stringify({ kind: state.kind, id: state.editingId, ttlDays, label, allowDownloads }) });
        const inp = $('#private-preview-url-out');
        inp.value = res.previewUrl;
        inp.classList.remove('hidden');
        if ($('#preview-link-label')) $('#preview-link-label').value = '';
        try { await navigator.clipboard.writeText(res.previewUrl); } catch {}
        toast(`${ttlDays}-day Private Preview URL copied to clipboard ✓`, 'ok');
        await refreshPreviewLinksList();
      } catch (err) { toast(err.message, 'error'); }
    });

    // Category Preset Selection & Custom Category Saver
    $('#field-cat-preset')?.addEventListener('change', (e) => {
      const opt = e.target.selectedOptions?.[0];
      if (!opt || !opt.value) return;
      if ($('#field-cat-mm')) $('#field-cat-mm').value = opt.dataset.mm || '';
      if ($('#field-cat-en')) $('#field-cat-en').value = opt.dataset.en || '';
      if ($('#field-category-key') && opt.dataset.key) $('#field-category-key').value = opt.dataset.key;
      scheduleDraftSave();
    });
    $('#btn-save-custom-category')?.addEventListener('click', () => {
      const mm = ($('#field-cat-mm')?.value || '').trim();
      const en = ($('#field-cat-en')?.value || '').trim();
      const key = $('#field-category-key')?.value || 'research';
      if (!mm && !en) return toast('သိမ်းဆည်းရန် ကဏ္ဍ (MM သို့ EN) အရင်ရေးပါ', 'error');
      const custom = loadCustomCategories();
      const exists = custom.some(c => c.mm === mm && c.en === en);
      if (!exists) {
        custom.unshift({ mm, en, key });
        try { localStorage.setItem('htet_studio_custom_categories', JSON.stringify(custom.slice(0, 40))); } catch {}
      }
      populateCategoryPresets();
      const sel = $('#field-cat-preset');
      if (sel) sel.value = `${mm}||${en}`.toLowerCase();
      toast(`Custom Category "${mm || en}" ကို သိမ်းဆည်းပြီးပါပြီ ✓`, 'ok');
    });

    // Quick Footnotes / Endnotes / Renumber
    $('#btn-quick-footnote')?.addEventListener('click', () => insertFootnoteAtCursor('fn'));
    $('#btn-quick-endnote')?.addEventListener('click', () => insertFootnoteAtCursor('en'));
    $('#btn-renumber-notes')?.addEventListener('click', () => {
      const n = renumberNotesInEditor();
      toast(n ? `Footnotes/Endnotes ${n} ခုကို အစဉ်လိုက် ပြန်စီပြီးပါပြီ ✓` : 'ပြန်စီရန် Footnote/Endnote မတွေ့ပါ');
    });

    // Contextual Table & Figure Tools Bar
    let activeTableTarget = null;
    let activeFigureTarget = null;
    const syncContextMiniBar = (targetEl) => {
      const bar = $('#studio-table-mini-bar');
      if (!bar || !targetEl) return;
      const tbl = targetEl.closest ? targetEl.closest('table') : null;
      const fig = targetEl.closest ? (targetEl.closest('figure') || (targetEl.tagName === 'IMG' ? targetEl : null)) : null;
      activeTableTarget = tbl;
      activeFigureTarget = fig;
      const show = !!(tbl || fig);
      bar.classList.toggle('hidden', !show);
      bar.querySelectorAll('[data-tbl-op="addRow"],[data-tbl-op="addCol"],[data-tbl-op="delRow"],[data-tbl-op="delCol"]').forEach(b => {
        b.classList.toggle('hidden', !tbl);
      });
    };
    [$('#editor-mm'), $('#editor-en')].forEach(ed => {
      ed?.addEventListener('click', (e) => syncContextMiniBar(e.target));
      ed?.addEventListener('keyup', () => {
        const sel = window.getSelection();
        if (sel?.anchorNode) {
          const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
          syncContextMiniBar(el);
        }
      });
    });
    $('#studio-table-mini-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tbl-op]');
      if (!btn) return;
      const op = btn.getAttribute('data-tbl-op');
      if (op === 'closeBar') { $('#studio-table-mini-bar')?.classList.add('hidden'); return; }
      if (op === 'setCaption') {
        if (activeTableTarget) {
          let cap = activeTableTarget.querySelector('caption');
          const txt = window.prompt('Table Caption ရေးပါ:', cap?.textContent || '') ?? '';
          if (txt.trim()) {
            if (!cap) { cap = document.createElement('caption'); activeTableTarget.prepend(cap); }
            cap.textContent = txt.trim();
          } else if (cap) cap.remove();
        } else if (activeFigureTarget) {
          let fig = activeFigureTarget.tagName === 'FIGURE' ? activeFigureTarget : null;
          if (!fig && activeFigureTarget.tagName === 'IMG') {
            fig = document.createElement('figure');
            fig.className = 'my-5 text-center';
            activeFigureTarget.replaceWith(fig);
            fig.appendChild(activeFigureTarget);
          }
          if (fig) {
            let cap = fig.querySelector('figcaption');
            const txt = window.prompt('Figure Caption ရေးပါ:', cap?.textContent || '') ?? '';
            if (txt.trim()) {
              if (!cap) { cap = document.createElement('figcaption'); cap.className = 'text-xs text-muted mt-2'; fig.appendChild(cap); }
              cap.textContent = txt.trim();
            } else if (cap) cap.remove();
          }
        }
        scheduleDraftSave();
        return;
      }
      if (!activeTableTarget) return;
      const rows = Array.from(activeTableTarget.rows);
      if (op === 'addRow') {
        const tbody = activeTableTarget.querySelector('tbody') || activeTableTarget;
        const colCount = rows[rows.length - 1]?.cells.length || 2;
        const tr = document.createElement('tr');
        for (let i = 0; i < colCount; i++) { const td = document.createElement('td'); td.textContent = 'စာသား'; tr.appendChild(td); }
        tbody.appendChild(tr);
      } else if (op === 'addCol') {
        rows.forEach((tr, i) => {
          const isHead = tr.parentElement?.tagName === 'THEAD' || (i === 0 && tr.querySelector('th'));
          const cell = document.createElement(isHead ? 'th' : 'td');
          if (isHead) cell.setAttribute('scope', 'col');
          cell.textContent = isHead ? 'ခေါင်းစဉ်' : 'စာသား';
          tr.appendChild(cell);
        });
      } else if (op === 'delRow' && rows.length > 1) {
        rows[rows.length - 1].remove();
      } else if (op === 'delCol' && (rows[0]?.cells.length || 0) > 1) {
        rows.forEach(tr => { if (tr.cells.length > 1) tr.deleteCell(tr.cells.length - 1); });
      }
      scheduleDraftSave();
      updateWordStats();
    });

    // TOC Sidebar & Find/Replace Controls
    $('#toc-depth-select')?.addEventListener('change', updateWordStats);
    $('#btn-auto-detect-headings')?.addEventListener('click', () => {
      const n = autoDetectHeadingsInEditor();
      toast(n ? `Heading ${n} ခုကို အလိုအလျောက် ခွဲခြားပြီး မာတိကာထည့်ပြီးပါပြီ ✓` : 'ပြောင်းလဲရန် Bold / နံပါတ်တပ် ခေါင်းစဉ်အသစ် မတွေ့ပါ');
    });
    $('#btn-sync-heading-ids')?.addEventListener('click', () => {
      const out = syncHeadingIdsInEditor();
      scheduleDraftSave();
      updateWordStats();
      toast(`Heading ${out.length} ခုအား Anchor ID တပ်ဆင်ပြီးပါပြီ ✓`, 'ok');
    });
    $('#btn-insert-toc-block')?.addEventListener('click', insertTocBlockIntoEditor);
    $('#toc-quick-count')?.addEventListener('click', () => {
      const p = $('#details-toc-panel');
      if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    });

    const toggleFindReplace = (force) => {
      const bar = $('#studio-find-replace-bar');
      const btn = $('#btn-toggle-find-replace');
      if (!bar) return;
      const open = typeof force === 'boolean' ? force : bar.classList.contains('hidden');
      bar.classList.toggle('hidden', !open);
      btn?.setAttribute('aria-pressed', open ? 'true' : 'false');
      if (open) $('#find-input')?.focus();
    };
    const countFindMatches = () => {
      const q = $('#find-input')?.value || '';
      const out = $('#find-match-count');
      if (!out) return;
      if (!q) { out.textContent = ''; return; }
      const txt = activeEditor()?.innerText || '';
      const flags = $('#find-match-case')?.checked ? 'g' : 'gi';
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = txt.match(new RegExp(escaped, flags));
      out.textContent = m ? `${m.length} ခု` : '0 ခု';
    };
    $('#btn-toggle-find-replace')?.addEventListener('click', () => toggleFindReplace());
    $('#btn-close-find-replace')?.addEventListener('click', () => toggleFindReplace(false));
    $('#find-input')?.addEventListener('input', countFindMatches);
    $('#find-match-case')?.addEventListener('change', countFindMatches);
    $('#btn-find-next')?.addEventListener('click', () => {
      const q = $('#find-input')?.value || '';
      if (!q) return;
      const matchCase = !!$('#find-match-case')?.checked;
      window.find(q, matchCase, false, true, false, false, false);
      countFindMatches();
    });
    const replaceInHtmlTextNodes = (all) => {
      const q = $('#find-input')?.value || '';
      if (!q) return;
      const rep = $('#replace-input')?.value ?? '';
      const ed = activeEditor();
      const matchCase = !!$('#find-match-case')?.checked;
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, all ? (matchCase ? 'g' : 'gi') : (matchCase ? '' : 'i'));
      const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, null);
      let replaced = 0;
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (const tn of nodes) {
        if (re.test(tn.nodeValue)) {
          tn.nodeValue = tn.nodeValue.replace(re, () => { replaced++; return rep; });
          if (!all) break;
        }
      }
      if (replaced) {
        updateWordStats();
        scheduleDraftSave();
        countFindMatches();
        toast(`${replaced} နေရာ အစားထိုးပြီးပါပြီ ✓`, 'ok');
      } else {
        toast('ကိုက်ညီသော စာသား မတွေ့ပါ', 'error');
      }
    };
    $('#btn-replace-one')?.addEventListener('click', () => replaceInHtmlTextNodes(false));
    $('#btn-replace-all')?.addEventListener('click', () => replaceInHtmlTextNodes(true));

    // File Imports (.docx / .md / .txt / .html) + Drag & Drop onto Editors
    const handleManuscriptFileImport = async (file) => {
      if (!file) return;
      try {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.doc')) {
          return toast('ဤဖိုင်သည် .doc (Word 97-2003) ဖိုင်ဟောင်းဖြစ်နေပါသည်။ Word တွင် .docx (Word Document) အဖြစ် Save As လုပ်ပြီး ပြန်ထည့်ပါ။', 'error');
        }
        if (lower.endsWith('.docx')) {
          toast(`"${file.name}" ကို ဖတ်ရှုနေပါသည်...`, 'info');
          const parsed = window.HtetStudioExport.parseDocx
            ? await window.HtetStudioExport.parseDocx(file)
            : { html: await window.HtetStudioExport.importDocx(file), meta: null };
          const importedHtml = parsed.html || '<p></p>';
          const m = parsed.meta;
          const plainSample = importedHtml.replace(/<[^>]*>/g, ' ').slice(0, 1200);
          const hasMyanmar = /[\u1000-\u109F]/.test(plainSample);
          const isEnglishDocx = !hasMyanmar && ((m && m.titleEn && !m.titleMm) || /[A-Za-z]{4,}/.test(plainSample));

          // Route English-only DOCX directly to English editor if MM is chosen or default
          if (isEnglishDocx && state.editorLang !== 'en') {
            const hasMmContent = ($('#editor-mm')?.innerText || '').trim().length > 20;
            switchEditorLang(hasMmContent ? 'split' : 'en');
            state.lastFocusedEditor = 'en';
          }

          activeEditor().innerHTML = importedHtml;
          if (state.htmlMode) {
            const srcEl = activeEditorLang() === 'en' ? $('#html-source-en') : $('#html-source-mm');
            if (srcEl) srcEl.value = importedHtml;
          }
          if (m) {
            if (m.privacyFindings?.length) {
              toast(`🛡️ DOCX Privacy Scan: ${m.privacyFindings[0]}`, 'info');
            }
            const parts = [];
            if (m.titleMm && !$('#field-title-mm').value.trim()) { $('#field-title-mm').value = m.titleMm; parts.push('Title (MM)'); }
            if (m.titleEn && !$('#field-title-en').value.trim()) { $('#field-title-en').value = m.titleEn; parts.push('Title (EN)'); }
            if (!$('#field-slug').value.trim() && (m.titleEn || m.titleMm)) {
              const base = (m.titleEn || m.titleMm).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
              if (base) $('#field-slug').value = base;
            }
            if (m.abstractMm && !$('#field-excerpt-mm').value.trim()) { $('#field-excerpt-mm').value = m.abstractMm; parts.push('Abstract'); }
            if (m.abstractEn && !$('#field-excerpt-en').value.trim()) { $('#field-excerpt-en').value = m.abstractEn; if (!parts.includes('Abstract')) parts.push('Abstract'); }
            if (m.keywords?.length && !$('#field-tags').value.trim()) {
              $('#field-tags').value = m.keywords.join(', ');
              parts.push(`${m.keywords.length} Keywords`);
            }
            if (m.methodology) {
              const methIsMm = /[\u1000-\u109F]/.test(m.methodology);
              const methTarget = methIsMm ? $('#field-methodology-mm') : ($('#field-methodology-en') || $('#field-methodology-mm'));
              if (methTarget && !methTarget.value.trim()) {
                methTarget.value = m.methodology;
                if ($('#details-research-panel')) $('#details-research-panel').open = true;
              }
            }
            if (m.references?.length) {
              const curRefs = $('#field-references').value.split('\n').map(s => s.trim()).filter(Boolean);
              if (!curRefs.length) {
                $('#field-references').value = m.references.join('\n');
                renderStudioReferencesList();
                parts.push(`${m.references.length} References`);
                if ($('#details-research-panel')) $('#details-research-panel').open = true;
              }
            }
            if (m.chapters?.length) parts.push(`${m.chapters.length} Chapters`);
            runExtractMetadataFromManuscript(true, true);
            updateStickyHeaderTitle();
            syncHeadingIdsInEditor();
            updateToolbarStates();
            updateWordStats();
            scheduleDraftSave();
            toast(parts.length ? `DOCX Imported & Auto-Extracted (${parts.join(' · ')}) ✓` : `Imported ${file.name} ✓`, 'ok');
            return;
          }
        } else {
          const text = await file.text();
          if (lower.endsWith('.html')) activeEditor().innerHTML = text;
          else {
            const inlineMd = (s) => escapeHtml(s)
              .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
              .replace(/\*(.+?)\*/g, '<em>$1</em>')
              .replace(/`([^`]+)`/g, '<code>$1</code>')
              .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
            const lines = text.replace(/\r\n/g, '\n').split('\n');
            const blocks = [];
            let listType = null;
            const flushList = () => { if (listType) { blocks.push(`</${listType}>`); listType = null; } };
            for (const rawLine of lines) {
              const t = rawLine.trim();
              if (!t) { flushList(); continue; }
              if (/^---+$/.test(t)) { flushList(); blocks.push('<hr>'); continue; }
              if (t.startsWith('#### ')) { flushList(); blocks.push(`<h4>${inlineMd(t.slice(5))}</h4>`); continue; }
              if (t.startsWith('### ')) { flushList(); blocks.push(`<h3>${inlineMd(t.slice(4))}</h3>`); continue; }
              if (t.startsWith('## ')) { flushList(); blocks.push(`<h2>${inlineMd(t.slice(3))}</h2>`); continue; }
              if (t.startsWith('# ')) { flushList(); blocks.push(`<h1>${inlineMd(t.slice(2))}</h1>`); continue; }
              if (t.startsWith('> ')) { flushList(); blocks.push(`<blockquote>${inlineMd(t.slice(2))}</blockquote>`); continue; }
              const ul = t.match(/^[-*]\s+(.+)$/);
              if (ul) {
                if (listType !== 'ul') { flushList(); blocks.push('<ul>'); listType = 'ul'; }
                blocks.push(`<li>${inlineMd(ul[1])}</li>`);
                continue;
              }
              const ol = t.match(/^\d+\.\s+(.+)$/);
              if (ol) {
                if (listType !== 'ol') { flushList(); blocks.push('<ol>'); listType = 'ol'; }
                blocks.push(`<li>${inlineMd(ol[1])}</li>`);
                continue;
              }
              flushList();
              blocks.push(`<p>${inlineMd(t)}</p>`);
            }
            flushList();
            activeEditor().innerHTML = blocks.join('') || '<p><br></p>';
            syncHeadingIdsInEditor();
          }
        }
        updateStickyHeaderTitle();
        updateToolbarStates();
        updateWordStats();
        scheduleDraftSave();
        toast(`Imported ${file.name} ✓`, 'ok');
      } catch (err) { toast(err.message, 'error'); }
    };

    $('#import-md-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (file) await handleManuscriptFileImport(file);
      e.target.value = '';
    });

    // Non-Destructive Backup Dry-Run Verification
    $('#verify-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Dry-Run စစ်ဆေးရန် Encrypted Backup Passphrase ထည့်ပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const res = await apiFetch('/api/admin/backup/verify', { method: 'POST', body: JSON.stringify(json) });
        const c = res.counts || {};
        toast(`🧪 Backup Verified OK ✓ (${c.articles || 0} articles, ${c.posts || 0} posts, ${c.publications || 0} pubs, SHA-256 ${res.checksumValid ? 'MATCH' : 'N/A'})`, 'ok');
      } catch (err) {
        toast(`Dry-Run Verify Failed: ${err.message}`, 'error');
      }
      e.target.value = '';
    });

    // Pre-Publication Privacy Shield Dialog Wiring
    $('#btn-clean-tracking-links')?.addEventListener('click', () => {
      if (!window.HtetPrivacy?.stripTrackingParamsFromHtml) return;
      $('#editor-mm').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-mm').innerHTML);
      $('#editor-en').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-en').innerHTML);
      toast('🧹 Tracking parameters (`utm_*`, `fbclid`, `gclid`) ဖယ်ရှားပြီးပါပြီ ✓', 'ok');
      $('#studio-privacy-dialog').close();
      publishCurrentItem(false);
    });
    $('#btn-cancel-privacy-pub')?.addEventListener('click', () => $('#studio-privacy-dialog').close());
    $('#btn-proceed-privacy-pub')?.addEventListener('click', () => {
      $('#studio-privacy-dialog').close();
      publishCurrentItem(true);
    });

    [$('#editor-mm'), $('#editor-en')].forEach(ed => {
      if (!ed) return;
      ed.addEventListener('dragover', (e) => {
        if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
      });
      ed.addEventListener('drop', async (e) => {
        const f = e.dataTransfer?.files?.[0];
        if (!f) return;
        const low = f.name.toLowerCase();
        if (/\.(docx|doc|md|txt|html)$/.test(low)) {
          e.preventDefault();
          state.lastFocusedEditor = ed.id === 'editor-en' ? 'en' : 'mm';
          await handleManuscriptFileImport(f);
        }
      });
    });

    $('#cover-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        const isPriv = !!$('#compose-media-private')?.checked;
        const res = await uploadFileToR2(file, 'media', isPriv);
        $('#field-cover-url').value = res.url;
        $('#cover-preview-img').src = res.url;
        $('#cover-preview-box').classList.remove('hidden');
        refreshMediaLibrary();
      } catch (err) { toast(err.message, 'error'); }
      e.target.value = '';
    });

    // Non-Destructive Backup Dry-Run Verification
    $('#verify-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Dry-Run စစ်ဆေးရန် Encrypted Backup Passphrase ထည့်ပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const res = await apiFetch('/api/admin/backup/verify', { method: 'POST', body: JSON.stringify(json) });
        const c = res.counts || {};
        toast(`🧪 Backup Verified OK ✓ (${c.articles || 0} articles, ${c.posts || 0} posts, ${c.publications || 0} pubs, SHA-256 ${res.checksumValid ? 'MATCH' : 'N/A'})`, 'ok');
      } catch (err) {
        toast(`Dry-Run Verify Failed: ${err.message}`, 'error');
      }
      e.target.value = '';
    });

    // Pre-Publication Privacy Shield Dialog Wiring
    $('#btn-clean-tracking-links')?.addEventListener('click', () => {
      if (!window.HtetPrivacy?.stripTrackingParamsFromHtml) return;
      $('#editor-mm').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-mm').innerHTML);
      $('#editor-en').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-en').innerHTML);
      toast('🧹 Tracking parameters (`utm_*`, `fbclid`, `gclid`) ဖယ်ရှားပြီးပါပြီ ✓', 'ok');
      $('#studio-privacy-dialog').close();
      publishCurrentItem(false);
    });
    $('#btn-cancel-privacy-pub')?.addEventListener('click', () => $('#studio-privacy-dialog').close());
    $('#btn-proceed-privacy-pub')?.addEventListener('click', () => {
      $('#studio-privacy-dialog').close();
      publishCurrentItem(true);
    });

    $('#inline-image-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        const isPriv = !!$('#compose-media-private')?.checked;
        const res = await uploadFileToR2(file, 'media', isPriv);
        const cap = window.prompt('Figure caption (optional):', '') || '';
        insertHtmlAtCursor(`<figure class="my-5 text-center"><img src="${escapeHtml(res.url)}" alt="${escapeHtml(cap || file.name)}" class="rounded-2xl shadow-sm mx-auto max-w-full">${cap ? `<figcaption class="text-xs text-muted mt-2">${escapeHtml(cap)}</figcaption>` : ''}</figure><p><br></p>`);
        refreshMediaLibrary();
      } catch (err) { toast(err.message, 'error'); }
      e.target.value = '';
    });

    // Non-Destructive Backup Dry-Run Verification
    $('#verify-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Dry-Run စစ်ဆေးရန် Encrypted Backup Passphrase ထည့်ပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const res = await apiFetch('/api/admin/backup/verify', { method: 'POST', body: JSON.stringify(json) });
        const c = res.counts || {};
        toast(`🧪 Backup Verified OK ✓ (${c.articles || 0} articles, ${c.posts || 0} posts, ${c.publications || 0} pubs, SHA-256 ${res.checksumValid ? 'MATCH' : 'N/A'})`, 'ok');
      } catch (err) {
        toast(`Dry-Run Verify Failed: ${err.message}`, 'error');
      }
      e.target.value = '';
    });

    // Pre-Publication Privacy Shield Dialog Wiring
    $('#btn-clean-tracking-links')?.addEventListener('click', () => {
      if (!window.HtetPrivacy?.stripTrackingParamsFromHtml) return;
      $('#editor-mm').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-mm').innerHTML);
      $('#editor-en').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-en').innerHTML);
      toast('🧹 Tracking parameters (`utm_*`, `fbclid`, `gclid`) ဖယ်ရှားပြီးပါပြီ ✓', 'ok');
      $('#studio-privacy-dialog').close();
      publishCurrentItem(false);
    });
    $('#btn-cancel-privacy-pub')?.addEventListener('click', () => $('#studio-privacy-dialog').close());
    $('#btn-proceed-privacy-pub')?.addEventListener('click', () => {
      $('#studio-privacy-dialog').close();
      publishCurrentItem(true);
    });

    $('#doc-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        const isPriv = !!$('#compose-media-private')?.checked;
        const res = await uploadFileToR2(file, 'downloads', isPriv);
        $('#field-pdf-url').value = res.url;
        refreshMediaLibrary();
      } catch (err) { toast(err.message, 'error'); }
      e.target.value = '';
    });

    // Non-Destructive Backup Dry-Run Verification
    $('#verify-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Dry-Run စစ်ဆေးရန် Encrypted Backup Passphrase ထည့်ပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const res = await apiFetch('/api/admin/backup/verify', { method: 'POST', body: JSON.stringify(json) });
        const c = res.counts || {};
        toast(`🧪 Backup Verified OK ✓ (${c.articles || 0} articles, ${c.posts || 0} posts, ${c.publications || 0} pubs, SHA-256 ${res.checksumValid ? 'MATCH' : 'N/A'})`, 'ok');
      } catch (err) {
        toast(`Dry-Run Verify Failed: ${err.message}`, 'error');
      }
      e.target.value = '';
    });

    // Pre-Publication Privacy Shield Dialog Wiring
    $('#btn-clean-tracking-links')?.addEventListener('click', () => {
      if (!window.HtetPrivacy?.stripTrackingParamsFromHtml) return;
      $('#editor-mm').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-mm').innerHTML);
      $('#editor-en').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-en').innerHTML);
      toast('🧹 Tracking parameters (`utm_*`, `fbclid`, `gclid`) ဖယ်ရှားပြီးပါပြီ ✓', 'ok');
      $('#studio-privacy-dialog').close();
      publishCurrentItem(false);
    });
    $('#btn-cancel-privacy-pub')?.addEventListener('click', () => $('#studio-privacy-dialog').close());
    $('#btn-proceed-privacy-pub')?.addEventListener('click', () => {
      $('#studio-privacy-dialog').close();
      publishCurrentItem(true);
    });

    // Media Tab & Picker
    $('#btn-pick-cover-media')?.addEventListener('click', () => { state.pickerTarget = 'cover'; openMediaPickerDialog(); });
    $('#media-filter-type')?.addEventListener('change', renderMediaGrid);
    $('#btn-refresh-media')?.addEventListener('click', refreshMediaLibrary);
    $('#media-lib-upload-input')?.addEventListener('change', async (e) => {
      const isPriv = !!$('#media-upload-private')?.checked;
      for (const file of Array.from(e.target.files || [])) {
        try { await uploadFileToR2(file, 'media', isPriv); } catch (err) { toast(err.message, 'error'); }
      }
      e.target.value = '';
      refreshMediaLibrary();
    });
    $('#media-library-grid')?.addEventListener('click', async (e) => {
      const cp = e.target.closest('[data-copy-url]');
      if (cp) { navigator.clipboard?.writeText(cp.getAttribute('data-copy-url')); return toast('URL copied ✓', 'ok'); }
      const ins = e.target.closest('[data-insert-media]');
      if (ins) {
        const u = ins.getAttribute('data-insert-media'), k = ins.getAttribute('data-kind');
        switchStudioTab('compose');
        if (k === 'image') insertHtmlAtCursor(`<figure class="my-4 text-center"><img src="${escapeHtml(u)}" alt="" class="rounded-2xl mx-auto"></figure><p><br></p>`);
        else if (k === 'audio') insertHtmlAtCursor(`<audio controls src="${escapeHtml(u)}" class="w-full my-4"></audio><p><br></p>`);
        else if (k === 'video') insertHtmlAtCursor(`<video controls src="${escapeHtml(u)}" class="w-full rounded-2xl my-4"></video><p><br></p>`);
        else insertHtmlAtCursor(`<p><a href="${escapeHtml(u)}" target="_blank" rel="noopener">📄 Download Attachment</a></p>`);
        return;
      }
      const del = e.target.closest('[data-del-media]');
      if (del && window.confirm('Delete this media file permanently from R2?')) {
        await apiFetch(`/api/admin/media/${encodeURIComponent(del.getAttribute('data-del-media'))}`, { method: 'DELETE' });
        toast('Deleted from R2 ✓', 'ok');
        refreshMediaLibrary();
      }
    });
    $('#media-library-grid')?.addEventListener('change', async (e) => {
      const inp = e.target.closest('.media-alt-input');
      if (inp) {
        await apiFetch('/api/admin/media/meta', { method: 'POST', body: JSON.stringify({ key: inp.getAttribute('data-alt-key'), alt_text: inp.value }) });
        toast('Alt text updated ✓', 'ok');
      }
    });
    $('#media-picker-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-url]');
      if (!btn) return;
      const u = btn.getAttribute('data-pick-url'), k = btn.getAttribute('data-pick-kind'), alt = btn.getAttribute('data-pick-alt');
      if (state.pickerTarget === 'cover') {
        $('#field-cover-url').value = u;
        $('#cover-preview-img').src = u;
        $('#cover-preview-box').classList.remove('hidden');
      } else {
        if (k === 'image') insertHtmlAtCursor(`<figure class="my-4 text-center"><img src="${escapeHtml(u)}" alt="${escapeHtml(alt)}" class="rounded-2xl mx-auto"></figure><p><br></p>`);
        else if (k === 'audio') insertHtmlAtCursor(`<audio controls src="${escapeHtml(u)}" class="w-full my-4"></audio>`);
        else if (k === 'video') insertHtmlAtCursor(`<video controls src="${escapeHtml(u)}" class="w-full rounded-2xl my-4"></video>`);
        else insertHtmlAtCursor(`<p><a href="${escapeHtml(u)}" target="_blank" rel="noopener">${escapeHtml(alt)}</a></p>`);
      }
      $('#studio-media-picker-dialog').close();
    });

    // Library Views & Filters & Calendar
    $$('.lib-view-btn').forEach(btn => btn.addEventListener('click', () => {
      state.libraryView = btn.getAttribute('data-lib-view');
      $$('.lib-view-btn').forEach(b => {
        const on = b === btn;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.className = on ? 'lib-view-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-vermilion text-white cursor-pointer' : 'lib-view-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold text-muted cursor-pointer';
      });
      renderLibraryList();
    }));
    ['#library-filter-kind', '#library-filter-status', '#library-filter-year', '#library-filter-sync', '#library-sort-by'].forEach(sel => {
      $(sel)?.addEventListener('change', renderLibraryList);
    });
    $('#library-search-input')?.addEventListener('input', renderLibraryList);
    $('#library-stats-strip')?.addEventListener('click', (e) => {
      const qk = e.target.closest('[data-lib-quick-kind]');
      if (qk) {
        $('#library-filter-kind').value = qk.getAttribute('data-lib-quick-kind');
        $('#library-filter-status').value = 'all';
        renderLibraryList();
        return;
      }
      const qs = e.target.closest('[data-lib-quick-status]');
      if (qs) {
        $('#library-filter-status').value = qs.getAttribute('data-lib-quick-status');
        renderLibraryList();
      }
    });
    $('#btn-refresh-library')?.addEventListener('click', loadLibraryAndSiteItems);
    $('#cal-prev-year')?.addEventListener('click', () => { state.calDate.setFullYear(state.calDate.getFullYear() - 1); renderCalendar(); });
    $('#cal-next-year')?.addEventListener('click', () => { state.calDate.setFullYear(state.calDate.getFullYear() + 1); renderCalendar(); });
    $('#cal-prev-month')?.addEventListener('click', () => { state.calDate.setMonth(state.calDate.getMonth() - 1); renderCalendar(); });
    $('#cal-next-month')?.addEventListener('click', () => { state.calDate.setMonth(state.calDate.getMonth() + 1); renderCalendar(); });
    $('#cal-today-btn')?.addEventListener('click', () => { state.calDate = new Date(); renderCalendar(); });

    // Backup (Plain + Zero-Knowledge AES-256-GCM Encrypted), Restore, Step-Up Auth & Idle Lock
    const deriveAesKey = async (passphrase, saltBytes) => {
      const rawKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: saltBytes, iterations: 600000, hash: 'SHA-256' },
        rawKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    };
    const encryptBackupJson = async (snapshot, passphrase) => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const aesKey = await deriveAesKey(passphrase, salt);
      const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, new TextEncoder().encode(JSON.stringify(snapshot)));
      return {
        format: 'htet-studio-encrypted-backup-v1',
        encrypted: true,
        kdf: 'PBKDF2-SHA256-600k',
        alg: 'AES-256-GCM',
        salt: bufToB64Url(salt),
        iv: bufToB64Url(iv),
        ciphertext: bufToB64Url(cipherBuf),
        exportedAt: snapshot.exportedAt,
        counts: snapshot.counts
      };
    };
    const decryptBackupJson = async (envObj, passphrase) => {
      const salt = new Uint8Array(b64UrlToBuf(envObj.salt));
      const iv = new Uint8Array(b64UrlToBuf(envObj.iv));
      const aesKey = await deriveAesKey(passphrase, salt);
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, b64UrlToBuf(envObj.ciphertext));
      return JSON.parse(new TextDecoder().decode(plainBuf));
    };

    const doBackup = async (saveToR2 = false, encrypted = false) => {
      let passphrase = '';
      if (encrypted) {
        passphrase = window.prompt('Backup ကို Encrypt လုပ်ရန် Passphrase ရေးထည့်ပါ (အနည်းဆုံး 8 လုံး):') || '';
        if (passphrase.length < 8) return toast('Passphrase အနည်းဆုံး 8 လုံး လိုအပ်ပါသည်', 'error');
      }
      const snap = await apiFetch(`/api/admin/backup${saveToR2 && !encrypted ? '?saveToR2=1' : ''}`);
      if (encrypted) {
        const encPkg = await encryptBackupJson(snap, passphrase);
        window.HtetStudioExport.downloadBlob(new Blob([JSON.stringify(encPkg, null, 2)], { type: 'application/json' }), `htet-studio-encrypted-${new Date().toISOString().slice(0, 10)}.htetbak`);
        try { localStorage.setItem('htet_last_local_backup_at', String(Date.now())); } catch {}
        if ($('#tracker-local-status')) $('#tracker-local-status').textContent = `Saved locally: ${new Date().toLocaleString()}`;
        return toast('🔒 AES-256-GCM Encrypted Backup downloaded cleanly ✓', 'ok');
      }
      window.HtetStudioExport.downloadBlob(new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' }), `htet-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
      try { localStorage.setItem('htet_last_local_backup_at', String(Date.now())); } catch {}
      if ($('#tracker-local-status')) $('#tracker-local-status').textContent = `Saved locally: ${new Date().toLocaleString()}`;
      toast(saveToR2 ? 'Backup saved to R2 & downloaded (SHA-256 verified) ✓' : 'Full database backup downloaded (SHA-256 verified) ✓', 'ok');
      if (saveToR2) await refreshR2Backups();
    };
    $('#btn-bulk-export-json')?.addEventListener('click', () => doBackup(false, false).catch(e => toast(e.message, 'error')));
    $('#btn-download-encrypted-backup')?.addEventListener('click', () => doBackup(false, true).catch(e => toast(e.message, 'error')));
    $('#btn-download-backup')?.addEventListener('click', () => doBackup(false, false).catch(e => toast(e.message, 'error')));
    $('#btn-r2-backup')?.addEventListener('click', () => doBackup(true, false).catch(e => toast(e.message, 'error')));
    $('#btn-refresh-r2-backups')?.addEventListener('click', refreshR2Backups);
    $('#restore-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Encrypted Backup Passphrase ကို ထည့်သွင်းပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const r = await apiFetch('/api/admin/backup/restore', { method: 'POST', body: JSON.stringify(json) });
        toast(`Restored ${r.restored} items cleanly ✓`, 'ok');
        await loadLibraryAndSiteItems();
      } catch (err) { toast(err.message || 'Decrypt / Restore failed', 'error'); }
      e.target.value = '';
    });

    // Non-Destructive Backup Dry-Run Verification
    $('#verify-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        let json = JSON.parse(await file.text());
        if (json?.encrypted && json?.ciphertext) {
          const pass = window.prompt('Dry-Run စစ်ဆေးရန် Encrypted Backup Passphrase ထည့်ပါ:') || '';
          if (!pass) return;
          json = await decryptBackupJson(json, pass);
        }
        const res = await apiFetch('/api/admin/backup/verify', { method: 'POST', body: JSON.stringify(json) });
        const c = res.counts || {};
        toast(`🧪 Backup Verified OK ✓ (${c.articles || 0} articles, ${c.posts || 0} posts, ${c.publications || 0} pubs, SHA-256 ${res.checksumValid ? 'MATCH' : 'N/A'})`, 'ok');
      } catch (err) {
        toast(`Dry-Run Verify Failed: ${err.message}`, 'error');
      }
      e.target.value = '';
    });

    // Pre-Publication Privacy Shield Dialog Wiring
    $('#btn-clean-tracking-links')?.addEventListener('click', () => {
      if (!window.HtetPrivacy?.stripTrackingParamsFromHtml) return;
      $('#editor-mm').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-mm').innerHTML);
      $('#editor-en').innerHTML = window.HtetPrivacy.stripTrackingParamsFromHtml($('#editor-en').innerHTML);
      toast('🧹 Tracking parameters (`utm_*`, `fbclid`, `gclid`) ဖယ်ရှားပြီးပါပြီ ✓', 'ok');
      $('#studio-privacy-dialog').close();
      publishCurrentItem(false);
    });
    $('#btn-cancel-privacy-pub')?.addEventListener('click', () => $('#studio-privacy-dialog').close());
    $('#btn-proceed-privacy-pub')?.addEventListener('click', () => {
      $('#studio-privacy-dialog').close();
      publishCurrentItem(true);
    });

    // Step-Up Re-Authentication Dialog Actions
    $('#btn-stepup-passkey')?.addEventListener('click', async () => {
      try {
        const optRes = await apiFetch('/api/auth/step-up/passkey-options', { method: 'POST', body: '{}' });
        let serializedCred = null;
        if (isNativeMacShell()) {
          const macRes = await invokeMacNative('passkey_assert', { options: optRes.options });
          if (macRes?.noLocalKey) return toast('ဤ Mac App တွင် Touch ID Key မချိတ်ဆက်ရသေးပါ — အောက်ပါ Password + PIN ဖြင့် အတည်ပြုပါ', 'info');
          if (macRes?.cancelled) return;
          if (macRes?.error) throw new Error(macRes.error);
          serializedCred = macRes?.credential || null;
        }
        if (!serializedCred) {
          const pk = optRes.options;
          pk.challenge = b64UrlToBuf(pk.challenge);
          if (Array.isArray(pk.allowCredentials)) pk.allowCredentials = pk.allowCredentials.map(c => ({ ...c, id: b64UrlToBuf(c.id) }));
          const cred = await navigator.credentials.get({ publicKey: pk });
          if (!cred) return;
          serializedCred = formatPasskeyCredential(cred, false);
        }
        const res = await apiFetch('/api/auth/step-up', { method: 'POST', body: JSON.stringify({ challengeId: optRes.challengeId, credential: serializedCred }) });
        if (res.stepUpToken && stepUpResolver) {
          const r = stepUpResolver; stepUpResolver = null;
          $('#studio-stepup-dialog').close();
          r(res.stepUpToken);
        }
      } catch (err) { toast(err.name === 'NotAllowedError' ? 'Passkey စစ်ဆေးမှု ပိတ်လိုက်ပါသည် — Password + PIN ဖြင့် အတည်ပြုနိုင်ပါသည်' : (err.message || 'Passkey step-up failed'), 'error'); }
    });
    $('#btn-stepup-password')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/auth/step-up', {
          method: 'POST',
          body: JSON.stringify({ password: $('#stepup-password')?.value || '', passcode: $('#stepup-pin')?.value.trim() || '' })
        });
        if ($('#stepup-password')) $('#stepup-password').value = '';
        if ($('#stepup-pin')) $('#stepup-pin').value = '';
        if (res.stepUpToken && stepUpResolver) {
          const r = stepUpResolver; stepUpResolver = null;
          $('#studio-stepup-dialog').close();
          r(res.stepUpToken);
        }
      } catch (err) { toast(err.message || 'Verification failed', 'error'); }
    });

    // Auto Idle Lock Guard
    const IDLE_KEY = 'htet_studio_idle_mins';
    const idleSel = $('#sec-idle-timeout');
    let idleTimer = 0;
    let idleWarnTimer = 0;
    const resetIdleTimers = () => {
      clearTimeout(idleTimer);
      clearTimeout(idleWarnTimer);
      if (!state.authenticated) return;
      const mins = Number(idleSel?.value || 30);
      if (!mins || mins <= 0) return;
      const totalMs = mins * 60000;
      if (totalMs > 90000) {
        idleWarnTimer = setTimeout(() => {
          if (state.authenticated) toast('⏱️ လှုပ်ရှားမှုမရှိပါက 1 မိနစ်အတွင်း Auto-Lock ချပါမည်', 'info');
        }, totalMs - 60000);
      }
      idleTimer = setTimeout(() => {
        if (state.authenticated) {
          toast('🔒 Idle Timeout ပြည့်သွားသဖြင့် Studio ကို အလိုအလျောက် Lock ချလိုက်ပါပြီ');
          handleLogout();
        }
      }, totalMs);
    };
    if (idleSel) {
      const savedMins = localStorage.getItem(IDLE_KEY);
      if (savedMins !== null) idleSel.value = savedMins;
      idleSel.addEventListener('change', () => {
        try { localStorage.setItem(IDLE_KEY, idleSel.value); } catch {}
        resetIdleTimers();
        toast(idleSel.value === '0' ? 'Idle Lock ပိတ်ထားပါသည်' : `Idle Lock: ${idleSel.value} min သတ်မှတ်ပြီး ✓`, 'ok');
      });
    }
    ['pointerdown', 'keydown', 'scroll'].forEach(ev => window.addEventListener(ev, resetIdleTimers, { passive: true }));
    setInterval(resetIdleTimers, 120000);

    $('#btn-run-self-audit')?.addEventListener('click', runSelfAudit);
    $('#btn-register-passkey')?.addEventListener('click', handleRegisterPasskey);
    $('#btn-refresh-audit')?.addEventListener('click', () => refreshSecurityTab(false));
    $('#btn-refresh-sessions')?.addEventListener('click', () => refreshSecurityTab(false));

    // Intrusion Radar & Push Alerts wiring
    $('#studio-intrusion-pill')?.addEventListener('click', () => {
      switchStudioTab('security');
      setTimeout(() => $('#intrusion-alerts-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    });
    $('#btn-refresh-intrusions')?.addEventListener('click', () => refreshSecurityTab(false));
    $('#btn-ack-intrusions')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/security/alerts/ack', { method: 'POST', body: '{}' });
        toast('ဝင်ရောက်မှုသတိပေးချက်များကို ဖတ်ရှုပြီးအဖြစ် မှတ်သားပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-clear-intrusions')?.addEventListener('click', async () => {
      if (!window.confirm('ဝင်ရောက်မှုသတိပေးချက်မှတ်တမ်းအားလုံးကို ရှင်းလင်းဖျက်ပစ်ရန် သေချာပါသလား?')) return;
      try {
        await apiFetch('/api/admin/security/alerts/ack', { method: 'POST', body: JSON.stringify({ clear: true }) });
        toast('သတိပေးချက်မှတ်တမ်းများကို ရှင်းလင်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-toggle-alert-config')?.addEventListener('click', () => {
      $('#alert-config-panel')?.classList.toggle('hidden');
    });
    $('#btn-save-alert-config')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/security/alert-config', {
          method: 'POST',
          body: JSON.stringify({
            telegramBotToken: $('#alert-tg-token')?.value.trim() || '',
            telegramChatId: $('#alert-tg-chat')?.value.trim() || '',
            webhookUrl: $('#alert-webhook-url')?.value.trim() || '',
            sendTest: true
          })
        });
        if ($('#alert-tg-token')) $('#alert-tg-token').value = '';
        if ($('#alert-webhook-url')) $('#alert-webhook-url').value = '';
        toast('Push Alert ဆက်တင်သိမ်းဆည်းပြီး Test Alert ပို့လိုက်ပါပြီ ✓', 'ok');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-test-alert-config')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/security/alert-config', { method: 'POST', body: JSON.stringify({ testOnly: true, sendTest: true }) });
        toast('Test Alert ပို့လွှတ်ပြီးပါပြီ ✓', 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-clear-alert-config')?.addEventListener('click', async () => {
      if (!window.confirm('Telegram နှင့် Webhook Push Alert ချိတ်ဆက်မှုများကို ဖျက်သိမ်းရန် သေချာပါသလား?')) return;
      try {
        await apiFetch('/api/admin/security/alert-config', { method: 'POST', body: JSON.stringify({ clearTelegram: true, clearWebhook: true }) });
        toast('Push Alert ချိတ်ဆက်မှုများကို ပိတ်သိမ်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });
    setInterval(async () => {
      if (!state.authenticated || document.visibilityState !== 'visible') return;
      try {
        const res = await apiFetch('/api/admin/security/alerts');
        renderIntrusionAlerts(res, null, true);
      } catch {}
    }, 60000);

    // 5-Tier Threat Filters + Duplicate Collapse + Incident Report + Prune Logs
    $('#radar-severity-filters')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-threat-filter]');
      if (!btn) return;
      state.radarFilter = btn.getAttribute('data-threat-filter') || 'all';
      $$('.radar-sev-btn').forEach(b => {
        const on = b === btn;
        b.className = on
          ? 'radar-sev-btn px-2.5 py-1 rounded-lg bg-vermilion text-white font-bold cursor-pointer'
          : 'radar-sev-btn px-2.5 py-1 rounded-lg bg-cream border border-hairline text-charcoal font-semibold cursor-pointer';
      });
      renderIntrusionAlerts(null, null, false);
    });
    $('#radar-collapse-dups')?.addEventListener('change', (e) => {
      state.radarCollapseDups = Boolean(e.target.checked);
      renderIntrusionAlerts(null, null, false);
    });
    $('#btn-export-incident-report')?.addEventListener('click', () => {
      window.open(`${API_BASE}/api/admin/security/incident-report`, '_blank', 'noopener');
    });
    $('#btn-prune-logs')?.addEventListener('click', async () => {
      if (!window.confirm('ရက် ၉၀ ကျော်ဟောင်းနွမ်းပြီးသော Security Audit Log များကို ဖျက်သိမ်းမည်လား?')) return;
      try {
        const r = await apiFetch('/api/admin/security/logs/prune', { method: 'POST', body: JSON.stringify({ retentionDays: 90 }) });
        toast(`🧹 ${r.pruned} ခုသော >90d logs ကို ဖျက်သိမ်းပြီးပါပြီ ✓`, 'ok');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });

    // Global & Foreign Visitor Monitor Controls + Public Pages CMS
    document.querySelectorAll('[data-visitor-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.visitorFilter = btn.getAttribute('data-visitor-filter') || 'all';
        document.querySelectorAll('.vis-filter-btn').forEach(b => {
          const on = b === btn;
          b.className = on
            ? 'vis-filter-btn px-3 py-1 rounded-full bg-vermilion text-white font-bold cursor-pointer'
            : 'vis-filter-btn px-3 py-1 rounded-full bg-cream border border-hairline text-charcoal font-semibold cursor-pointer';
        });
        renderVisitorsFeed();
      });
    });
    $('#ana-visitor-alert-mode')?.addEventListener('change', async (e) => {
      try {
        await apiFetch('/api/admin/security/visitor-alert-mode', {
          method: 'POST',
          body: JSON.stringify({ mode: e.target.value })
        });
        toast(`🌍 Visitor Alert Mode updated: ${e.target.value} ✓`, 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-ana-test-foreign-alert')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/security/visitor-alert-mode', {
          method: 'POST',
          body: JSON.stringify({ sendTest: true })
        });
        toast('🔔 Test Foreign Visitor Alert sent ✓', 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-refresh-visitors')?.addEventListener('click', refreshAnalyticsTab);
    $('#btn-ping-indexnow')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/seo/indexnow', { method: 'POST', body: '{}' });
        toast(`⚡ Search Discovery (IndexNow) pinged ${res.submitted || 0} canonical URLs ✓`, 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });

    // 3-Pillar Monitoring Switcher & Outreach Analytics Events
    $$('.mon-pillar-btn').forEach(btn => {
      btn.addEventListener('click', () => switchMonitoringPillar(btn.getAttribute('data-monitoring-pillar') || 'visitors'));
    });
    $$('[data-jump-monitoring]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-jump-monitoring') || 'visitors';
        switchTab('analytics');
        switchMonitoringPillar(p);
      });
    });
    $('#out-visit-filter')?.addEventListener('change', renderOutreachVisitsFeed);
    $('#btn-refresh-outreach')?.addEventListener('click', refreshOutreachTab);
    $('#out-alert-mode')?.addEventListener('change', async (e) => {
      try {
        await apiFetch('/api/admin/outreach/alert-mode', { method: 'POST', body: JSON.stringify({ mode: e.target.value }) });
        toast(`📨 Outreach Alert Mode: ${e.target.value} ✓`, 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-outreach-test-alert')?.addEventListener('click', async () => {
      try {
        const camp = $('#out-camp-name')?.value.trim() || 'Fellowship Application';
        const src = $('#out-utm-source')?.value || 'Email Outreach';
        const pg = ($('#out-target-path')?.selectedOptions?.[0]?.textContent || 'About').split('(')[0].replace(/^[^\w]+/, '').trim() || 'About';
        await apiFetch('/api/admin/outreach/alert-mode', {
          method: 'POST',
          body: JSON.stringify({ sendTest: true, campaignName: camp, page: pg, source: src, country: 'JP', countryName: 'Japan' })
        });
        toast('📨 Test Outreach Notification sent to Telegram ✓', 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-create-outreach-link')?.addEventListener('click', async () => {
      const campaignName = $('#out-camp-name')?.value.trim() || '';
      if (!campaignName) return toast('Campaign Name ထည့်သွင်းပါ (ဥပမာ Fellowship Application)', 'error');
      try {
        const res = await apiFetch('/api/admin/outreach/campaign', {
          method: 'POST',
          body: JSON.stringify({
            campaignName,
            category: $('#out-category')?.value || 'fellowship',
            targetPath: $('#out-target-path')?.value || '/about.html',
            utmSource: $('#out-utm-source')?.value || 'Email Outreach',
            recipient: $('#out-recipient')?.value.trim() || '',
            slug: $('#out-slug')?.value.trim() || '',
            notify: Boolean($('#out-notify-chk')?.checked)
          })
        });
        $('#out-generated-box')?.classList.remove('hidden');
        if ($('#out-generated-utm')) $('#out-generated-utm').value = res.utmUrl || '';
        if ($('#out-generated-short')) $('#out-generated-short').value = res.shortUrl || '';
        toast('✓ Outreach Campaign Link ဖန်တီးပြီး D1 ထဲ သိမ်းဆည်းပြီးပါပြီ!', 'ok');
        await refreshOutreachTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-copy-out-utm')?.addEventListener('click', () => copyText($('#out-generated-utm')?.value || '', 'Full UTM Link copied ✓'));
    $('#btn-copy-out-short')?.addEventListener('click', () => copyText($('#out-generated-short')?.value || '', 'Short Outreach Link copied ✓'));
    $('#page-cms-slug')?.addEventListener('change', (e) => populatePageCmsForm(e.target.value));
    $('#btn-save-page-cms')?.addEventListener('click', saveCurrentPageCms);
    $('#btn-refresh-pages-cms')?.addEventListener('click', refreshPagesAndInbox);

    // Christmas Pocket Money Admin Actions
    $('#btn-xmas-refresh')?.addEventListener('click', refreshChristmasAdmin);
    $('#btn-xmas-save-cfg')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/christmas/config', {
          method: 'POST',
          body: JSON.stringify({
            isOpen: Boolean($('#xmas-cfg-open')?.checked),
            maxClaims: Number($('#xmas-cfg-max')?.value || 0),
            inviteCode: ($('#xmas-cfg-invite')?.value || '').trim() || undefined
          })
        });
        if ($('#xmas-cfg-invite')) $('#xmas-cfg-invite').value = '';
        toast('🎄 Christmas settings saved ✓', 'ok');
        await refreshChristmasAdmin();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-xmas-clear-invite')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/christmas/config', {
          method: 'POST',
          body: JSON.stringify({ clearInviteCode: true })
        });
        toast('Invite lock cleared ✓', 'ok');
        await refreshChristmasAdmin();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-xmas-export-csv')?.addEventListener('click', () => {
      const claims = Array.isArray(state.christmasClaims) ? state.christmasClaims : [];
      if (!claims.length) { toast('No claims to export yet', 'info'); return; }
      const headers = ['ClaimCode', 'Status', 'Name', 'Gender', 'PayType', 'PayAccount', 'HolderName', 'Note', 'Country', 'CreatedMMT'];
      const rows = claims.map(c => [
        csvSafeCell(c.claim_code),
        csvSafeCell(c.status),
        csvSafeCell(c.recipient_name),
        csvSafeCell(c.gender === 'other' && c.gender_custom ? c.gender_custom : c.gender),
        csvSafeCell(c.pay_type === 'other' && c.pay_type_custom ? c.pay_type_custom : c.pay_type),
        csvSafeCell(c.pay_account),
        csvSafeCell(c.pay_account_name),
        csvSafeCell(c.note),
        csvSafeCell(c.country),
        csvSafeCell(c.created_at ? new Date(Number(c.created_at)).toISOString() : '')
      ].join(','));
      const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `htet-christmas-claims-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(u);
    });
    $('#btn-xmas-purge-all')?.addEventListener('click', async () => {
      if (!window.confirm('ခရစ်စမတ်မုန့်ဖိုး ယာယီစာရင်းများ အားလုံးကို အပြီးတိုင် ဖျက်သိမ်းမည်လား?')) return;
      try {
        await apiFetch('/api/admin/christmas/purge', {
          method: 'POST',
          body: JSON.stringify({ confirm: 'PURGE_ALL_CHRISTMAS_CLAIMS' })
        });
        toast('🧹 Temporary Christmas claims purged ✓', 'ok');
        await refreshChristmasAdmin();
      } catch (err) { toast(err.message, 'error'); }
    });

    // Telegram Bot Admin Dashboard Controls
    $('#btn-tg-refresh-status')?.addEventListener('click', refreshTelegramTab);
    $('#btn-tg-save-config')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/telegram/config', {
          method: 'POST',
          body: JSON.stringify({
            botToken: $('#tg-bot-token-input')?.value.trim() || '',
            botUsername: $('#tg-bot-username-input')?.value.trim() || 'HtetOfficialBot',
            adminIds: $('#tg-admin-ids-input')?.value.trim() || '',
            retentionDays: Number($('#tg-retention-days-input')?.value || 90),
            aiEnabled: Boolean($('#tg-ai-enabled-chk')?.checked)
          })
        });
        if ($('#tg-bot-token-input')) $('#tg-bot-token-input').value = '';
        toast('💾 Saved Telegram Bot settings ✓', 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-provision-webhook')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/telegram/webhook', { method: 'POST', body: '{}' });
        toast(`⚡ Webhook + Commands + Mini App Menu activated at ${res.webhookUrl} ✓`, 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-rotate-secrets')?.addEventListener('click', async () => {
      if (!window.confirm('Rotate Webhook Secret & CMS HMAC Signing Key now?')) return;
      try {
        await apiFetch('/api/admin/telegram/rotate-secrets', { method: 'POST', body: '{}' });
        toast('🔄 Rotated Webhook Secret & HMAC Key ✓', 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-issue-opt')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/telegram/opt-key', { method: 'POST', body: JSON.stringify({ ttlMinutes: 60 }) });
        const box = $('#tg-opt-key-output');
        if (box) {
          box.classList.remove('hidden');
          box.innerHTML = `<div>🔑 <b>1-Hour OPT Key:</b> <span class="select-all text-vermilion font-bold">${escapeHtml(res.optKey)}</span></div><div class="text-[11px] text-muted">Telegram Bot တွင် <code>/adminauth ${escapeHtml(res.optKey)}</code> ဟု ပို့ပြီး Admin Bot ကို ဖွင့်ပါ (၁ ကြိမ်သာ အသုံးပြုနိုင်သည်)။</div>`;
        }
        toast('🔑 Generated single-use Bot Admin OPT Key ✓', 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-revoke-admin')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/telegram/opt-key', { method: 'POST', body: JSON.stringify({ revokeAll: true }) });
        toast('🔒 Locked all Telegram Bot Admin sessions ✓', 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-gen-totp')?.addEventListener('click', async () => {
      if (!window.confirm('Generate a new TOTP Authenticator Secret for Bot Admin? Existing TOTP codes will stop working.')) return;
      try {
        const res = await apiFetch('/api/admin/telegram/totp', { method: 'POST', body: JSON.stringify({ generate: true }) });
        const box = $('#tg-opt-key-output');
        if (box) {
          box.classList.remove('hidden');
          box.innerHTML = `<div>📱 <b>TOTP Secret (Base32):</b> <span class="select-all text-vermilion font-bold">${escapeHtml(res.secret)}</span></div><div class="text-[10px] break-all text-muted">URI: ${escapeHtml(res.otpauthUrl)}</div>`;
        }
        toast('📱 Generated TOTP 2FA Secret ✓', 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-tg-send-broadcast')?.addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/telegram/broadcast', {
          method: 'POST',
          body: JSON.stringify({
            topic: $('#tg-broadcast-topic')?.value || 'All',
            articleId: $('#tg-broadcast-article')?.value || '',
            message: $('#tg-broadcast-msg')?.value.trim() || ''
          })
        });
        toast(`🚀 Delivered broadcast to ${res.delivered}/${res.targeted} subscribers ✓`, 'ok');
        await refreshTelegramTab();
      } catch (err) { toast(err.message, 'error'); }
    });

    // Recovery Code Login & Emergency Lockdown Deactivate on Lock Gate
    $('#btn-toggle-recovery-login')?.addEventListener('click', () => {
      $('#recovery-login-box')?.classList.toggle('hidden');
    });
    $('#btn-submit-recovery-login')?.addEventListener('click', async () => {
      const code = ($('#recovery-code-input')?.value || '').trim();
      if (!code) return toast('Recovery code ရေးထည့်ပါ', 'error');
      try {
        if (state.lockdownActive) {
          const password = $('#recovery-lockdown-pw')?.value || '';
          const res = await apiFetch('/api/auth/lockdown/deactivate', { method: 'POST', body: JSON.stringify({ recoveryCode: code, password }) });
          state.authenticated = true;
          state.lockdownActive = false;
          $('#lockdown-auth-banner')?.classList.add('hidden');
          state.method = res.method || 'recovery-override';
          toast('🔓 Emergency Lockdown ဖြုတ်ချပြီး ဝင်ရောက်ပြီးပါပြီ ✓', 'ok');
        } else {
          const res = await apiFetch('/api/auth/recovery-login', { method: 'POST', body: JSON.stringify({ recoveryCode: code }) });
          state.authenticated = true;
          state.method = res.method || 'recovery-code';
          toast('🔑 Recovery Code ဖြင့် ဝင်ရောက်ပြီးပါပြီ ✓', 'ok');
        }
        if ($('#recovery-code-input')) $('#recovery-code-input').value = '';
        if ($('#recovery-lockdown-pw')) $('#recovery-lockdown-pw').value = '';
        renderAuthState();
        await loadWorkspaceData();
      } catch (err) { showAuthError(err.message); }
    });

    // Emergency Lockdown Activate + Passkey-Only Mode + Recovery Codes
    $('#btn-activate-lockdown')?.addEventListener('click', async () => {
      if (!window.confirm('🚨 Emergency Security Lockdown ကို စတင်မည်လား? Active Sessions နှင့် Preview Links အားလုံး ချက်ချင်းပိတ်သွားပြီး Public Website ကို Read-Only ထားရှိပါမည်။')) return;
      try {
        const reason = ($('#lockdown-reason-input')?.value || '').trim();
        await apiFetch('/api/admin/security/lockdown/activate', { method: 'POST', body: JSON.stringify({ reason }) });
        state.authenticated = false;
        state.lockdownActive = true;
        renderAuthState();
        await checkSession();
        toast('🚨 Emergency Security Lockdown Activated', 'error');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#chk-passkey-only')?.addEventListener('change', async (e) => {
      const on = Boolean(e.target.checked);
      try {
        await apiFetch('/api/admin/security/auth-policy', { method: 'POST', body: JSON.stringify({ passkeyOnly: on }) });
        toast(on ? 'Passkey-only Mode ဖွင့်ပြီးပါပြီ ✓' : 'Passkey-only Mode ပိတ်ပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab(false);
      } catch (err) {
        e.target.checked = !on;
        toast(err.message, 'error');
      }
    });
    $('#btn-gen-recovery-codes')?.addEventListener('click', async () => {
      if (!window.confirm('Offline Recovery Code အသစ် ၁၀ ခု ထုတ်ယူပါက ယခင် Code အဟောင်းများ ပျက်ပြယ်သွားပါမည်။ ဆက်လက်လုပ်ဆောင်မည်လား?')) return;
      try {
        const res = await apiFetch('/api/admin/security/recovery-codes', { method: 'POST', body: '{}' });
        state.lastRecoveryCodes = res.codes || [];
        const grid = $('#recovery-codes-grid');
        if (grid) grid.innerHTML = state.lastRecoveryCodes.map(c => `<div class="p-2 rounded-lg bg-card border border-hairline text-center">${escapeHtml(c)}</div>`).join('');
        openDialog('studio-recovery-dialog');
        await refreshSecurityTab(false);
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-copy-recovery-codes')?.addEventListener('click', () => {
      navigator.clipboard?.writeText((state.lastRecoveryCodes || []).join('\n')).catch(() => {});
      toast('Recovery codes copied ✓', 'ok');
    });
    $('#btn-download-recovery-codes')?.addEventListener('click', () => {
      const txt = `HTET STUDIO ONE-TIME RECOVERY CODES (${new Date().toISOString()})\nKeep offline in a secure place:\n\n${(state.lastRecoveryCodes || []).join('\n')}\n`;
      window.HtetStudioExport.downloadBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `htet-studio-recovery-codes-${new Date().toISOString().slice(0, 10)}.txt`);
    });

    // Zero-Knowledge Private Research Vault Controller
    const lockVaultNow = (silent = false) => {
      clearTimeout(state.vaultAutoLockTimer);
      state.vaultPassphrase = '';
      if ($('#vault-passphrase-input')) $('#vault-passphrase-input').value = '';
      if ($('#vault-entry-secret')) $('#vault-entry-secret').value = '';
      if ($('#vault-items-list')) $('#vault-items-list').innerHTML = '';
      $('#vault-unlocked-area')?.classList.add('hidden');
      $('#vault-lock-screen')?.classList.remove('hidden');
      if (!silent) toast('🔒 Private Research Vault locked cleanly', 'info');
    };
    const bumpVaultAutoLock = () => {
      clearTimeout(state.vaultAutoLockTimer);
      if (!state.vaultPassphrase) return;
      const mins = Math.max(1, Number($('#vault-autolock-mins')?.value || 5));
      state.vaultAutoLockTimer = setTimeout(() => {
        if (state.vaultPassphrase) {
          lockVaultNow(true);
          toast('⏱️ Vault Auto-Lock ပြည့်သွားသဖြင့် Lock ချလိုက်ပါပြီ', 'info');
        }
      }, mins * 60000);
    };
    const refreshVaultList = async () => {
      if (!state.vaultPassphrase) return;
      const listEl = $('#vault-items-list');
      try {
        const res = await apiFetch('/api/admin/vault');
        state.vaultItems = res.items || [];
        if ($('#vault-count')) $('#vault-count').textContent = String(state.vaultItems.length);
        if (!state.vaultItems.length) {
          listEl.innerHTML = '<p class="text-xs text-muted italic">Vault ထဲတွင် Encrypted စာမူ မရှိသေးပါ။</p>';
          return;
        }
        listEl.innerHTML = '';
        for (const row of state.vaultItems) {
          const card = document.createElement('div');
          card.className = 'p-3 rounded-2xl border border-hairline bg-cream space-y-2';
          let decryptedText = '';
          let decryptErr = false;
          try {
            const plainObj = await window.HtetVault.decryptJsonRecord(row, state.vaultPassphrase);
            decryptedText = plainObj?.body || '';
          } catch { decryptErr = true; }
          card.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <div>
                <span class="font-bold text-charcoal">${escapeHtml(row.label || 'Record')}</span>
                <span class="ml-1.5 px-1.5 py-0.5 rounded bg-card border border-hairline font-mono text-[10px] text-vermilion">${escapeHtml(row.category || 'research')}</span>
              </div>
              <div class="flex items-center gap-1.5">
                ${row.attachment_key ? `<button type="button" class="vault-dl-btn px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 text-[10px] font-bold cursor-pointer">🔓 Decrypt File (${escapeHtml(row.attachment_name || 'file')})</button>` : ''}
                <button type="button" class="vault-del-btn px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 text-[10px] font-bold cursor-pointer">Delete</button>
              </div>
            </div>
            <div class="p-2.5 rounded-xl bg-card border border-hairline whitespace-pre-wrap text-[11px] ${decryptErr ? 'text-rose-600 italic' : 'text-charcoal'}">${decryptErr ? '🔐 Different Passphrase (Cannot decrypt with current key)' : escapeHtml(decryptedText)}</div>
            <div class="text-[10px] text-muted font-mono">Updated ${new Date(row.updated_at || row.created_at).toLocaleString()}</div>`;
          card.querySelector('.vault-dl-btn')?.addEventListener('click', async () => {
            try {
              const r = await fetch(`${API_BASE}/api/admin/vault/blob/${encodeURIComponent(row.attachment_key)}`, { credentials: 'include', headers: { 'X-Requested-With': 'HtetStudio' } });
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              const buf = await r.arrayBuffer();
              const plainBuf = await window.HtetVault.decryptFileBinary(buf, state.vaultPassphrase);
              window.HtetStudioExport.downloadBlob(new Blob([plainBuf]), row.attachment_name || 'vault-decrypted.bin');
              bumpVaultAutoLock();
            } catch (err) { toast(err.message, 'error'); }
          });
          card.querySelector('.vault-del-btn')?.addEventListener('click', async () => {
            if (!window.confirm(`Vault entry "${row.label}" ကို ဖျက်ရန် သေချာပါသလား?`)) return;
            await apiFetch(`/api/admin/vault/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
            toast('Encrypted entry deleted ✓', 'ok');
            await refreshVaultList();
          });
          listEl.appendChild(card);
        }
        bumpVaultAutoLock();
      } catch (err) {
        listEl.innerHTML = `<p class="text-xs text-rose-600">${escapeHtml(err.message)}</p>`;
      }
    };
    $('#btn-unlock-vault')?.addEventListener('click', async () => {
      const pw = ($('#vault-passphrase-input')?.value || '').trim();
      if (pw.length < 8) return toast('Vault passphrase သည် အနည်းဆုံး ၈ လုံး ရှိရပါမည်', 'error');
      state.vaultPassphrase = pw;
      $('#vault-lock-screen')?.classList.add('hidden');
      $('#vault-unlocked-area')?.classList.remove('hidden');
      await refreshVaultList();
    });
    $('#btn-lock-vault')?.addEventListener('click', () => lockVaultNow(false));
    $('#btn-refresh-vault')?.addEventListener('click', refreshVaultList);
    $('#vault-attachment-file')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if ($('#vault-attachment-label')) $('#vault-attachment-label').textContent = f ? `🔐 ${f.name} (Will encrypt client-side)` : 'Attach Encrypted File (PDF/DOCX/IMG, max 50MB)';
    });
    $('#btn-save-vault-entry')?.addEventListener('click', async () => {
      if (!state.vaultPassphrase) return toast('Unlock Vault first', 'error');
      const label = ($('#vault-entry-label')?.value || '').trim() || `Research Note ${new Date().toISOString().slice(0, 10)}`;
      const category = $('#vault-entry-cat')?.value || 'research';
      const secretBody = ($('#vault-entry-secret')?.value || '').trim();
      const attFile = $('#vault-attachment-file')?.files?.[0];
      if (!secretBody && !attFile) return toast('Enter encrypted text or choose a file attachment', 'error');
      try {
        let attachment_key = null, attachment_name = null, attachment_size = 0;
        if (attFile) {
          toast(`Encrypting ${attFile.name} locally (AES-256-GCM)...`, 'info');
          const encBytes = await window.HtetVault.encryptFileBinary(attFile, state.vaultPassphrase);
          const up = await apiFetch('/api/admin/vault/blob', {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: encBytes
          });
          attachment_key = up.key;
          attachment_name = attFile.name;
          attachment_size = attFile.size;
        }
        const encRec = await window.HtetVault.encryptJsonRecord({ body: secretBody, savedAt: Date.now() }, state.vaultPassphrase);
        await apiFetch('/api/admin/vault', {
          method: 'POST',
          body: JSON.stringify({ label, category, ...encRec, attachment_key, attachment_name, attachment_size })
        });
        if ($('#vault-entry-label')) $('#vault-entry-label').value = '';
        if ($('#vault-entry-secret')) $('#vault-entry-secret').value = '';
        if ($('#vault-attachment-file')) $('#vault-attachment-file').value = '';
        if ($('#vault-attachment-label')) $('#vault-attachment-label').textContent = 'Attach Encrypted File (PDF/DOCX/IMG, max 50MB)';
        toast('🔐 Encrypted locally & saved cleanly ✓', 'ok');
        await refreshVaultList();
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#btn-export-vault-offline')?.addEventListener('click', () => {
      const pkg = window.HtetVault.buildOfflineVaultArchive(state.vaultItems || []);
      window.HtetStudioExport.downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }), `htet-research-vault-${new Date().toISOString().slice(0, 10)}.htetvault`);
      toast('⬇️ Offline Encrypted .htetvault archive exported ✓', 'ok');
    });
    const revokeAllOtherSessions = async () => {
      try {
        await apiFetch('/api/admin/security/revoke-sessions', { method: 'POST', body: '{}' });
        toast('အခြား Session များအားလုံးကို ပိတ်သိမ်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab();
      } catch (err) { toast(err.message, 'error'); }
    };
    $('#btn-revoke-sessions')?.addEventListener('click', revokeAllOtherSessions);
    $('#btn-revoke-sessions-top')?.addEventListener('click', revokeAllOtherSessions);
    $('#change-credentials-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/security/credentials', {
          method: 'POST',
          body: JSON.stringify({ currentPassword: $('#sec-current-pw').value, newPassword: $('#sec-new-pw').value, newPasscode: $('#sec-new-pin').value.trim() })
        });
        $('#sec-current-pw').value = ''; $('#sec-new-pw').value = ''; $('#sec-new-pin').value = '';
        toast('Master Password / PIN အသစ်သိမ်းဆည်းပြီးပါပြီ ✓', 'ok');
        await refreshSecurityTab();
      } catch (err) { toast(err.message, 'error'); }
    });

    localController = window.HtetStudioLocal?.buildStudioLocalController({
      collectPayload,
      loadItemIntoComposer,
      activeEditor,
      insertHtmlAtCursor,
      toast,
      getAllCloudItems: () => state.allItems || [],
      getKind: () => state.kind,
      switchStudioTab,
      runExtractMetadataFromManuscript,
      syncHeadingIdsInEditor,
      updateStickyHeaderTitle,
      updateWordStats,
      scheduleDraftSave
    });

    $('#article-audio-upload-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const upRes = await uploadFileToR2(file, 'audio', !!$('#compose-media-private')?.checked);
        const url = typeof upRes === 'string' ? upRes : (upRes?.url || '');
        if (url && $('#field-audio-url')) {
          $('#field-audio-url').value = url;
          if ($('#compose-audio-preview')) $('#compose-audio-preview').src = url;
          $('#compose-audio-preview-wrap')?.classList.remove('hidden');
          scheduleDraftSave();
          toast('🎧 Audio file attached to article ✓', 'ok');
        }
      } catch (err) { toast(err.message, 'error'); }
      e.target.value = '';
    });

    // Liquid-Glass UI Controls: Christmas Frost Toggle, Compact Toolbar, Resizable Sidebar & Floating Dock
    try {
      const savedXmas = localStorage.getItem('htet_studio_christmas_v1');
      if (savedXmas === '0') {
        document.body.classList.remove('studio-christmas');
        $('#studio-christmas-toggle')?.setAttribute('aria-pressed', 'false');
      }
      $('#studio-christmas-toggle')?.addEventListener('click', () => {
        const on = document.body.classList.toggle('studio-christmas');
        $('#studio-christmas-toggle')?.setAttribute('aria-pressed', on ? 'true' : 'false');
        if ($('#studio-holiday-pill')) $('#studio-holiday-pill').textContent = on ? '❄️ Rose Edition' : '✨ Rose Glass';
        try { localStorage.setItem('htet_studio_christmas_v1', on ? '1' : '0'); } catch {}
      });

      const applyCompactToolbar = (compact) => {
        document.body.classList.toggle('studio-toolbar-compact', compact);
        $('#btn-tb-compact-toggle')?.setAttribute('aria-pressed', compact ? 'true' : 'false');
      };
      if (localStorage.getItem('htet_studio_compact_tb_v1') === '1') applyCompactToolbar(true);
      $('#btn-tb-compact-toggle')?.addEventListener('click', () => {
        const next = !document.body.classList.contains('studio-toolbar-compact');
        applyCompactToolbar(next);
        try { localStorage.setItem('htet_studio_compact_tb_v1', next ? '1' : '0'); } catch {}
      });

      const applySidebarSize = (sizeStr) => {
        const grid = $('#compose-grid');
        if (!grid) return;
        grid.setAttribute('data-sidebar-width', sizeStr);
        $$('.sidebar-size-btn').forEach(b => {
          const on = b.getAttribute('data-sidebar-size') === sizeStr;
          b.className = on
            ? 'sidebar-size-btn px-2 py-0.5 rounded-full bg-vermilion text-white font-bold cursor-pointer'
            : 'sidebar-size-btn px-2 py-0.5 rounded-full text-muted hover:text-charcoal font-semibold cursor-pointer';
        });
      };
      const savedSb = localStorage.getItem('htet_studio_sidebar_w_v1');
      if (savedSb && ['25', '33', '42', '0'].includes(savedSb)) applySidebarSize(savedSb);
      $$('.sidebar-size-btn').forEach(b => b.addEventListener('click', () => {
        const sz = b.getAttribute('data-sidebar-size') || '33';
        applySidebarSize(sz);
        try { localStorage.setItem('htet_studio_sidebar_w_v1', sz); } catch {}
      }));

      $('#studio-focus-exit-pill')?.addEventListener('click', () => toggleFocusMode(false));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && state.focusMode && !document.querySelector('dialog[open]')) {
          toggleFocusMode(false);
        }
      });

      $('#studio-floating-dock')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-float-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-float-act');
        if (act === 'save') publishCurrentItem();
        else if (act === 'ai') $('#btn-compose-ai-audit')?.click();
        else if (act === 'translate') $('#btn-compose-translate')?.click();
        else if (act === 'voice') switchStudioTab('voice');
        else if (act === 'styles') $('#tb-styles-btn')?.click();
        else if (act === 'focus') toggleFocusMode();
        else if (act === 'sidebar') {
          const cur = $('#compose-grid')?.getAttribute('data-sidebar-width') || '33';
          const cycle = { '33': '25', '25': '0', '0': '33', '42': '33' };
          const next = cycle[cur] || '33';
          applySidebarSize(next);
          try { localStorage.setItem('htet_studio_sidebar_w_v1', next); } catch {}
        }
      });
    } catch {}

    voiceController = window.HtetStudioVoice?.buildVoiceAndHubController({
      collectPayload,
      activeEditor,
      insertHtmlAtCursor,
      toast,
      switchStudioTab,
      scheduleDraftSave,
      uploadFileToR2
    });

    const coverDesignController = window.HtetStudioCover?.buildController({
      toast,
      switchStudioTab,
      scheduleDraftSave,
      uploadFileToR2
    });
    $('#btn-open-cover-designer')?.addEventListener('click', () => {
      switchStudioTab('design');
      coverDesignController?.refreshFromArticle?.();
    });

    /* ======================================================================
     * Studio Pro Writing Upgrade: Recovery, Typewriter, Goal, Slash Menu,
     * Floating Selection Bubble, ⌘K Command Palette & Native macOS Bridge
     * ====================================================================== */
    try {
      // 1. Emergency Snapshot Recovery Banner
      const recRaw = localStorage.getItem(EMERGENCY_RECOVERY_KEY);
      if (recRaw) {
        const rec = JSON.parse(recRaw);
        const recTitle = rec?.payload?.title_mm || rec?.payload?.title_en || 'Untitled Draft';
        const ageMins = Math.max(1, Math.round((Date.now() - (rec?.savedAt || Date.now())) / 60000));
        if (rec?.payload && (recTitle !== 'Untitled Draft' || (rec.payload.content_mm || '').length > 30 || (rec.payload.content_en || '').length > 30)) {
          const metaEl = $('#studio-recovery-meta');
          if (metaEl) metaEl.textContent = `"${recTitle.slice(0, 40)}" (${ageMins} min ago)`;
          $('#studio-recovery-banner')?.classList.remove('hidden');
        }
      }
      $('#btn-restore-recovery')?.addEventListener('click', () => {
        try {
          const rec = JSON.parse(localStorage.getItem(EMERGENCY_RECOVERY_KEY) || 'null');
          if (!rec?.payload) return;
          const p = rec.payload;
          if (rec.writingMode && $('#compose-writing-mode')) { $('#compose-writing-mode').value = rec.writingMode; applyWritingMode(rec.writingMode); }
          if (rec.editingId) state.editingId = rec.editingId;
          $('#field-title-mm').value = p.title_mm || '';
          $('#field-title-en').value = p.title_en || '';
          $('#field-excerpt-mm').value = p.excerpt_mm || '';
          $('#field-excerpt-en').value = p.excerpt_en || '';
          if ($('#field-references') && Array.isArray(p.references)) $('#field-references').value = p.references.join('\n');
          $('#editor-mm').innerHTML = p.content_mm || '';
          $('#editor-en').innerHTML = p.content_en || '';
          renderStudioReferencesList();
          updateStickyHeaderTitle();
          updateWordStats();
          $('#studio-recovery-banner')?.classList.add('hidden');
          toast('Emergency Draft Snapshot ကို အပြည့်အစုံ ပြန်ယူပြီးပါပြီ ✓', 'ok');
        } catch {}
      });
      $('#btn-dismiss-recovery')?.addEventListener('click', () => {
        try { localStorage.removeItem(EMERGENCY_RECOVERY_KEY); } catch {}
        $('#studio-recovery-banner')?.classList.add('hidden');
      });

      // 2. Writing Goal Tracker
      updateWritingGoalUi();
      $('#btn-writing-goal')?.addEventListener('click', () => {
        const val = window.prompt('ဤစာမူအတွက် Word Count Target (စာလုံးအရေအတွက် ပန်းတိုင်) သတ်မှတ်ပါ:', String(writingGoalTarget));
        if (!val) return;
        const n = Math.max(100, Math.min(100000, parseInt(val.replace(/[^0-9]/g, ''), 10) || 1500));
        writingGoalTarget = n;
        try { localStorage.setItem('htet_studio_word_goal_v1', String(n)); } catch {}
        updateWritingGoalUi();
        toast(`🎯 Writing Goal: ${n.toLocaleString()} words သတ်မှတ်ပြီးပါပြီ`, 'ok');
      });

      // 3. Typewriter Active-Paragraph Focus Mode
      const refreshActiveParagraphHighlight = () => {
        if (!document.body.classList.contains('studio-typewriter-active')) return;
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const ed = activeEditor();
        if (!ed) return;
        ed.querySelectorAll('.studio-active-block').forEach(el => el.classList.remove('studio-active-block'));
        const blk = getBlockAncestor(sel.anchorNode, ed);
        if (blk && blk !== ed) blk.classList.add('studio-active-block');
      };
      const setTypewriterFocus = (on) => {
        document.body.classList.toggle('studio-typewriter-active', !!on);
        $('#btn-typewriter-focus')?.setAttribute('aria-pressed', on ? 'true' : 'false');
        $('#btn-typewriter-focus')?.classList.toggle('border-vermilion', !!on);
        $('#btn-typewriter-focus')?.classList.toggle('text-vermilion', !!on);
        try { localStorage.setItem('htet_studio_typewriter_v1', on ? '1' : '0'); } catch {}
        if (on) refreshActiveParagraphHighlight();
      };
      if (localStorage.getItem('htet_studio_typewriter_v1') === '1') setTypewriterFocus(true);
      $('#btn-typewriter-focus')?.addEventListener('click', () => setTypewriterFocus(!document.body.classList.contains('studio-typewriter-active')));
      document.addEventListener('selectionchange', refreshActiveParagraphHighlight);

      // 4. Floating Selection Bubble Formatting Toolbar
      const selBubble = $('#studio-selection-bubble');
      const updateSelectionBubble = () => {
        if (!selBubble) return;
        const sel = window.getSelection();
        const edMm = $('#editor-mm'), edEn = $('#editor-en');
        if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) {
          selBubble.classList.add('hidden');
          return;
        }
        const range = sel.getRangeAt(0);
        const insideEditor = (edMm && edMm.contains(range.commonAncestorContainer)) || (edEn && edEn.contains(range.commonAncestorContainer));
        if (!insideEditor) { selBubble.classList.add('hidden'); return; }
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) { selBubble.classList.add('hidden'); return; }
        selBubble.classList.remove('hidden');
        const bw = selBubble.offsetWidth || 260;
        const left = Math.max(12, Math.min(window.innerWidth - bw - 12, rect.left + rect.width / 2 - bw / 2));
        const top = Math.max(58, rect.top - 44);
        selBubble.style.left = `${Math.round(left)}px`;
        selBubble.style.top = `${Math.round(top)}px`;
      };
      document.addEventListener('mouseup', () => setTimeout(updateSelectionBubble, 15));
      document.addEventListener('keyup', (e) => {
        if (e.shiftKey || e.key.startsWith('Arrow')) setTimeout(updateSelectionBubble, 15);
      });
      selBubble?.addEventListener('mousedown', (e) => e.preventDefault());
      selBubble?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bubble-cmd]');
        if (!btn) return;
        const cmd = btn.getAttribute('data-bubble-cmd');
        if (cmd === 'bold' || cmd === 'italic' || cmd === 'underline') execFormat(cmd);
        else if (cmd === 'highlight') execFormat('hiliteColor', '#FEF08A');
        else if (cmd === 'link') {
          const url = window.prompt('URL Link ထည့်ပါ:', 'https://');
          if (url && /^https?:\/\//i.test(url)) execFormat('createLink', url);
        } else if (cmd === 'cite') $('#tb-cite-btn')?.click();
        else if (cmd === 'translate') $('#btn-compose-translate')?.click();
        selBubble.classList.add('hidden');
      });

      // 5. '/' Slash Command Block Menu
      const slashMenu = $('#studio-slash-menu');
      const slashItemsEl = $('#studio-slash-items');
      const slashFilterBadge = $('#studio-slash-filter');
      const SLASH_ACTIONS = [
        { id: 'h2', icon: 'H2', label: 'Section Heading (H2)', hint: 'အခန်းခေါင်းစဉ်ကြီး', run: () => applyBlockStyle('H2') },
        { id: 'h3', icon: 'H3', label: 'Subsection Heading (H3)', hint: 'ခေါင်းစဉ်ခွဲ', run: () => applyBlockStyle('H3') },
        { id: 'quote', icon: '❝', label: 'Editorial Blockquote', hint: 'ကိုးကားစာပိုဒ်', run: () => applyBlockStyle('BLOCKQUOTE') },
        { id: 'callout', icon: '💡', label: 'Research Callout Box', hint: 'Editorial Info Box', run: () => insertCallout('editorial') },
        { id: 'table', icon: '▦', label: '3×3 Academic Table', hint: 'ဇယား ထည့်ရန်', run: () => $('#tb-insert-table')?.click() },
        { id: 'toc', icon: '📑', label: 'Auto Table of Contents', hint: 'Headings မာတိကာ', run: () => insertTocBlockIntoEditor() },
        { id: 'cite', icon: '[N]', label: 'Inline Citation [N]', hint: 'ကိုးကားချက် ချိတ်ရန်', run: () => $('#tb-cite-btn')?.click() },
        { id: 'fn', icon: '[^]', label: 'Academic Footnote [^]', hint: 'အောက်ခြေမှတ်စု', run: () => insertFootnoteAtCursor('fn') },
        { id: 'hr', icon: '—', label: 'Section Divider Line', hint: 'Horizontal Rule', run: () => execFormat('insertHorizontalRule') },
        { id: 'bib', icon: '📚', label: 'Generate Bibliography', hint: 'References Section', run: () => $('#btn-generate-bib')?.click() },
        { id: 'ai', icon: '🤖', label: 'AI Auto-Complete & Audit', hint: 'Meta / SEO / Quality', run: () => $('#btn-compose-ai-audit')?.click() },
        { id: 'voice', icon: '🎙️', label: 'Open Female Voice Studio', hint: 'MP3 / WAV Audio', run: () => switchStudioTab('voice') },
        { id: 'focus', icon: '⛶', label: 'Toggle Zen Focus Mode', hint: 'Distraction-Free', run: () => toggleFocusMode() },
        { id: 'typewriter', icon: '✍️', label: 'Toggle Typewriter Dimming', hint: 'Active paragraph highlight', run: () => $('#btn-typewriter-focus')?.click() }
      ];
      let slashState = { open: false, activeIdx: 0, query: '' };
      const closeSlashMenu = () => { slashState.open = false; slashMenu?.classList.add('hidden'); };
      const stripTypedSlashToken = () => {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const node = sel.anchorNode;
        if (node && node.nodeType === 3) {
          const offset = sel.anchorOffset;
          const before = node.textContent.slice(0, offset);
          const m = before.match(/(?:^|\s)(\/[a-z0-9_-]*)$/i);
          if (m) {
            const start = offset - m[1].length;
            const r = document.createRange();
            r.setStart(node, start);
            r.setEnd(node, offset);
            r.deleteContents();
          }
        }
      };
      const renderSlashItems = () => {
        if (!slashItemsEl) return;
        const q = slashState.query.toLowerCase();
        const filtered = SLASH_ACTIONS.filter(a => !q || a.id.includes(q) || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q));
        if (!filtered.length) { closeSlashMenu(); return; }
        slashState.activeIdx = Math.min(slashState.activeIdx, filtered.length - 1);
        if (slashFilterBadge) slashFilterBadge.textContent = `/${slashState.query}`;
        slashItemsEl.innerHTML = filtered.map((a, i) => `
          <button type="button" data-slash-idx="${i}" class="slash-item w-full text-left px-2.5 py-1.5 rounded-xl flex items-center gap-2.5 hover:bg-cream cursor-pointer ${i === slashState.activeIdx ? 'is-active' : ''}">
            <span class="w-7 h-7 rounded-lg bg-cream border border-hairline flex items-center justify-center font-mono text-[11px] font-bold shrink-0">${escapeHtml(a.icon)}</span>
            <div class="min-w-0 flex-1">
              <div class="font-semibold truncate">${escapeHtml(a.label)}</div>
              <div class="text-[10px] text-muted truncate">${escapeHtml(a.hint)}</div>
            </div>
          </button>`).join('');
        slashItemsEl.querySelectorAll('[data-slash-idx]').forEach(btn => {
          btn.addEventListener('mousedown', (e) => e.preventDefault());
          btn.addEventListener('click', () => {
            const act = filtered[Number(btn.getAttribute('data-slash-idx'))];
            closeSlashMenu();
            stripTypedSlashToken();
            act?.run();
          });
        });
      };
      const handleSlashTrigger = () => {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount || !sel.isCollapsed) { closeSlashMenu(); return; }
        const ed = activeEditor();
        if (!ed || !ed.contains(sel.anchorNode)) { closeSlashMenu(); return; }
        const node = sel.anchorNode;
        const textBefore = node.nodeType === 3 ? node.textContent.slice(0, sel.anchorOffset) : '';
        const match = textBefore.match(/(?:^|\s)\/([a-z0-9_-]*)$/i);
        if (!match) { closeSlashMenu(); return; }
        slashState.open = true;
        slashState.query = match[1] || '';
        slashState.activeIdx = 0;
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        slashMenu.classList.remove('hidden');
        slashMenu.style.left = `${Math.max(12, Math.min(window.innerWidth - 300, Math.round(rect.left || 40)))}px`;
        slashMenu.style.top = `${Math.min(window.innerHeight - 280, Math.round((rect.bottom || 200) + 6))}px`;
        renderSlashItems();
      };
      ['#editor-mm', '#editor-en'].forEach(selId => {
        const el = $(selId);
        el?.addEventListener('keyup', (e) => {
          if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key) && slashState.open) return;
          handleSlashTrigger();
        });
        el?.addEventListener('keydown', (e) => {
          if (!slashState.open) return;
          const items = $$('#studio-slash-items .slash-item');
          if (e.key === 'Escape') { e.preventDefault(); closeSlashMenu(); }
          else if (e.key === 'ArrowDown' && items.length) {
            e.preventDefault();
            slashState.activeIdx = (slashState.activeIdx + 1) % items.length;
            items.forEach((b, i) => b.classList.toggle('is-active', i === slashState.activeIdx));
          } else if (e.key === 'ArrowUp' && items.length) {
            e.preventDefault();
            slashState.activeIdx = (slashState.activeIdx - 1 + items.length) % items.length;
            items.forEach((b, i) => b.classList.toggle('is-active', i === slashState.activeIdx));
          } else if (e.key === 'Enter' && items.length) {
            e.preventDefault();
            items[slashState.activeIdx]?.click();
          }
        });
      });

      // 6. ⌘K / Ctrl+K Spotlight Command Palette
      const cmdDlg = $('#studio-cmd-dialog');
      const cmdInput = $('#studio-cmd-search');
      const cmdResults = $('#studio-cmd-results');
      const COMMANDS = [
        { group: 'Write', label: 'New Blank Draft', hint: 'Clear canvas & start fresh', run: () => resetComposer() },
        { group: 'Write', label: 'Save / Publish Item', hint: 'Save or publish current article (⌘S)', run: () => publishCurrentItem() },
        { group: 'Write', label: 'Sync Cloud Draft Now', hint: 'Cross-device backup', run: () => $('#btn-save-cloud-draft')?.click() },
        { group: 'Write', label: 'Import .DOCX / .MD / .TXT', hint: 'Open manuscript file picker (⌘O)', run: () => $('#import-md-input')?.click() },
        { group: 'Write', label: 'Switch Language: Burmese (MM)', hint: 'Burmese Editor', run: () => switchEditorLang('mm') },
        { group: 'Write', label: 'Switch Language: English (EN)', hint: 'English Editor', run: () => switchEditorLang('en') },
        { group: 'Write', label: 'Switch Language: Bilingual Split', hint: 'MM + EN side-by-side', run: () => switchEditorLang('split') },
        { group: 'Write', label: 'Toggle Zen Focus Mode', hint: 'Hide chrome while writing (⌘⇧F)', run: () => toggleFocusMode() },
        { group: 'Write', label: 'Toggle Typewriter Paragraph Dim', hint: 'Focus active paragraph', run: () => $('#btn-typewriter-focus')?.click() },
        { group: 'Write', label: 'Set Word Count Target', hint: 'Configure writing goal', run: () => $('#btn-writing-goal')?.click() },
        { group: 'Tools', label: 'AI Auto-Complete & Audit', hint: 'Generate missing Meta / SEO / Summary', run: () => $('#btn-compose-ai-audit')?.click() },
        { group: 'Tools', label: 'Bilingual AI Translator', hint: 'Translate MM ↔ EN ↔ SHN', run: () => $('#btn-compose-translate')?.click() },
        { group: 'Tools', label: 'Auto-Extract Metadata & Citations', hint: 'Parse headings, citations & abstract', run: () => $('#btn-extract-manuscript-meta')?.click() },
        { group: 'Tools', label: 'Link Inline Citations [N]', hint: 'Bind bracketed citations to Bibliography', run: () => $('#btn-auto-link-citations')?.click() },
        { group: 'Navigate', label: 'Go to Compose Desk', hint: 'Tab 1 (⌘1)', run: () => switchStudioTab('compose') },
        { group: 'Navigate', label: 'Go to Articles & Posts Library', hint: 'Tab 2 (⌘2)', run: () => switchStudioTab('manage') },
        { group: 'Navigate', label: 'Go to Female Voice & Model Hub', hint: 'Generate MP3 / WAV audio (⌘3)', run: () => switchStudioTab('voice') },
        { group: 'Navigate', label: 'Go to Canva Cover & Graphic Studio', hint: 'Design Covers & Social Cards', run: () => switchStudioTab('design') },
        { group: 'Navigate', label: 'Go to Media Library (R2)', hint: 'Images, PDFs, Audio', run: () => switchStudioTab('media') },
        { group: 'Navigate', label: 'Go to Local AI & Mac Bridge', hint: 'Mac Companion Engine', run: () => switchStudioTab('local') },
        { group: 'Navigate', label: 'Go to Analytics & Outreach', hint: 'Traffic, Country & Campaign stats', run: () => switchStudioTab('analytics') },
        { group: 'Navigate', label: 'Go to Security & Passkeys', hint: 'Intrusion Radar & Backups', run: () => switchStudioTab('security') },
        { group: 'Theme', label: 'Cycle Light / Dark Theme', hint: 'Switch Studio appearance', run: () => $('#studio-theme-cycle-btn')?.click() },
        { group: 'Theme', label: 'Toggle Rose / Christmas UI', hint: 'Winter garland & snowflakes', run: () => $('#studio-christmas-toggle')?.click() }
      ];
      let cmdIdx = 0;
      const renderCommands = () => {
        if (!cmdResults) return;
        const q = (cmdInput?.value || '').trim().toLowerCase();
        const matches = COMMANDS.filter(c => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
        cmdIdx = Math.min(cmdIdx, Math.max(0, matches.length - 1));
        cmdResults.innerHTML = matches.map((c, i) => `
          <button type="button" data-cmd-idx="${i}" class="w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-colors ${i === cmdIdx ? 'bg-vermilion text-white' : 'hover:bg-cream text-charcoal'}">
            <div class="min-w-0">
              <span class="font-bold truncate block">${escapeHtml(c.label)}</span>
              <span class="text-[10px] ${i === cmdIdx ? 'text-white/80' : 'text-muted'} truncate block">${escapeHtml(c.hint)}</span>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${i === cmdIdx ? 'bg-white/20 text-white' : 'bg-cream border border-hairline text-muted'}">${escapeHtml(c.group)}</span>
          </button>`).join('') || '<p class="p-4 text-center text-muted italic">No matching Studio commands found.</p>';
        cmdResults.querySelectorAll('[data-cmd-idx]').forEach(btn => {
          btn.addEventListener('click', () => {
            const picked = matches[Number(btn.getAttribute('data-cmd-idx'))];
            cmdDlg?.close();
            picked?.run();
          });
        });
      };
      const openCmdPalette = () => {
        if (!cmdDlg) return;
        cmdIdx = 0;
        if (cmdInput) cmdInput.value = '';
        renderCommands();
        openDialog('studio-cmd-dialog');
        setTimeout(() => cmdInput?.focus(), 30);
      };
      $('#btn-studio-cmd-palette')?.addEventListener('click', openCmdPalette);
      cmdInput?.addEventListener('input', () => { cmdIdx = 0; renderCommands(); });
      cmdInput?.addEventListener('keydown', (e) => {
        const btns = $$('#studio-cmd-results [data-cmd-idx]');
        if (e.key === 'ArrowDown' && btns.length) {
          e.preventDefault(); cmdIdx = (cmdIdx + 1) % btns.length; renderCommands();
        } else if (e.key === 'ArrowUp' && btns.length) {
          e.preventDefault(); cmdIdx = (cmdIdx - 1 + btns.length) % btns.length; renderCommands();
        } else if (e.key === 'Enter' && btns.length) {
          e.preventDefault(); btns[cmdIdx]?.click();
        }
      });
      document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey) {
          const insideEditor = activeEditor()?.contains(document.activeElement);
          if (!insideEditor || e.altKey) {
            e.preventDefault();
            if (cmdDlg?.open) cmdDlg.close();
            else openCmdPalette();
          }
        }
      });

      // 7. Native macOS App Two-Way Bridge (Htet Studio.app)
      const isMacNativeShell = !!(window.webkit?.messageHandlers?.htetStudioMac || navigator.userAgent.includes('HtetStudioMac'));
      if (isMacNativeShell) {
        const macBadge = $('#studio-mac-app-badge');
        if (macBadge) {
          macBadge.removeAttribute('download');
          macBadge.href = '#';
          macBadge.title = 'Connected to Htet Studio Native macOS App';
          const lbl = $('#studio-mac-app-label');
          if (lbl) lbl.textContent = 'macOS App Live';
          macBadge.classList.add('border-emerald-500/40', 'text-emerald-700', 'dark:text-emerald-300');
          macBadge.addEventListener('click', (e) => { e.preventDefault(); openCmdPalette(); });
        }
        if ($('#studio-cmd-mac-hint')) $('#studio-cmd-mac-hint').textContent = 'Connected to Htet Studio macOS App ✓';
      }
      window.HtetMacBridge = {
        isNativeMac: isMacNativeShell,
        triggerAction: (act) => {
          if (act === 'new_draft') resetComposer();
          else if (act === 'save') publishCurrentItem();
          else if (act === 'sync') $('#btn-save-cloud-draft')?.click();
          else if (act === 'focus') toggleFocusMode();
          else if (act === 'cmd_palette') openCmdPalette();
          else if (act === 'lang_mm') switchEditorLang('mm');
          else if (act === 'lang_en') switchEditorLang('en');
          else if (act === 'lang_split') switchEditorLang('split');
          else if (act === 'lang_cycle') {
            const order = ['mm', 'en', 'split'];
            switchEditorLang(order[(order.indexOf(state.editorLang) + 1) % order.length]);
          } else if (act?.startsWith('tab:')) switchStudioTab(act.slice(4));
        },
        openFileFromMac: async (fileName, base64Data, mimeType = 'application/octet-stream') => {
          try {
            const bin = atob(base64Data);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const f = new File([bytes], fileName || 'manuscript.docx', { type: mimeType });
            switchStudioTab('compose');
            await handleManuscriptFileImport(f);
            return true;
          } catch (err) {
            toast(`Mac Import Error: ${err.message}`, 'error');
            return false;
          }
        },
        insertFromScratchpad: (text, lang = 'auto') => {
          if (!text) return false;
          switchStudioTab('compose');
          if (lang === 'mm' || lang === 'en') switchEditorLang(lang);
          const blocks = String(text).replace(/\r\n/g, '\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
            .map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
          insertHtmlAtCursor(blocks || `<p>${escapeHtml(String(text))}</p>`);
          toast('📝 Mac Native Scratchpad မှ စာမူထည့်သွင်းပြီးပါပြီ ✓', 'ok');
          return true;
        },
        getSharePayload: () => {
          const title = $('#field-title-mm')?.value.trim() || $('#field-title-en')?.value.trim() || 'Htet Official Studio';
          const slug = $('#field-slug')?.value.trim() || state.editingId || '';
          const url = slug ? `https://htet.uk/article.html?id=${encodeURIComponent(slug)}` : 'https://htet.uk/';
          return { title, url };
        },
        getState: () => ({
          authenticated: !!state.authenticated,
          activeTab: state.activeTab,
          editorLang: state.editorLang,
          title: $('#field-title-mm')?.value || $('#field-title-en')?.value || ''
        })
      };
    } catch (proErr) { console.warn('Studio Pro Init:', proErr); }

    checkSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
