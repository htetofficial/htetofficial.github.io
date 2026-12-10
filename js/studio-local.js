/**
 * Htet Studio — MacBook Local + Cloud + Web Sync & Local AI (SEA-LION v5 Nemotron 4B)
 * Connects live https://htet.uk/studio.html to:
 *   1. MacBook Local Folder Bridge (http://127.0.0.1:4891 -> ~/HtetStudioLocal/{local,cloud,web,ai})
 *   2. Direct Ollama (127.0.0.1:11434) / LM Studio / llama-server (127.0.0.1:1234 / 8080)
 *   3. Optional Browser File System Access API folder handle fallback
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'htet_studio_local_cfg_v1';
  const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:4891';
  const DEFAULT_SEALION_MODEL = 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M';

  const TASK_PROMPTS = {
    translate: {
      title: '🇲🇲↔🇬🇧 Academic Translation',
      system: 'You are an expert bilingual Myanmar (Burmese Unicode) and English academic translator. Preserve scholarly terminology, nuance, and structure cleanly without extra chatter.',
      buildUser: (txt, isMm) => isMm
        ? `Translate the following Burmese academic text into natural, publication-ready scholarly English:\n\n${txt}`
        : `Translate the following English text into fluent, formal Burmese (Myanmar Unicode) academic prose:\n\n${txt}`
    },
    proofread: {
      title: '✍️ Proofread & Academic Polish',
      system: 'You are an academic copyeditor fluent in Myanmar Unicode and English. Improve spelling, grammar, clarity, and academic flow while preserving the author’s authentic voice.',
      buildUser: (txt) => `Proofread and refine the following passage, then briefly list key improvements:\n\n${txt}`
    },
    abstract: {
      title: '📝 Bilingual Abstract & Keywords',
      system: 'You are Htet Studio’s research assistant powered by SEA-LION v5. Produce concise, publication-grade abstracts and keywords.',
      buildUser: (txt) => `From this manuscript excerpt, write:\n1. Burmese Abstract (အကျဉ်းချုပ်)\n2. English Abstract\n3. 6–8 Academic Keywords:\n\n${txt}`
    },
    methodology: {
      title: '🔬 Methodology & Limitations Check',
      system: 'You specialize in feminist media studies, qualitative research design, and critical social inquiry.',
      buildUser: (txt) => `Analyze or organize the Research Methodology, Theoretical Framework, Data Sources, and Research Limitations clearly in bilingual Burmese/English:\n\n${txt}`
    }
  };

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        bridgeUrl: parsed.bridgeUrl || DEFAULT_BRIDGE_URL,
        model: parsed.model || DEFAULT_SEALION_MODEL,
        activeZone: parsed.activeZone || 'all',
        useArticleContext: parsed.useArticleContext !== false
      };
    } catch {
      return { bridgeUrl: DEFAULT_BRIDGE_URL, model: DEFAULT_SEALION_MODEL, activeZone: 'all', useArticleContext: true };
    }
  }

  function saveConfig(cfg) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch {}
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
    return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }

  function buildStudioLocalController(bridge) {
    const $ = (s) => document.querySelector(s);
    const cfg = loadConfig();
    let dirHandle = null;
    let lastStatus = null;
    let lastAiReply = '';
    let aiBusy = false;

    const getBridgeBase = () => String($('#local-bridge-url-input')?.value || cfg.bridgeUrl || DEFAULT_BRIDGE_URL).replace(/\/+$/, '');
    const getModelName = () => String($('#local-ai-model-select')?.value || $('#local-ai-custom-model')?.value || cfg.model || DEFAULT_SEALION_MODEL).trim();

    async function fetchLocalBridge(path, opts = {}) {
      const url = `${getBridgeBase()}${path}`;
      const ctrl = new AbortController();
      const timeoutMs = opts.timeoutMs || 6000;
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          ...opts,
          signal: ctrl.signal,
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'HtetStudio',
            ...(opts.headers || {})
          }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Bridge HTTP ${res.status}`);
        return data;
      } finally {
        clearTimeout(timer);
      }
    }

    async function checkDirectOllama(timeoutMs = 1500) {
      for (const base of ['http://127.0.0.1:11434', 'http://127.0.0.1:1234', 'http://127.0.0.1:8080']) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), timeoutMs);
          const isOllama = base.endsWith('11434');
          const r = await fetch(`${base}${isOllama ? '/api/tags' : '/v1/models'}`, { signal: ctrl.signal });
          clearTimeout(t);
          if (r.ok) {
            const j = await r.json();
            const models = isOllama ? (j.models || []).map(m => m.name) : (j.data || []).map(m => m.id);
            return { ok: true, provider: isOllama ? 'ollama-direct' : 'openai-direct', base, models };
          }
        } catch {}
      }
      return { ok: false, models: [] };
    }

    function updateAiStatusBadge(connected, labelText) {
      const navDot = $('#local-tab-status-dot');
      if (navDot) {
        navDot.className = `w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`;
      }
      const badge = $('#local-bridge-status-badge');
      if (badge) {
        badge.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
          connected
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
        }`;
        badge.innerHTML = `<span class="w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}"></span><span>${escapeHtml(labelText)}</span>`;
      }
    }

    function renderModelSelector(status) {
      const sel = $('#local-ai-model-select');
      if (!sel) return;
      const detected = [];
      if (status?.runtimes?.ollama?.models?.length) {
        status.runtimes.ollama.models.forEach(m => detected.push({ id: m.name, label: `${m.name}${m.sizeGb ? ` (${m.sizeGb} GB)` : ''} · Ollama` }));
      }
      if (status?.runtimes?.openaiLocal?.models?.length) {
        status.runtimes.openaiLocal.models.forEach(m => detected.push({ id: m.name, label: `${m.name} · Local GGUF Server` }));
      }
      if (status?.direct?.models?.length) {
        status.direct.models.forEach(id => {
          if (!detected.some(d => d.id === id)) detected.push({ id, label: `${id} · Direct` });
        });
      }

      const defaults = [
        { id: 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', label: '🦁 SEA-LION v5 Nemotron 4B (Q4_K_M · HuggingFace)' },
        { id: 'sea-lion-v5-4b', label: '🦁 sea-lion-v5-4b (Local ~/HtetStudioLocal/ai/models)' }
      ];

      const all = [...detected];
      defaults.forEach(d => { if (!all.some(x => x.id === d.id)) all.push(d); });

      const prev = cfg.model || DEFAULT_SEALION_MODEL;
      sel.innerHTML = all.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`).join('');
      if (all.some(m => m.id === prev)) sel.value = prev;
      else if (detected[0]) sel.value = detected[0].id;
    }

    async function refreshStatusAndFiles() {
      const rootEl = $('#local-root-path-label');
      const countsEl = $('#local-zone-counts');
      const setupHintEl = $('#local-setup-hint');
      const seaLionBadge = $('#sealion-ready-badge');
      const fileListEl = $('#local-files-list');

      let st = null;
      try {
        st = await fetchLocalBridge('/api/local/status', { timeoutMs: 2500 });
        lastStatus = st;
        const aiOnline = Boolean(st.runtimes?.ollama?.running || st.runtimes?.openaiLocal?.running);
        updateAiStatusBadge(true, `Mac Bridge Connected${aiOnline ? ' · AI Ready' : ' · Folder Ready'}`);
        if (rootEl) rootEl.textContent = st.rootDir || '~/HtetStudioLocal';
        if (countsEl && st.counts) {
          countsEl.innerHTML = `
            <span class="px-2 py-0.5 rounded-full bg-cream border border-hairline">📁 local/: <strong>${st.counts.local}</strong></span>
            <span class="px-2 py-0.5 rounded-full bg-cream border border-hairline">☁️ cloud/: <strong>${st.counts.cloud}</strong></span>
            <span class="px-2 py-0.5 rounded-full bg-cream border border-hairline">🌐 web/: <strong>${st.counts.web}</strong></span>
            <span class="px-2 py-0.5 rounded-full bg-cream border border-hairline">🧠 ai/models/: <strong>${st.counts.models}</strong></span>
            ${st.disk?.availGb ? `<span class="px-2 py-0.5 rounded-full ${st.disk.availGb < 6 ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' : 'bg-cream border-hairline'} border">💾 Disk Free: <strong>${st.disk.availGb} GB</strong></span>` : ''}
          `;
        }
        if (seaLionBadge) {
          if (st.hasSeaLion) {
            seaLionBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
            seaLionBadge.textContent = '🦁 SEA-LION v5 4B Installed & Ready ✓';
          } else {
            seaLionBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30';
            seaLionBadge.textContent = st.localGgufs?.length
              ? `GGUF Found (${st.localGgufs[0].name}) — Click Setup`
              : 'SEA-LION v5 4B Not Pulled Yet';
          }
        }
        if (setupHintEl) setupHintEl.classList.add('hidden');
        renderModelSelector(st);

        // Render files
        const filesRes = await fetchLocalBridge(`/api/local/files?zone=${encodeURIComponent(cfg.activeZone || 'all')}`);
        renderFilesList(filesRes.files || []);
      } catch {
        // Fallback probe direct Ollama/LM Studio or Browser Directory Handle
        const direct = await checkDirectOllama();
        if (direct.ok) {
          lastStatus = { direct };
          updateAiStatusBadge(true, `Direct Local AI (${direct.base.replace('http://', '')})`);
          renderModelSelector({ direct });
          if (setupHintEl) setupHintEl.classList.remove('hidden');
        } else if (dirHandle) {
          updateAiStatusBadge(true, `Mac Folder Linked (${dirHandle.name})`);
          renderModelSelector({});
        } else {
          lastStatus = null;
          updateAiStatusBadge(false, 'Local Bridge Offline (Start on MacBook)');
          renderModelSelector({});
          if (setupHintEl) setupHintEl.classList.remove('hidden');
          if (fileListEl && !dirHandle) {
            fileListEl.innerHTML = '<p class="text-[11px] text-muted py-4 text-center">MacBook တွင် <code>~/HtetStudioLocal/Start-Htet-Local.command</code> ကို ဖွင့်ပါ (သို့) Browser Folder Picker ဖြင့် <code>HtetStudioLocal</code> Folder ကို ချိတ်ဆက်ပါ။</p>';
          }
        }
      }
    }

    function renderFilesList(files) {
      const box = $('#local-files-list');
      if (!box) return;
      if (!files.length) {
        box.innerHTML = '<p class="text-[11px] text-muted py-4 text-center">ဤ Folder Zone ထဲတွင် ဖိုင်မရှိသေးပါ — "Sync Active Draft" သို့မဟုတ် "Sync Cloud → Mac" ဖြင့် စတင်သိမ်းဆည်းနိုင်ပါသည်။</p>';
        return;
      }
      box.innerHTML = files.map(f => {
        const icon = f.zone === 'cloud' ? '☁️' : f.zone === 'web' ? '🌐' : f.zone === 'models' ? '🧠' : '📁';
        const isLoadable = /\.(json|md|txt|html?)$/i.test(f.name);
        return `
          <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-cream border border-hairline text-xs">
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-charcoal truncate">${icon} <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-card border border-hairline mr-1">${escapeHtml(f.zone)}/</span>${escapeHtml(f.name)}</div>
              <div class="text-[10px] text-muted mt-0.5">${formatBytes(f.size)} · ${new Date(f.updatedAt || Date.now()).toLocaleString()}</div>
            </div>
            <div class="flex items-center gap-1.5">
              ${isLoadable ? `<button type="button" data-local-load-zone="${escapeHtml(f.zone)}" data-local-load-name="${escapeHtml(f.name)}" class="studio-focusable px-2.5 py-1 rounded-lg bg-card border border-hairline hover:border-vermilion/50 text-[11px] font-semibold cursor-pointer">Open</button>` : ''}
              ${f.zone !== 'models' && f.zone !== 'prompts' ? `<button type="button" data-local-del-zone="${escapeHtml(f.zone)}" data-local-del-name="${escapeHtml(f.name)}" class="studio-focusable px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer">×</button>` : ''}
            </div>
          </div>`;
      }).join('');
    }

    async function writeBrowserFolderFile(zone, filename, content) {
      if (!dirHandle) return false;
      const sub = await dirHandle.getDirectoryHandle(zone, { create: true });
      const fh = await sub.getFileHandle(filename, { create: true });
      const w = await fh.createWritable();
      await w.write(content);
      await w.close();
      return true;
    }

    async function syncActiveDraftToMac(zonesToWrite = ['local']) {
      const payload = bridge.collectPayload?.();
      if (!payload) return;
      const baseSlug = (payload.id || payload.slug || payload.title_en || 'draft').toLowerCase().replace(/[^a-z0-9\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || `draft-${Date.now()}`;
      const jsonStr = JSON.stringify({ syncedAt: new Date().toISOString(), kind: bridge.getKind?.() || 'articles', payload }, null, 2);
      const mdStr = window.HtetStudioExport?.htmlToMarkdown
        ? `# ${payload.title_mm || payload.title_en || baseSlug}\n\n${window.HtetStudioExport.htmlToMarkdown(payload.title_mm || '', payload.content_mm || payload.content_en || '')}`
        : (payload.content_mm || '');
      const webHtmlStr = `<!DOCTYPE html><html lang="my"><head><meta charset="utf-8"><title>${escapeHtml(payload.title_mm || payload.title_en || baseSlug)}</title></head><body><h1>${escapeHtml(payload.title_mm || '')}</h1>${payload.content_mm || payload.content_en || ''}</body></html>`;

      const files = [];
      if (zonesToWrite.includes('local')) {
        files.push({ zone: 'local', filename: `${baseSlug}.htet.json`, content: jsonStr });
        files.push({ zone: 'local', filename: `${baseSlug}.md`, content: mdStr });
      }
      if (zonesToWrite.includes('web')) {
        files.push({ zone: 'web', filename: `${baseSlug}.html`, content: webHtmlStr });
      }
      if (zonesToWrite.includes('cloud')) {
        files.push({ zone: 'cloud', filename: `${baseSlug}.cloud.json`, content: jsonStr });
      }

      try {
        await fetchLocalBridge('/api/local/sync', {
          method: 'POST',
          body: JSON.stringify({ files })
        });
        bridge.toast?.(`💾 Mac ~/HtetStudioLocal (${zonesToWrite.join(' + ')}) သို့ သိမ်းဆည်းပြီး ✓`, 'ok');
        refreshStatusAndFiles();
      } catch (err) {
        if (dirHandle) {
          for (const f of files) await writeBrowserFolderFile(f.zone, f.filename, f.content);
          bridge.toast?.(`💾 Mac Folder (${zonesToWrite.join(' + ')}) သို့ Browser မှ တိုက်ရိုက်သိမ်းပြီး ✓`, 'ok');
        } else {
          bridge.toast?.(err.message, 'error');
        }
      }
    }

    async function syncAllCloudToMac() {
      const items = bridge.getAllCloudItems?.() || [];
      if (!items.length) return bridge.toast?.('Cloud D1 Library ထဲတွင် စာမူများ မတင်ရသေးပါ — Library tab ကို အရင်ဖွင့်ပါ', 'info');
      const snapshot = JSON.stringify({
        exportedAt: new Date().toISOString(),
        source: 'htet.uk Cloudflare D1',
        total: items.length,
        items
      }, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      try {
        await fetchLocalBridge('/api/local/sync', {
          method: 'POST',
          timeoutMs: 12000,
          body: JSON.stringify({
            files: [{ zone: 'cloud', filename: `d1-cloud-mirror-${stamp}.json`, content: snapshot }]
          })
        });
        bridge.toast?.(`☁️→💻 Cloud D1 စာမူ ${items.length} ခုလုံးကို ~/HtetStudioLocal/cloud/ သို့ Mirror သိမ်းပြီး ✓`, 'ok');
        refreshStatusAndFiles();
      } catch (err) {
        if (dirHandle) {
          await writeBrowserFolderFile('cloud', `d1-cloud-mirror-${stamp}.json`, snapshot);
          bridge.toast?.(`☁️→💻 Cloud D1 စာမူ ${items.length} ခုကို Browser Folder ထဲ သိမ်းပြီး ✓`, 'ok');
        } else {
          bridge.toast?.(err.message, 'error');
        }
      }
    }

    async function openLocalFileIntoEditor(zone, name) {
      try {
        const res = await fetchLocalBridge(`/api/local/file?zone=${encodeURIComponent(zone)}&name=${encodeURIComponent(name)}`);
        const text = res.content || '';
        if (name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          const item = parsed.payload || (Array.isArray(parsed.items) ? parsed.items[0] : parsed);
          const loadFn = bridge.loadItemIntoComposer || bridge.loadFormFromItem;
          if (item && loadFn) {
            loadFn(parsed.kind || 'articles', item);
            bridge.toast?.(`Loaded "${name}" into Studio Editor ✓`, 'ok');
            return;
          }
        }
        const ed = bridge.activeEditor?.();
        if (ed) {
          ed.innerHTML = name.endsWith('.html') ? text : `<p>${escapeHtml(text).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
          bridge.switchStudioTab?.('compose');
          bridge.toast?.(`Opened "${name}" into Editor ✓`, 'ok');
        }
      } catch (err) {
        bridge.toast?.(err.message, 'error');
      }
    }

    async function setupSeaLionModel() {
      const logEl = $('#local-ai-setup-log');
      if (logEl) {
        logEl.classList.remove('hidden');
        logEl.textContent = 'Checking MacBook disk & preparing SEA-LION v5 Nemotron 4B...';
      }
      try {
        const url = `${getBridgeBase()}/api/local/ai/setup-sealion`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
          body: JSON.stringify({ model: getModelName() })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Setup failed (${res.status})`);
        }
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('ndjson') && res.body) {
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let tail = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            tail += dec.decode(value, { stream: true });
            const lines = tail.split('\n');
            tail = lines.pop() || '';
            for (const line of lines) {
              if (!line.trim()) continue;
              try {
                const j = JSON.parse(line);
                if (j.error) throw new Error(j.error);
                const pct = j.total ? ` (${Math.round(((j.completed || 0) / j.total) * 100)}%)` : '';
                if (logEl) logEl.textContent = `🦁 ${j.status || 'Downloading SEA-LION v5 Nemotron 4B'}${pct}`;
              } catch (e) {
                if (e.message && !e.message.includes('JSON')) throw e;
              }
            }
          }
        } else {
          const data = await res.json().catch(() => ({}));
          if (logEl) logEl.textContent = `✓ Model ready: ${data.model || 'sea-lion-v5-4b'}`;
        }
        bridge.toast?.('🦁 SEA-LION v5 Nemotron 4B အသင့်ဖြစ်ပါပြီ ✓', 'ok');
        await refreshStatusAndFiles();
      } catch (err) {
        if (logEl) logEl.textContent = `⚠️ ${err.message}`;
        bridge.toast?.(err.message, 'error');
      }
    }

    function getSelectedOrArticleText() {
      const sel = window.getSelection()?.toString()?.trim();
      if (sel && sel.length > 8) return { text: sel, isSelection: true };
      const ed = bridge.activeEditor?.();
      const raw = (ed?.innerText || '').trim();
      return { text: raw.slice(0, 7500), isSelection: false };
    }

    async function runLocalAiChat(customUserPrompt, systemOverride = '') {
      if (aiBusy) return;
      const outBox = $('#local-ai-output');
      const metaBox = $('#local-ai-meta');
      const promptInput = $('#local-ai-prompt-input');
      const useCtx = $('#local-ai-use-context')?.checked !== false;

      let userText = (customUserPrompt ?? promptInput?.value ?? '').trim();
      if (!userText && !useCtx) return bridge.toast?.('AI ကို မေးမြန်းလိုသော စာသားရိုက်ထည့်ပါ', 'info');

      const { text: docText, isSelection } = getSelectedOrArticleText();
      if (!userText) userText = 'Summarize this manuscript concisely in Burmese and English.';
      else if (useCtx && !customUserPrompt && docText) {
        userText = `${userText}\n\n[${isSelection ? 'Selected Excerpt' : 'Current Manuscript Context'}]\n${docText}`;
      }

      const model = getModelName();
      cfg.model = model;
      cfg.bridgeUrl = getBridgeBase();
      saveConfig(cfg);

      const messages = [
        {
          role: 'system',
          content: systemOverride || 'You are Htet Studio Local AI running SEA-LION v5 Nemotron 4B on the author’s MacBook. Support formal Myanmar Unicode and English research writing accurately.'
        },
        { role: 'user', content: userText }
      ];

      aiBusy = true;
      if (outBox) outBox.textContent = `🦁 ${model} စဉ်းစားနေပါသည် (Running on MacBook)...`;
      if (metaBox) metaBox.textContent = '';

      try {
        let data;
        if (lastStatus?.direct?.ok && !lastStatus?.bridgeVersion) {
          // Direct loopback Ollama / OpenAI fallback without Node bridge
          const d = lastStatus.direct;
          const t0 = Date.now();
          if (d.provider === 'ollama-direct') {
            const r = await fetch(`${d.base}/api/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, messages, stream: false })
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || 'Direct Ollama error');
            data = { reply: j.message?.content || '', model: j.model || model, durationMs: Date.now() - t0 };
          } else {
            const r = await fetch(`${d.base}/v1/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, messages, stream: false })
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error?.message || 'Direct local AI error');
            data = { reply: j.choices?.[0]?.message?.content || '', model: j.model || model, durationMs: Date.now() - t0 };
          }
        } else {
          data = await fetchLocalBridge('/api/local/ai/chat', {
            method: 'POST',
            timeoutMs: 120000,
            body: JSON.stringify({ model, messages })
          });
        }
        lastAiReply = data.reply || '(Empty response)';
        if (outBox) outBox.textContent = lastAiReply;
        if (metaBox) metaBox.textContent = `Model: ${data.model || model} · ${((data.durationMs || 0) / 1000).toFixed(1)}s · 100% Local Private`;
      } catch (err) {
        if (outBox) outBox.textContent = `⚠️ ${err.message}`;
        bridge.toast?.(err.message, 'error');
      } finally {
        aiBusy = false;
      }
    }

    function init() {
      if ($('#local-bridge-url-input')) $('#local-bridge-url-input').value = cfg.bridgeUrl;
      if ($('#local-ai-use-context')) $('#local-ai-use-context').checked = cfg.useArticleContext;

      $('#local-bridge-url-input')?.addEventListener('change', () => {
        cfg.bridgeUrl = getBridgeBase();
        saveConfig(cfg);
        refreshStatusAndFiles();
      });
      $('#local-ai-model-select')?.addEventListener('change', () => {
        cfg.model = getModelName();
        saveConfig(cfg);
      });
      $('#local-ai-custom-model')?.addEventListener('change', (e) => {
        const v = e.target.value.trim();
        if (v) { cfg.model = v; saveConfig(cfg); }
      });

      $('#btn-local-refresh')?.addEventListener('click', refreshStatusAndFiles);
      $('#btn-local-pick-folder')?.addEventListener('click', async () => {
        if (!window.showDirectoryPicker) return bridge.toast?.('Browser Directory Picker ကို Desktop Chrome/Safari/Edge တွင်သာ ပံ့ပိုးပါသည် — Node Bridge ကို အသုံးပြုပါ', 'info');
        try {
          dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
          bridge.toast?.(`📁 Folder "${dirHandle.name}" ချိတ်ဆက်ပြီး ✓`, 'ok');
          refreshStatusAndFiles();
        } catch (err) {
          if (err?.name !== 'AbortError') bridge.toast?.(err.message, 'error');
        }
      });

      $('#btn-local-save-draft')?.addEventListener('click', () => syncActiveDraftToMac(['local']));
      $('#btn-local-export-web')?.addEventListener('click', () => syncActiveDraftToMac(['local', 'web']));
      $('#btn-local-sync-cloud')?.addEventListener('click', syncAllCloudToMac);
      $('#btn-local-start-ollama')?.addEventListener('click', async () => {
        try {
          await fetchLocalBridge('/api/local/ai/start-ollama', { method: 'POST', timeoutMs: 12000, body: '{}' });
          bridge.toast?.('Ollama Daemon စတင်ပြီးပါပြီ ✓', 'ok');
          refreshStatusAndFiles();
        } catch (err) { bridge.toast?.(err.message, 'error'); }
      });
      $('#btn-local-setup-sealion')?.addEventListener('click', setupSeaLionModel);

      $('#btn-copy-local-setup-cmd')?.addEventListener('click', () => {
        const cmd = 'node ~/HtetStudioLocal/bridge/server.mjs';
        navigator.clipboard?.writeText(cmd);
        bridge.toast?.('Copied start command ✓', 'ok');
      });
      $('#btn-copy-sealion-pull-cmd')?.addEventListener('click', () => {
        const cmd = 'ollama pull hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M';
        navigator.clipboard?.writeText(cmd);
        bridge.toast?.('Copied SEA-LION v5 pull command ✓', 'ok');
      });

      $('#local-zone-filter')?.addEventListener('change', (e) => {
        cfg.activeZone = e.target.value;
        saveConfig(cfg);
        refreshStatusAndFiles();
      });

      $('#local-files-list')?.addEventListener('click', async (e) => {
        const ld = e.target.closest('[data-local-load-name]');
        if (ld) {
          return openLocalFileIntoEditor(ld.getAttribute('data-local-load-zone'), ld.getAttribute('data-local-load-name'));
        }
        const dl = e.target.closest('[data-local-del-name]');
        if (dl && window.confirm(`Delete ${dl.getAttribute('data-local-del-name')} from MacBook folder?`)) {
          try {
            await fetchLocalBridge(`/api/local/file?zone=${encodeURIComponent(dl.getAttribute('data-local-del-zone'))}&name=${encodeURIComponent(dl.getAttribute('data-local-del-name'))}`, { method: 'DELETE' });
            refreshStatusAndFiles();
          } catch (err) { bridge.toast?.(err.message, 'error'); }
        }
      });

      // Quick AI editorial buttons
      document.querySelectorAll('[data-local-ai-task]').forEach(btn => {
        btn.addEventListener('click', () => {
          const taskId = btn.getAttribute('data-local-ai-task');
          const spec = TASK_PROMPTS[taskId];
          if (!spec) return;
          const { text } = getSelectedOrArticleText();
          if (!text) return bridge.toast?.('Compose Editor ထဲတွင် စာသားအနည်းငယ် ထည့်သွင်းပြီးမှ Run ပါ', 'info');
          const isMm = /[\u1000-\u109F]/.test(text);
          runLocalAiChat(spec.buildUser(text, isMm), spec.system);
        });
      });

      $('#btn-local-ai-run')?.addEventListener('click', () => runLocalAiChat(null));
      $('#btn-local-ai-copy')?.addEventListener('click', () => {
        if (!lastAiReply) return;
        navigator.clipboard?.writeText(lastAiReply);
        bridge.toast?.('AI Output copied ✓', 'ok');
      });
      $('#btn-local-ai-insert')?.addEventListener('click', () => {
        if (!lastAiReply) return;
        const html = `<p>${escapeHtml(lastAiReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
        bridge.switchStudioTab?.('compose');
        bridge.insertHtmlAtCursor?.(html);
        bridge.toast?.('Inserted AI text into Editor ✓', 'ok');
      });

      // Composer quick shortcut button opens Local + AI tab
      $('#tb-local-ai-btn')?.addEventListener('click', () => {
        bridge.switchStudioTab?.('local');
        setTimeout(() => $('#local-ai-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      });

      // Non-blocking initial status check
      setTimeout(() => refreshStatusAndFiles().catch(() => {}), 800);
    }

    init();
    return { refreshStatusAndFiles, syncActiveDraftToMac, syncAllCloudToMac };
  }

  global.HtetStudioLocal = { buildStudioLocalController, DEFAULT_SEALION_MODEL };
})(window);
