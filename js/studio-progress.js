/**
 * Htet Studio — Unified Live Download Manager, Background Job Monitor,
 * Upload & Export Progress HUD (Browser + MacBook Bridge).
 * Tracks exact Bytes, Percentage (%), Speed (MB/s or KB/s), ETA, Cancel & History.
 */
(function (global) {
  'use strict';

  const tasks = new Map();       // Active/recent browser-initiated tasks
  const localHistory = [];       // Browser completed/error/cancelled history
  let remoteJobs = [];           // Tracked jobs from Mac Bridge /api/local/jobs
  let remoteDisk = null;
  let bridgeConnected = false;
  let idSeq = 0;
  let pollTimer = null;

  function fmtBytes(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${b.toFixed(0)} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function fmtSpeed(bps) {
    const s = Math.max(0, Number(bps) || 0);
    if (s < 1024) return `${s.toFixed(0)} B/s`;
    if (s < 1024 * 1024) return `${(s / 1024).toFixed(1)} KB/s`;
    return `${(s / (1024 * 1024)).toFixed(2)} MB/s`;
  }

  function fmtEta(sec) {
    if (!Number.isFinite(sec) || sec <= 0 || sec > 86400) return '';
    if (sec < 60) return `ETA ${Math.ceil(sec)}s`;
    const m = Math.floor(sec / 60);
    const s = Math.ceil(sec % 60);
    return `ETA ${m}m ${s}s`;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getBridgeUrl() {
    const inp = document.getElementById('local-bridge-url-input');
    return String(inp?.value || 'http://127.0.0.1:4891').replace(/\/+$/, '');
  }

  function pushLocalHistory(snap) {
    if (!snap || !snap.id) return;
    const idx = localHistory.findIndex(x => x.id === snap.id);
    const copy = { ...snap, source: 'browser', finishedAt: Date.now() };
    if (idx !== -1) localHistory[idx] = copy;
    else localHistory.unshift(copy);
    if (localHistory.length > 30) localHistory.length = 30;
  }

  function iconForCategory(cat, fallbackIcon) {
    if (fallbackIcon) return fallbackIcon;
    return {
      model: '🧠',
      voice: '🎙️',
      tts: '🎙️',
      engine: '⚙️',
      download: '⬇️'
    }[cat] || '📦';
  }

  function buildCombinedJobs() {
    const activeBrowser = Array.from(tasks.values()).map(t => ({ ...t, source: 'browser' }));
    const remoteNormalized = (remoteJobs || []).map(j => ({
      ...j,
      icon: iconForCategory(j.category, ''),
      source: 'mac-bridge'
    }));

    // Avoid duplicating a remote Mac job if a browser stream with active task is already displaying it cleanly;
    // prefer Mac Bridge job entry inside Downloads tab when active, or keep browser upload/Nara-web tasks intact!
    const allActive = [];
    const seenKeys = new Set();

    activeBrowser.filter(t => t.status === 'active').forEach(t => {
      allActive.push(t);
      seenKeys.add(t.title.toLowerCase());
    });
    remoteNormalized.filter(r => r.status === 'active').forEach(r => {
      const k = r.title.toLowerCase();
      const dup = Array.from(seenKeys).some(s => s.includes(k.split('·').pop().trim()) || k.includes(s.split('·').pop().trim()));
      if (!dup) allActive.push(r);
      else {
        // Attach macJobId onto matching browser task so cancelling cancels Mac Bridge process too!
        const match = allActive.find(a => a.source === 'browser' && (a.title.toLowerCase().includes(k.split('·').pop().trim()) || k.includes(a.title.toLowerCase().split('·').pop().trim())));
        if (match) match.macJobId = r.id;
      }
    });

    const allFinished = [];
    const seenHist = new Set();
    [...remoteNormalized.filter(r => r.status !== 'active'), ...localHistory].forEach(item => {
      const key = `${item.id}:${item.title}`;
      if (!seenHist.has(key)) {
        seenHist.add(key);
        allFinished.push(item);
      }
    });
    allFinished.sort((a, b) => (b.finishedAt || b.updatedAt || 0) - (a.finishedAt || a.updatedAt || 0));

    return { active: allActive, finished: allFinished, remoteActiveCount: remoteNormalized.filter(r => r.status === 'active').length };
  }

  function ensureDock() {
    let dock = document.getElementById('studio-progress-dock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'studio-progress-dock';
      dock.setAttribute('role', 'region');
      dock.setAttribute('aria-label', 'Live Transfers and Exports');
      dock.className = 'fixed bottom-5 right-5 z-[120] w-[min(23rem,calc(100vw-2rem))] space-y-2.5 pointer-events-none';
      document.body.appendChild(dock);
    }
    return dock;
  }

  function renderJobCardHtml(t, compact = false) {
    const pct = Math.max(0, Math.min(100, Number(t.pct) || 0));
    const indet = Boolean(t.indeterminate && t.status === 'active');
    const speedTxt = t.speedBps > 0 ? fmtSpeed(t.speedBps) : '';
    const bytesTxt = t.totalBytes > 0
      ? `${fmtBytes(t.loadedBytes)} / ${fmtBytes(t.totalBytes)}`
      : (t.loadedBytes > 0 ? fmtBytes(t.loadedBytes) : '');
    const etaTxt = t.status === 'active' && t.etaSec > 0 ? fmtEta(t.etaSec) : '';
    const metricsLine = [bytesTxt, speedTxt, etaTxt, compact ? '' : t.detail].filter(Boolean).join(' · ') || t.detail || '';

    const toneClass = t.status === 'done'
      ? 'border-emerald-400/50'
      : t.status === 'error'
        ? 'border-rose-400/60'
        : t.status === 'cancelled'
          ? 'border-amber-400/50'
          : 'border-white/60 dark:border-white/20';

    const barFillClass = t.status === 'done'
      ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
      : t.status === 'error'
        ? 'bg-gradient-to-r from-rose-500 to-pink-500'
        : t.status === 'cancelled'
          ? 'bg-amber-400'
          : 'bg-gradient-to-r from-rose-400 via-pink-500 to-amber-400';

    const sourceTag = t.source === 'mac-bridge'
      ? '<span class="px-1.5 py-0.5 rounded bg-charcoal/10 dark:bg-white/10 text-[9px] font-mono">Mac Bridge</span>'
      : '<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[9px] font-mono">Studio</span>';

    const statusText = t.status === 'done' ? '✓ 100%' : t.status === 'error' ? 'Failed' : t.status === 'cancelled' ? 'Cancelled' : (indet ? '•••' : `${pct.toFixed(1)}%`);

    return `
      <div data-progress-card="${escapeHtml(t.id)}" class="pointer-events-auto ${compact ? 'studio-glass-card shadow-xl backdrop-blur-xl' : 'bg-cream'} rounded-2xl p-3.5 border ${toneClass} transition-all duration-300">
        <div class="flex items-start justify-between gap-2 text-xs">
          <div class="min-w-0 flex items-center gap-2">
            <span class="w-7 h-7 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center text-sm shrink-0">${escapeHtml(t.icon || iconForCategory(t.category))}</span>
            <div class="min-w-0">
              <div class="font-bold text-charcoal flex items-center gap-1.5 flex-wrap">
                <span class="truncate">${escapeHtml(t.title)}</span>
                ${compact ? '' : sourceTag}
              </div>
              <div class="text-[11px] text-muted truncate">${escapeHtml(t.phase || t.detail || '')}</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="font-mono text-[11px] font-bold ${t.status === 'done' ? 'text-emerald-600' : t.status === 'error' ? 'text-rose-600' : 'text-vermilion'}">${statusText}</span>
            ${t.status === 'active'
              ? `<button type="button" data-prog-cancel="${escapeHtml(t.id)}" data-prog-source="${escapeHtml(t.source || 'browser')}" data-mac-job="${escapeHtml(t.macJobId || '')}" title="Cancel Download" class="w-6 h-6 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-[10px] font-bold flex items-center justify-center cursor-pointer">✕</button>`
              : (compact ? `<button type="button" data-prog-dismiss="${escapeHtml(t.id)}" title="Dismiss" class="w-5 h-5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-muted text-[11px] flex items-center justify-center cursor-pointer">×</button>` : '')}
          </div>
        </div>
        <div class="mt-2.5 h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden relative">
          <div class="h-full rounded-full transition-all duration-150 ${barFillClass} ${indet ? 'animate-pulse w-2/3' : ''}" style="${indet ? '' : `width:${pct.toFixed(1)}%`}"></div>
        </div>
        <div class="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-muted">
          <span class="truncate">${escapeHtml(metricsLine)}</span>
          <div class="flex items-center gap-2 shrink-0">
            ${t.elapsedSec > 0 ? `<span>${Number(t.elapsedSec).toFixed(1)}s</span>` : ''}
            ${compact && t.status === 'active' ? '<button type="button" data-open-downloads-tab="1" class="text-vermilion font-bold hover:underline cursor-pointer">Downloads ↗</button>' : ''}
          </div>
        </div>
      </div>`;
  }

  function renderDock() {
    const dock = ensureDock();
    const { active } = buildCombinedJobs();
    const browserDockItems = Array.from(tasks.values()).map(t => ({ ...t, source: 'browser' }));
    const remoteOnlyActive = active.filter(a => a.source === 'mac-bridge');
    const items = [...browserDockItems, ...remoteOnlyActive];

    if (!items.length) {
      dock.innerHTML = '';
    } else {
      dock.innerHTML = items.map(t => renderJobCardHtml(t, true)).join('');
    }
    renderDownloadsTab();
  }

  function renderDownloadsTab() {
    const { active, finished } = buildCombinedJobs();
    const activeCount = active.length;

    const navBadge = document.getElementById('tab-downloads-badge');
    const menuBadge = document.getElementById('menu-downloads-badge');
    [navBadge, menuBadge].forEach(b => {
      if (!b) return;
      b.textContent = String(activeCount);
      b.classList.toggle('hidden', activeCount === 0);
    });

    const summaryEl = document.getElementById('downloads-status-summary');
    if (summaryEl) {
      const diskTxt = remoteDisk?.availGb ? ` · Mac Disk Free: ${remoteDisk.availGb} GB` : '';
      const bridgeTxt = bridgeConnected ? 'Mac Bridge Connected ✓' : 'Mac Bridge Offline (Browser Mode)';
      summaryEl.textContent = `${activeCount} Active Download(s) · ${finished.length} Completed · ${bridgeTxt}${diskTxt}`;
    }

    const activeList = document.getElementById('downloads-active-list');
    if (activeList) {
      activeList.innerHTML = active.length
        ? active.map(t => renderJobCardHtml(t, false)).join('')
        : '<div class="p-6 rounded-2xl bg-cream border border-hairline text-center text-xs text-muted">လက်ရှိ Background တွင် Download ဆွဲနေသော Model / Voice / Upload များ မရှိပါ ✨</div>';
    }

    const histList = document.getElementById('downloads-history-list');
    if (histList) {
      histList.innerHTML = finished.length
        ? finished.map(t => renderJobCardHtml(t, false)).join('')
        : '<div class="p-5 rounded-2xl bg-cream/60 border border-hairline text-center text-xs text-muted">ပြီးစီးထားသော Download မှတ်တမ်း မရှိသေးပါ</div>';
    }
  }

  async function refreshRemoteJobs() {
    try {
      const res = await fetch(`${getBridgeUrl()}/api/local/jobs`, {
        headers: { 'X-Requested-With': 'HtetStudio' }
      });
      if (!res.ok) throw new Error('Bridge error');
      const data = await res.json();
      bridgeConnected = true;
      remoteJobs = Array.isArray(data.jobs) ? data.jobs : [];
      remoteDisk = data.disk || null;
      renderDock();
    } catch {
      bridgeConnected = false;
      renderDownloadsTab();
    }
    scheduleNextPoll();
  }

  function scheduleNextPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    const tabOpen = !document.getElementById('tab-downloads')?.classList.contains('hidden');
    const hasActive = tasks.size > 0 || remoteJobs.some(j => j.status === 'active');
    const delayMs = (tabOpen || hasActive) ? 1400 : 6000;
    pollTimer = setTimeout(refreshRemoteJobs, delayMs);
  }

  async function cancelJob(id, source, macJobId) {
    if (source === 'mac-bridge' || macJobId) {
      const targetId = macJobId || id;
      try {
        await fetch(`${getBridgeUrl()}/api/local/jobs/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
          body: JSON.stringify({ id: targetId })
        });
      } catch {}
    }
    const t = tasks.get(id);
    if (t) {
      try { t.onCancel?.(); } catch {}
      t.status = 'cancelled';
      t.phase = 'Cancelled by user';
      pushLocalHistory(t);
      tasks.delete(id);
    }
    await refreshRemoteJobs();
  }

  document.addEventListener('click', (e) => {
    const dis = e.target.closest('[data-prog-dismiss]');
    if (dis) {
      tasks.delete(dis.getAttribute('data-prog-dismiss'));
      renderDock();
      return;
    }
    const can = e.target.closest('[data-prog-cancel]');
    if (can) {
      cancelJob(
        can.getAttribute('data-prog-cancel'),
        can.getAttribute('data-prog-source') || 'browser',
        can.getAttribute('data-mac-job') || ''
      );
      return;
    }
    if (e.target.closest('[data-open-downloads-tab]')) {
      document.querySelector('[data-studio-tab="downloads"]')?.click();
      return;
    }
    if (e.target.closest('#btn-downloads-refresh')) {
      refreshRemoteJobs();
      return;
    }
    if (e.target.closest('#btn-downloads-clear')) {
      localHistory.length = 0;
      fetch(`${getBridgeUrl()}/api/local/jobs/clear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
        body: '{}'
      }).catch(() => {}).finally(refreshRemoteJobs);
    }
  });

  function startTask({ title, icon = '✨', detail = '', totalBytes = 0, indeterminate = false, onCancel = null, onChange = null }) {
    const id = `task-${++idSeq}`;
    const startMs = Date.now();
    const state = {
      id,
      title: String(title || 'Working...'),
      icon,
      detail: String(detail || ''),
      phase: String(detail || ''),
      status: 'active',
      pct: 0,
      loadedBytes: 0,
      totalBytes: Number(totalBytes) || 0,
      speedBps: 0,
      etaSec: 0,
      elapsedSec: 0,
      indeterminate,
      onCancel,
      onChange,
      samples: []
    };
    tasks.set(id, state);
    renderDock();
    scheduleNextPoll();

    return {
      id,
      update({ loadedBytes, totalBytes: tb, pct, phase, detail: dt, indeterminate: ind } = {}) {
        if (!tasks.has(id)) return;
        const now = Date.now();
        state.elapsedSec = (now - startMs) / 1000;
        if (typeof tb === 'number' && tb >= 0) state.totalBytes = tb;
        if (typeof loadedBytes === 'number' && loadedBytes >= 0) {
          state.loadedBytes = loadedBytes;
          state.samples.push({ t: now, b: loadedBytes });
          while (state.samples.length > 1 && now - state.samples[0].t > 2500) state.samples.shift();
          const dtSec = Math.max(0.05, (now - state.samples[0].t) / 1000);
          const db = loadedBytes - state.samples[0].b;
          if (db >= 0) {
            state.speedBps = state.samples.length > 1 ? db / dtSec : loadedBytes / Math.max(0.1, state.elapsedSec);
          }
          if (state.totalBytes > 0) {
            state.indeterminate = false;
            state.pct = Math.min(100, (loadedBytes / state.totalBytes) * 100);
            state.etaSec = state.speedBps > 0 ? Math.max(0, (state.totalBytes - loadedBytes) / state.speedBps) : 0;
          }
        }
        if (typeof pct === 'number') {
          state.pct = Math.max(0, Math.min(100, pct));
          if (typeof ind !== 'boolean') state.indeterminate = false;
        }
        if (typeof phase === 'string') state.phase = phase;
        if (typeof dt === 'string') state.detail = dt;
        if (typeof ind === 'boolean') state.indeterminate = ind;
        renderDock();
        if (typeof state.onChange === 'function') state.onChange({ ...state });
      },
      complete(msg = 'Completed ✓', finalBytes = 0) {
        if (!tasks.has(id)) return;
        state.elapsedSec = (Date.now() - startMs) / 1000;
        if (finalBytes > 0) {
          state.loadedBytes = finalBytes;
          state.totalBytes = finalBytes;
        } else if (state.totalBytes > 0) {
          state.loadedBytes = state.totalBytes;
        }
        state.indeterminate = false;
        state.pct = 100;
        state.etaSec = 0;
        state.status = 'done';
        state.phase = msg;
        pushLocalHistory(state);
        renderDock();
        setTimeout(() => {
          tasks.delete(id);
          renderDock();
        }, 4800);
      },
      fail(errMsg = 'Failed') {
        if (!tasks.has(id)) return;
        state.elapsedSec = (Date.now() - startMs) / 1000;
        state.indeterminate = false;
        state.status = 'error';
        state.phase = errMsg;
        pushLocalHistory(state);
        renderDock();
        setTimeout(() => {
          tasks.delete(id);
          renderDock();
        }, 7000);
      },
      close() {
        tasks.delete(id);
        renderDock();
      }
    };
  }

  /**
   * Real byte-level Upload with live %, MB/s & ETA via XMLHttpRequest.
   */
  function xhrUploadWithProgress(url, { method = 'POST', headers = {}, body, taskTitle = 'Uploading file', totalBytes = 0, withCredentials = true }) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const handle = startTask({
        title: taskTitle,
        icon: '☁️',
        detail: 'Connecting...',
        totalBytes,
        onCancel: () => xhr.abort()
      });

      xhr.open(method, url, true);
      xhr.withCredentials = withCredentials;
      Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          handle.update({
            loadedBytes: ev.loaded,
            totalBytes: ev.total,
            phase: `Uploading (${fmtBytes(ev.loaded)} / ${fmtBytes(ev.total)})`
          });
        } else {
          handle.update({ loadedBytes: ev.loaded, indeterminate: true, phase: 'Uploading...' });
        }
      };

      xhr.onload = () => {
        let json = {};
        try { json = JSON.parse(xhr.responseText || '{}'); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          handle.complete('Uploaded ✓', totalBytes);
          resolve(json);
        } else {
          const msg = json.error || `HTTP ${xhr.status}`;
          handle.fail(msg);
          reject(new Error(msg));
        }
      };

      xhr.onerror = () => {
        handle.fail('Network error during upload');
        reject(new Error('Network error during upload'));
      };
      xhr.onabort = () => {
        handle.fail('Cancelled');
        reject(new Error('Upload cancelled'));
      };

      xhr.send(body);
    });
  }

  function renderInlineProgress(el, { pct = 0, phase = '', detail = '', loadedBytes = 0, totalBytes = 0, speedBps = 0, etaSec = 0, status = 'active' } = {}) {
    if (!el) return;
    el.classList.remove('hidden');
    const cleanPct = Math.max(0, Math.min(100, Number(pct) || 0));
    const bytesTxt = totalBytes > 0 ? `${fmtBytes(loadedBytes)} / ${fmtBytes(totalBytes)}` : (loadedBytes > 0 ? fmtBytes(loadedBytes) : '');
    const speedTxt = speedBps > 0 ? fmtSpeed(speedBps) : '';
    const etaTxt = status === 'active' && etaSec > 0 ? fmtEta(etaSec) : '';
    const meta = [bytesTxt, speedTxt, etaTxt, detail].filter(Boolean).join(' · ');
    const barClass = status === 'done'
      ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
      : status === 'error'
        ? 'bg-gradient-to-r from-rose-500 to-pink-500'
        : 'bg-gradient-to-r from-rose-400 via-pink-500 to-amber-400';

    el.innerHTML = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-semibold text-charcoal truncate">${escapeHtml(phase || 'Processing...')}</span>
          <span class="font-mono font-bold shrink-0 ${status === 'done' ? 'text-emerald-600' : status === 'error' ? 'text-rose-600' : 'text-vermilion'}">${cleanPct.toFixed(1)}%</span>
        </div>
        <div class="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-150 ${barClass}" style="width:${cleanPct.toFixed(1)}%"></div>
        </div>
        ${meta ? `<div class="text-[11px] font-mono text-muted truncate">${escapeHtml(meta)}</div>` : ''}
      </div>`;
  }

  async function consumeNdjsonStream(url, opts = {}, { title = 'Processing...', icon = '✨', inlineEl = null } = {}) {
    const ctrl = new AbortController();
    const task = startTask({
      title,
      icon,
      detail: 'Connecting...',
      pct: 2,
      indeterminate: false,
      onCancel: () => ctrl.abort(),
      onChange: (snap) => {
        if (inlineEl) renderInlineProgress(inlineEl, snap);
      }
    });
    if (inlineEl) renderInlineProgress(inlineEl, { pct: 2, phase: 'Connecting to Mac Bridge...', status: 'active' });
    setTimeout(refreshRemoteJobs, 450);

    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 600000);
    let finalDone = null;
    try {
      const res = await fetch(url, {
        ...opts,
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio', ...(opts.headers || {}) }
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('ndjson')) {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        task.complete(json.message || 'Completed ✓', json.size || 0);
        if (inlineEl) renderInlineProgress(inlineEl, { pct: 100, phase: json.message || 'Completed ✓', loadedBytes: json.size || 0, totalBytes: json.size || 0, status: 'done' });
        refreshRemoteJobs();
        return json;
      }

      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(txt || `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev = null;
          try { ev = JSON.parse(line); } catch {}
          if (!ev) continue;
          if (ev.type === 'error' || ev.error) {
            throw new Error(ev.error || ev.message || 'Operation failed');
          }
          if (ev.type === 'done') {
            finalDone = ev;
          } else {
            task.update({
              pct: typeof ev.pct === 'number' ? ev.pct : undefined,
              loadedBytes: typeof ev.loadedBytes === 'number' ? ev.loadedBytes : undefined,
              totalBytes: typeof ev.totalBytes === 'number' ? ev.totalBytes : undefined,
              phase: ev.phase || ev.status || undefined,
              detail: ev.detail || undefined,
              indeterminate: false
            });
          }
        }
      }
      if (buf.trim()) {
        try {
          const ev = JSON.parse(buf.trim());
          if (ev.type === 'error' || ev.error) throw new Error(ev.error || ev.message);
          if (ev.type === 'done') finalDone = ev;
        } catch (err) {
          if (err && !/JSON/i.test(err.message)) throw err;
        }
      }
      const doneMsg = finalDone?.message || 'Completed ✓';
      task.complete(doneMsg, finalDone?.size || 0);
      if (inlineEl) renderInlineProgress(inlineEl, { pct: 100, phase: doneMsg, loadedBytes: finalDone?.size || 0, totalBytes: finalDone?.size || 0, status: 'done' });
      refreshRemoteJobs();
      return finalDone || { ok: true };
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Cancelled or timed out' : (err.message || 'Failed');
      task.fail(msg);
      if (inlineEl) renderInlineProgress(inlineEl, { pct: 0, phase: `⚠️ ${msg}`, status: 'error' });
      refreshRemoteJobs();
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // Kick off background Mac job discovery right away
  setTimeout(refreshRemoteJobs, 1200);

  global.HtetStudioProgress = {
    startTask,
    xhrUploadWithProgress,
    renderInlineProgress,
    consumeNdjsonStream,
    refreshRemoteJobs,
    fmtBytes,
    fmtSpeed
  };
})(window);
