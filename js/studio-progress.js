/**
 * Htet Studio — Live Liquid-Glass Transfer, Download, Upload & Export Progress HUD
 * Tracks exact Bytes, Percentage (%), Real-time Speed (MB/s or KB/s), and ETA.
 */
(function (global) {
  'use strict';

  const tasks = new Map();
  let idSeq = 0;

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

  function renderDock() {
    const dock = ensureDock();
    if (!tasks.size) {
      dock.innerHTML = '';
      return;
    }

    dock.innerHTML = Array.from(tasks.values()).map(t => {
      const pct = Math.max(0, Math.min(100, Number(t.pct) || 0));
      const indet = Boolean(t.indeterminate && t.status === 'active');
      const speedTxt = t.speedBps > 0 ? fmtSpeed(t.speedBps) : '';
      const bytesTxt = t.totalBytes > 0
        ? `${fmtBytes(t.loadedBytes)} / ${fmtBytes(t.totalBytes)}`
        : (t.loadedBytes > 0 ? fmtBytes(t.loadedBytes) : '');
      const etaTxt = t.status === 'active' && t.etaSec > 0 ? fmtEta(t.etaSec) : '';
      const metricsLine = [bytesTxt, speedTxt, etaTxt].filter(Boolean).join(' · ') || t.detail || '';

      const toneClass = t.status === 'done'
        ? 'border-emerald-400/50'
        : t.status === 'error'
          ? 'border-rose-400/60'
          : 'border-white/60 dark:border-white/20';

      const barFillClass = t.status === 'done'
        ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
        : t.status === 'error'
          ? 'bg-gradient-to-r from-rose-500 to-pink-500'
          : 'bg-gradient-to-r from-rose-400 via-pink-500 to-amber-400';

      return `
        <div data-progress-card="${escapeHtml(t.id)}" class="pointer-events-auto studio-glass-card rounded-2xl p-3.5 border ${toneClass} shadow-xl backdrop-blur-xl transition-all duration-300">
          <div class="flex items-start justify-between gap-2 text-xs">
            <div class="min-w-0 flex items-center gap-2">
              <span class="w-7 h-7 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center text-sm shrink-0">${escapeHtml(t.icon || '✨')}</span>
              <div class="min-w-0">
                <div class="font-bold text-charcoal truncate">${escapeHtml(t.title)}</div>
                <div class="text-[11px] text-muted truncate">${escapeHtml(t.phase || t.detail || '')}</div>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-mono text-[11px] font-bold ${t.status === 'done' ? 'text-emerald-600' : t.status === 'error' ? 'text-rose-600' : 'text-vermilion'}">${indet ? '•••' : `${pct.toFixed(1)}%`}</span>
              ${t.status === 'active' && t.onCancel
                ? `<button type="button" data-prog-cancel="${escapeHtml(t.id)}" title="Cancel" class="w-5 h-5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold flex items-center justify-center cursor-pointer">✕</button>`
                : `<button type="button" data-prog-dismiss="${escapeHtml(t.id)}" title="Dismiss" class="w-5 h-5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-muted text-[11px] flex items-center justify-center cursor-pointer">×</button>`}
            </div>
          </div>
          <div class="mt-2.5 h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden relative">
            <div class="h-full rounded-full transition-all duration-150 ${barFillClass} ${indet ? 'animate-pulse w-2/3' : ''}" style="${indet ? '' : `width:${pct.toFixed(1)}%`}"></div>
          </div>
          ${metricsLine ? `<div class="mt-1.5 flex items-center justify-between text-[10px] font-mono text-muted"><span>${escapeHtml(metricsLine)}</span><span>${t.elapsedSec > 0 ? `${t.elapsedSec.toFixed(1)}s` : ''}</span></div>` : ''}
        </div>`;
    }).join('');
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
      const t = tasks.get(can.getAttribute('data-prog-cancel'));
      if (t?.onCancel) t.onCancel();
      tasks.delete(can.getAttribute('data-prog-cancel'));
      renderDock();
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

  /**
   * Renders an inline liquid-glass progress box inside a card/panel with exact %, step label & metrics.
   */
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

  /**
   * Streams application/x-ndjson progress events from Mac Bridge endpoints into both HUD & inline panel.
   */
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
      return finalDone || { ok: true };
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Cancelled or timed out' : (err.message || 'Failed');
      task.fail(msg);
      if (inlineEl) renderInlineProgress(inlineEl, { pct: 0, phase: `⚠️ ${msg}`, status: 'error' });
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  global.HtetStudioProgress = {
    startTask,
    xhrUploadWithProgress,
    renderInlineProgress,
    consumeNdjsonStream,
    fmtBytes,
    fmtSpeed
  };
})(window);
