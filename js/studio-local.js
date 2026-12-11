/**
 * Htet Studio — MacBook Local + Cloud + Web Sync, Compose AI Copilot & Supervisor,
 * English Analysis Suite (8 Modes + UK/US + Harper/LT/Vale/BGE-M3),
 * and Curated Local Model Library (SEA-LION v5, Qwen 3.5, Gemma 4, GPT-OSS, BGE-M3).
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'htet_studio_local_cfg_v1';
  const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:4891';
  const DEFAULT_SEALION_MODEL = 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M';

  const LOCAL_MODEL_CATALOG = [
    { id: 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', label: '🦁 SEA-LION v5 Nemotron 4B', size: '5.3 GB', role: 'Burmese + English + SEA Research', ramOk16: true },
    { id: 'qwen3.5:0.8b', label: 'Qwen 3.5 0.8B', size: '1.2–1.3 GB', role: 'Category, Tag & Quick Summary', ramOk16: true },
    { id: 'qwen3.5:2b', label: 'Qwen 3.5 2B', size: '2.7–3.1 GB', role: 'Basic Text & Meta Extraction', ramOk16: true },
    { id: 'qwen3.5:4b', label: 'Qwen 3.5 4B', size: '3.3–4 GB', role: 'Lightweight Editorial Assistant', ramOk16: true },
    { id: 'gemma4:e2b', label: 'Gemma 4 E2B (128K)', size: '4.6–7.5 GB', role: 'Bilingual Analysis & Translation', ramOk16: true },
    { id: 'qwen3.5:9b', label: 'Qwen 3.5 9B', size: '6.6–7.6 GB', role: 'Article & Research Analysis', ramOk16: true },
    { id: 'gemma4:12b', label: 'Gemma 4 12B', size: '7.7–8 GB', role: 'General Editorial Analysis', ramOk16: true },
    { id: 'bge-m3:567m', label: 'BGE-M3 567M (Embeddings)', size: '1.2 GB', role: 'Semantic Search & Related Posts', ramOk16: true, embeddingOnly: true },
    { id: 'gpt-oss:20b', label: 'OpenAI GPT-OSS 20B (128K)', size: '14 GB', role: 'Deep Reasoning & Structured JSON', ramOk16: false },
    { id: 'gemma4:26b', label: 'Gemma 4 26B', size: '16–19 GB', role: 'Advanced Manuscript Review', ramOk16: false },
    { id: 'qwen3.5:27b', label: 'Qwen 3.5 27B', size: '17–20 GB', role: 'Research & Argumentation', ramOk16: false },
    { id: 'gemma4:31b', label: 'Gemma 4 31B', size: '19–20 GB', role: 'Advanced Language Analysis', ramOk16: false },
    { id: 'gpt-oss:120b', label: 'OpenAI GPT-OSS 120B', size: '65 GB', role: 'High-Memory Research Workstation', ramOk16: false }
  ];

  const TASK_PROMPTS = {
    translate: {
      system: 'You are an expert bilingual Myanmar (Burmese Unicode) and English academic translator. Preserve scholarly nuance cleanly without extra chatter.',
      buildUser: (txt, isMm) => isMm
        ? `Translate the following Burmese academic text into natural, publication-ready scholarly English:\n\n${txt}`
        : `Translate the following English text into fluent, formal Burmese (Myanmar Unicode) academic prose:\n\n${txt}`
    },
    proofread: {
      system: 'You are an academic copyeditor fluent in Myanmar Unicode and English. Improve spelling, grammar, clarity, and academic flow while preserving author voice.',
      buildUser: (txt) => `Proofread and refine the following passage, then summarize key improvements:\n\n${txt}`
    },
    abstract: {
      system: 'You are Htet Studio research assistant. Produce concise, publication-grade bilingual abstracts and academic keywords.',
      buildUser: (txt) => `From this manuscript excerpt, write:\n1. Burmese Abstract (အကျဉ်းချုပ်)\n2. English Abstract\n3. 6–8 Academic Keywords:\n\n${txt}`
    },
    methodology: {
      system: 'You specialize in feminist media studies, qualitative research design, and critical social inquiry.',
      buildUser: (txt) => `Analyze or organize the Research Methodology, Theoretical Framework, Data Sources, and Research Limitations cleanly:\n\n${txt}`
    }
  };

  const ENGLISH_COPILOT_TASKS = {
    academic_writing: {
      label: 'Academic Writing Analysis',
      system: 'You are an academic journal peer reviewer specializing in scholarly prose quality.',
      buildPrompt: (enTxt) => `Perform an Academic Writing Analysis of this English manuscript (thesis clarity, academic register, scholarly objectivity, paragraph cohesion, and concrete recommendations):\n\n${enTxt}`
    },
    grammar_syntax: {
      label: 'Grammar & Syntax',
      system: 'You are an expert English copyeditor focused strictly on grammar, sentence syntax, tense consistency, subject-verb agreement, and punctuation.',
      buildPrompt: (enTxt) => `List any Grammar & Syntax errors (quote original snippet -> corrected version + brief reason):\n\n${enTxt}`
    },
    argument_logic: {
      label: 'Argument & Logical Analysis',
      system: 'You are a critical theorist and logic reviewer evaluating claims, warrants, evidence sufficiency, and counter-arguments.',
      buildPrompt: (enTxt) => `Conduct an Argument & Logical Analysis: identify core claims, evidence gaps, logical leaps, or unaddressed counterarguments:\n\n${enTxt}`
    },
    vocab_tone: {
      label: 'Vocabulary & Tone Analysis',
      system: 'You evaluate lexical precision, academic register, hedging balance, and unintended informality.',
      buildPrompt: (enTxt) => `Analyze Vocabulary & Tone: highlight weak/informal phrasing and suggest precise academic alternatives:\n\n${enTxt}`
    },
    methodology_review: {
      label: 'Research Methodology Review',
      system: 'You review research methodologies, analytical frameworks, scope boundaries, and validity limitations.',
      buildPrompt: (enTxt, payload) => `Review this Research Methodology for rigor, alignment with research questions, reproducibility, and limitations:\n\n[Methodology Fields]\n${payload.methodology_mm || ''}\n${payload.methodology_en || ''}\n\n[Body Excerpt]\n${enTxt.slice(0, 3500)}`
    },
    english_refine: {
      label: 'Academic English Refinement',
      system: 'Rewrite the provided English passage into polished, publication-grade academic English preserving all facts, citations, and meaning. Output ONLY the refined prose.',
      buildPrompt: (enTxt) => `Refine the following text into publication-ready academic English:\n\n${enTxt}`
    },
    uk_us_check: {
      label: 'British / American English Consistency',
      system: 'You check dialect consistency between British English (en-GB) and American English (en-US).',
      buildPrompt: (enTxt) => `Identify all British vs American spelling/lexical inconsistencies in this text and recommend unifying to one standard:\n\n${enTxt}`
    },
    mm_en_review: {
      label: 'Myanmar–English Translation Review',
      system: 'You are a bilingual Burmese–English scholarly reviewer comparing semantic fidelity, nuance, cultural idioms, and completeness between source Burmese and English translation.',
      buildPrompt: (_enTxt, _payload, mmTxt, enFull) => `Compare the Burmese original and English version for translation fidelity, omissions, or nuance shifts:\n\n[Burmese MM]\n${mmTxt.slice(0, 3000)}\n\n[English EN]\n${enFull.slice(0, 3000)}`
    }
  };

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stripThinkingBlocks(txt) {
    return String(txt || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  }

  function extractJsonBlock(txt) {
    const clean = stripThinkingBlocks(txt).replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('AI response did not contain valid JSON.');
    return JSON.parse(clean.slice(start, end + 1));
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
    let lastCopilotReply = '';
    let aiBusy = false;

    const getBridgeBase = () => String($('#local-bridge-url-input')?.value || cfg.bridgeUrl || DEFAULT_BRIDGE_URL).replace(/\/+$/, '');
    const getModelName = () => {
      const activeTabSel = $('#copilot-model-select') && document.activeElement === $('#copilot-model-select')
        ? $('#copilot-model-select').value
        : '';
      return String(activeTabSel || $('#local-ai-model-select')?.value || $('#copilot-model-select')?.value || $('#local-ai-custom-model')?.value || cfg.model || DEFAULT_SEALION_MODEL).trim();
    };

    async function runNdjsonStream(url, opts = {}, meta = {}) {
      if (typeof global.HtetStudioProgress?.consumeNdjsonStream === 'function') {
        return global.HtetStudioProgress.consumeNdjsonStream(url, opts, meta);
      }
      const inlineEl = meta.inlineEl || null;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 600000);
      const task = global.HtetStudioProgress?.startTask?.({ title: meta.title || 'Working...', icon: meta.icon || '⚡', detail: 'Connecting...', pct: 2, onCancel: () => ctrl.abort() });
      const drawInline = (pct, phase, detail = '', done = false, err = false) => {
        if (!inlineEl) return;
        inlineEl.classList.remove('hidden');
        const p = Math.max(0, Math.min(100, Number(pct) || 0));
        inlineEl.innerHTML = `<div class="space-y-1.5"><div class="flex items-center justify-between gap-2 text-xs"><span class="font-semibold text-charcoal truncate">${escapeHtml(phase || 'Processing...')}</span><span class="font-mono font-bold ${err ? 'text-rose-600' : done ? 'text-emerald-600' : 'text-vermilion'}">${p.toFixed(1)}%</span></div><div class="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"><div class="h-full rounded-full ${err ? 'bg-rose-500' : done ? 'bg-emerald-500' : 'bg-vermilion'}" style="width:${p.toFixed(1)}%"></div></div>${detail ? `<div class="text-[11px] font-mono text-muted truncate">${escapeHtml(detail)}</div>` : ''}</div>`;
      };
      drawInline(2, 'Connecting to Mac Bridge...');
      try {
        const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio', ...(opts.headers || {}) } });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('ndjson')) {
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
          task?.complete?.(json.message || 'Completed ✓', json.size || 0);
          drawInline(100, json.message || 'Completed ✓', '', true, false);
          return json;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        let finalDone = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let ev = null;
            try { ev = JSON.parse(line); } catch {}
            if (!ev) continue;
            if (ev.type === 'error' || ev.error) throw new Error(ev.error || ev.message || 'Operation failed');
            if (ev.type === 'done') finalDone = ev;
            else {
              task?.update?.({ pct: ev.pct, loadedBytes: ev.loadedBytes, totalBytes: ev.totalBytes, phase: ev.phase || ev.status, detail: ev.detail, indeterminate: false });
              drawInline(ev.pct ?? 50, ev.phase || ev.status || 'Working...', ev.detail || '');
            }
          }
        }
        if (buf.trim()) {
          try {
            const ev = JSON.parse(buf.trim());
            if (ev.type === 'error' || ev.error) throw new Error(ev.error || ev.message);
            if (ev.type === 'done') finalDone = ev;
          } catch (err) { if (err && !/JSON/i.test(err.message)) throw err; }
        }
        const msg = finalDone?.message || 'Completed ✓';
        task?.complete?.(msg, finalDone?.size || 0);
        drawInline(100, msg, '', true, false);
        return finalDone || { ok: true };
      } catch (err) {
        task?.fail?.(err.message);
        drawInline(0, `⚠️ ${err.message}`, '', false, true);
        throw err;
      } finally { clearTimeout(t); }
    }

    async function fetchLocalBridge(path, opts = {}) {
      const url = `${getBridgeBase()}${path}`;
      const ctrl = new AbortController();
      const timeoutMs = opts.timeoutMs || 8000;
      const timer = setTimeout(() => ctrl.abort(new Error(`Local Bridge request timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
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
      } catch (err) {
        if (err?.name === 'AbortError' || /abort/i.test(String(err))) {
          throw new Error(typeof ctrl.signal.reason === 'string'
            ? ctrl.signal.reason
            : (ctrl.signal.reason?.message || 'MacBook AI request timed out — try again or use a faster model.'));
        }
        throw err;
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
      if (navDot) navDot.className = `w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`;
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

    function normalizeOllamaTag(id) {
      const s = String(id || '').trim().toLowerCase();
      return s && !s.includes(':') ? `${s}:latest` : s;
    }

    function getInstalledModelIds(st) {
      const set = new Set();
      (st?.runtimes?.ollama?.models || []).forEach(m => {
        if (m && m.name && (m.sizeGb === null || m.sizeGb === undefined || Number(m.sizeGb) > 0)) {
          set.add(normalizeOllamaTag(m.name));
        }
      });
      (st?.runtimes?.openaiLocal?.models || []).forEach(m => m?.name && set.add(normalizeOllamaTag(m.name)));
      (st?.direct?.models || []).forEach(id => id && set.add(normalizeOllamaTag(id)));
      return set;
    }

    function hasExactModel(installedSet, modelId) {
      return installedSet.has(normalizeOllamaTag(modelId));
    }

    function renderModelSelector(status) {
      const installed = getInstalledModelIds(status);
      const rawNames = [
        ...(status?.runtimes?.ollama?.models || []).map(m => m.name),
        ...(status?.runtimes?.openaiLocal?.models || []).map(m => m.name),
        ...(status?.direct?.models || [])
      ].filter(Boolean);
      const uniqueInstalled = Array.from(new Set(rawNames));
      const list = [];
      uniqueInstalled.forEach(id => list.push({ id, label: `✓ ${id} (Installed · Ready)` }));
      LOCAL_MODEL_CATALOG.forEach(m => {
        if (!hasExactModel(installed, m.id) && !m.embeddingOnly) {
          list.push({ id: m.id, label: `${m.label} (${m.size} · Not Downloaded)` });
        }
      });

      const optionsHtml = list.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`).join('');
      const prev = cfg.model || DEFAULT_SEALION_MODEL;
      ['#local-ai-model-select', '#copilot-model-select'].forEach(selId => {
        const el = $(selId);
        if (!el) return;
        el.innerHTML = optionsHtml;
        if (list.some(m => m.id === prev)) el.value = prev;
        else if (list[0]) el.value = list[0].id;
      });
      populateTranslatorSelect(status, uniqueInstalled);
    }

    const DEDICATED_TRANSLATORS = [
      { value: 'task:mytranslation', label: '🌐 MyTranslation 300M Base (Formal/Spoken MM ↔ EN)', hfDir: 'models/MyTranslation_300M_Base' },
      { value: 'task:myanmartranslator', label: '🌐 MyanmarTranslator-210M-Pro (MM ↔ EN Fast)', hfDir: 'models/MyanmarTranslator-210M-Pro' },
      { value: 'task:m2m100', label: '⚡ M2M100 418M CT2 INT8 (CPU MM ↔ EN)', hfDir: 'models/m2m100-418M-ct2-int8' },
      { value: 'task:nllb200', label: '🌾 NLLB-200 600M INT8 (MM · EN · Shan SHN)', hfDir: 'models/nllb-200-distilled-600M-ct2-int8' },
      { value: 'task:migmt', label: '🎓 MIG-MT 2.5B (High-Accuracy EN → MM)', hfDir: 'models/mig-mt-2.5b-eng-mya' },
      { value: 'task:s2w', label: '📜 myX-TransStyle S2W (Spoken → Formal MM)', hfDir: 'models/myX-TransStyle-S2W' },
      { value: 'task:w2s', label: '🎙️ myX-TransStyle W2S (Written → Spoken MM)', hfDir: 'models/myX-TransStyle-W2S' },
      { value: 'task:style-classify', label: '🔍 myX-StyleClassifier (Check Formal/Spoken)', hfDir: 'models/myX-StyleClassifier' }
    ];

    function populateTranslatorSelect(status, installedLlms = []) {
      const sel = $('#translator-model-select');
      if (!sel) return;
      const curVal = sel.value;
      const dirs = new Set(status?.ttsInfo?.installedDirs || []);
      const llmOpts = (installedLlms.length ? installedLlms : [DEFAULT_SEALION_MODEL, 'gemma4:e2b', 'qwen3.5:4b']).map(id => {
        const installedTag = installedLlms.includes(id) ? '✓ Installed' : 'LLM';
        return `<option value="llm:${escapeHtml(id)}">🧠 ${escapeHtml(id.split('/').pop())} (${installedTag})</option>`;
      }).join('');
      const nmtOpts = DEDICATED_TRANSLATORS.map(t => {
        const has = dirs.has(t.hfDir);
        return `<option value="${escapeHtml(t.value)}">${escapeHtml(t.label)}${has ? ' ✓' : ''}</option>`;
      }).join('');
      sel.innerHTML = `<optgroup label="Local LLMs (Nuanced Academic Translation)">${llmOpts}</optgroup><optgroup label="Specialized Neural Translators &amp; Style Engines">${nmtOpts}</optgroup>`;
      if (curVal && Array.from(sel.options).some(o => o.value === curVal)) sel.value = curVal;
      else if (sel.options[0]) sel.selectedIndex = 0;
    }

    function renderCatalogAndEngines(status) {
      const installed = getInstalledModelIds(status);
      const grid = $('#local-model-catalog-grid');
      if (grid) {
        grid.innerHTML = LOCAL_MODEL_CATALOG.map(m => {
          const has = hasExactModel(installed, m.id);
          return `
            <div class="p-3 rounded-2xl bg-cream border border-hairline flex flex-col justify-between gap-2">
              <div class="space-y-1">
                <div class="flex items-start justify-between gap-2">
                  <span class="font-bold text-charcoal">${escapeHtml(m.label)}</span>
                  <div class="flex items-center gap-1 shrink-0">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${has ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-card border border-hairline text-muted'}">${has ? '✓ Downloaded' : 'Not Downloaded'}</span>
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-mono ${m.ramOk16 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}">${escapeHtml(m.size)}</span>
                  </div>
                </div>
                <div class="text-[11px] text-muted">${escapeHtml(m.role)}</div>
                ${!m.ramOk16 ? '<div class="text-[10px] text-amber-700 dark:text-amber-300 font-semibold">⚠️ Heavy model — needs >16GB RAM / workstation</div>' : ''}
              </div>
              <div class="flex items-center justify-between gap-2 pt-1 border-t border-hairline/60">
                <code class="text-[10px] font-mono text-muted truncate">${escapeHtml(m.id)}</code>
                <div class="flex items-center gap-1 shrink-0">
                  ${has ? `<button type="button" data-use-model="${escapeHtml(m.id)}" class="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer">Use</button>`
                        : `<button type="button" data-pull-model="${escapeHtml(m.id)}" class="px-2 py-1 rounded-lg bg-charcoal text-ivory text-[10px] font-bold cursor-pointer">⬇ Pull</button>`}
                </div>
              </div>
            </div>`;
        }).join('');
      }

      const engBox = $('#local-english-engines-status');
      if (engBox) {
        const eng = status?.engines || {};
        const bridgeConnected = Boolean(lastStatus && !lastStatus.direct);
        const items = [
          {
            name: 'Htet Studio Built-In Engine (Grammar + UK/US + SEO + Supervisor)',
            ok: true,
            statusLabel: 'Active ✓ (Browser 0ms)',
            actionAttr: '',
            actionLabel: ''
          },
          {
            name: 'Harper Offline Grammar (Rust/WASM · harper.js)',
            ok: Boolean(eng.harper?.available),
            statusLabel: eng.harper?.available ? 'Installed in engines/ ✓' : 'Not Installed',
            actionAttr: eng.harper?.available ? '' : 'data-engine-install="harper"',
            actionLabel: '⬇ 1-Click Install on Mac'
          },
          {
            name: 'LanguageTool Local HTTP Server',
            ok: Boolean(eng.languageTool?.available),
            statusLabel: eng.languageTool?.available
              ? `Running (${eng.languageTool.url}) ✓`
              : (eng.languageTool?.binaryAvailable ? 'Installed (Stopped)' : 'Not Installed'),
            actionAttr: eng.languageTool?.available
              ? ''
              : (eng.languageTool?.binaryAvailable ? 'data-engine-install="start-languagetool"' : 'data-engine-install="languagetool"'),
            actionLabel: eng.languageTool?.binaryAvailable ? '▶ 1-Click Start Server' : '⬇ 1-Click Install & Start'
          },
          {
            name: 'Vale Editorial Style Linter',
            ok: Boolean(eng.vale?.available),
            statusLabel: eng.vale?.available ? 'Installed (CLI) ✓' : 'Not Installed',
            actionAttr: eng.vale?.available ? '' : 'data-engine-install="vale"',
            actionLabel: '⬇ 1-Click Install on Mac'
          },
          {
            name: 'BGE-M3 Semantic Search Embeddings (Ollama)',
            ok: Boolean(status?.hasBgeM3),
            statusLabel: status?.hasBgeM3 ? 'Ready (bge-m3:567m) ✓' : '1.2 GB · Not Downloaded',
            actionAttr: status?.hasBgeM3 ? '' : 'data-engine-pull-ollama="bge-m3:567m"',
            actionLabel: '⬇ 1-Click Pull (1.2 GB)'
          }
        ];
        engBox.innerHTML = items.map(x => `
          <div class="p-3 rounded-2xl bg-cream border border-hairline flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="font-bold text-charcoal">${escapeHtml(x.name)}</div>
              <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${x.ok ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-card border border-hairline text-muted'}">${escapeHtml(x.statusLabel)}</span>
            </div>
            ${x.actionAttr ? `<button type="button" ${x.actionAttr} ${bridgeConnected ? '' : 'title="Start Mac Bridge first"'} class="px-3 py-1.5 rounded-xl bg-charcoal text-ivory text-[11px] font-bold cursor-pointer hover:opacity-95 shrink-0">${escapeHtml(x.actionLabel)}</button>` : ''}
          </div>
        `).join('');
      }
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
            seaLionBadge.textContent = '🦁 SEA-LION v5 4B Ready ✓';
          } else {
            seaLionBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30';
            seaLionBadge.textContent = st.localGgufs?.length
              ? `GGUF Found (${st.localGgufs[0].name})`
              : 'SEA-LION v5 Not Pulled Yet';
          }
        }
        if (setupHintEl) setupHintEl.classList.add('hidden');
        renderModelSelector(st);
        renderCatalogAndEngines(st);

        const filesRes = await fetchLocalBridge(`/api/local/files?zone=${encodeURIComponent(cfg.activeZone || 'all')}`);
        renderFilesList(filesRes.files || []);
      } catch {
        const direct = await checkDirectOllama();
        if (direct.ok) {
          lastStatus = { direct };
          updateAiStatusBadge(true, `Direct Local AI (${direct.base.replace('http://', '')})`);
          renderModelSelector({ direct });
          renderCatalogAndEngines({ direct });
          if (setupHintEl) setupHintEl.classList.remove('hidden');
        } else if (dirHandle) {
          updateAiStatusBadge(true, `Mac Folder Linked (${dirHandle.name})`);
          renderModelSelector({});
          renderCatalogAndEngines({});
        } else {
          lastStatus = null;
          updateAiStatusBadge(false, 'Local Bridge Offline (Start on MacBook)');
          renderModelSelector({});
          renderCatalogAndEngines({});
          if (setupHintEl) setupHintEl.classList.remove('hidden');
          if (fileListEl && !dirHandle) {
            fileListEl.innerHTML = '<p class="text-[11px] text-muted py-4 text-center">MacBook တွင် <code>~/HtetStudioLocal/Start-Htet-Local.command</code> ကို ဖွင့်ပါ (သို့) Browser Folder Picker ဖြင့် Folder ကို ချိတ်ဆက်ပါ။</p>';
          }
        }
      }
    }

    function renderFilesList(files) {
      const box = $('#local-files-list');
      if (!box) return;
      if (!files.length) {
        box.innerHTML = '<p class="text-[11px] text-muted py-4 text-center">ဤ Zone ထဲတွင် ဖိုင်မရှိသေးပါ — "Sync Active Draft" သို့မဟုတ် "Mirror Cloud D1" ဖြင့် စတင်သိမ်းဆည်းနိုင်ပါသည်။</p>';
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

    async function callAiChat(messages, modelOverride = '', chatOpts = {}) {
      const model = modelOverride || getModelName();
      const onToken = typeof chatOpts.onToken === 'function' ? chatOpts.onToken : null;
      const t0 = Date.now();

      if (lastStatus?.direct?.ok && !lastStatus?.bridgeVersion) {
        const d = lastStatus.direct;
        if (d.provider === 'ollama-direct') {
          const payload = {
            model,
            messages,
            stream: Boolean(onToken),
            keep_alive: '15m',
            options: { temperature: 0.4, num_ctx: chatOpts.numCtx || 4096, ...(chatOpts.numPredict ? { num_predict: chatOpts.numPredict } : {}) }
          };
          if (typeof chatOpts.think === 'boolean') payload.think = chatOpts.think;
          if (chatOpts.format === 'json') payload.format = 'json';
          const r = await fetch(`${d.base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Direct Ollama error'); }
          if (onToken && r.body) {
            const reader = r.body.getReader(), dec = new TextDecoder();
            let buf = '', acc = '';
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += dec.decode(value, { stream: true });
              const lines = buf.split('\n'); buf = lines.pop() || '';
              for (const ln of lines) {
                if (!ln.trim()) continue;
                try { const j = JSON.parse(ln); if (j.message?.content) { acc += j.message.content; onToken(stripThinkingBlocks(acc)); } } catch {}
              }
            }
            return { reply: stripThinkingBlocks(acc), model, durationMs: Date.now() - t0 };
          }
          const j = await r.json();
          return { reply: stripThinkingBlocks(j.message?.content || ''), model: j.model || model, durationMs: Date.now() - t0 };
        }
        const r = await fetch(`${d.base}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, stream: false })
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || 'Direct local AI error');
        return { reply: stripThinkingBlocks(j.choices?.[0]?.message?.content || ''), model: j.model || model, durationMs: Date.now() - t0 };
      }

      // Via Mac Bridge with streaming support + 10-minute generous ceiling so M2 never aborts mid-generation
      const ctrl = new AbortController();
      const timeoutMs = chatOpts.timeoutMs || 600000;
      const timer = setTimeout(() => ctrl.abort(new Error('MacBook AI timed out after 10 minutes.')), timeoutMs);
      try {
        const useStream = Boolean(onToken);
        const res = await fetch(`${getBridgeBase()}/api/local/ai/chat`, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
          body: JSON.stringify({
            model,
            messages,
            stream: useStream,
            think: chatOpts.think,
            format: chatOpts.format,
            numCtx: chatOpts.numCtx || 4096,
            numPredict: chatOpts.numPredict
          })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `AI Bridge HTTP ${res.status}`);
        }
        if (useStream && res.body && (res.headers.get('content-type') || '').includes('ndjson')) {
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let tail = '', acc = '', thinkingAcc = '';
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
                if (j.message?.thinking) thinkingAcc += j.message.thinking;
                if (j.message?.content) acc += j.message.content;
                const clean = stripThinkingBlocks(acc);
                if (clean) onToken(clean);
                else if (thinkingAcc) onToken(`💭 Thinking (${thinkingAcc.length} chars)...`);
              } catch (e) {
                if (e.message && !e.message.includes('JSON')) throw e;
              }
            }
          }
          return { reply: stripThinkingBlocks(acc), model, durationMs: Date.now() - t0 };
        }
        const data = await res.json();
        return { ...data, reply: stripThinkingBlocks(data.reply || '') };
      } catch (err) {
        if (err?.name === 'AbortError' || /abort/i.test(String(err))) {
          throw new Error(typeof ctrl.signal.reason === 'string'
            ? ctrl.signal.reason
            : (ctrl.signal.reason?.message || 'MacBook AI generation took too long — try Qwen 3.5 0.8B/2B/4B or shorter excerpt.'));
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    }

    async function pullOllamaModel(modelRef, route = '/api/local/ai/pull') {
      const logEl = $('#local-ai-setup-log');
      if (logEl) {
        logEl.classList.remove('hidden');
        logEl.textContent = `Preparing ${modelRef}...`;
      }
      const pullCtrl = new AbortController();
      const progTask = global.HtetStudioProgress?.startTask({
        title: `Downloading ${modelRef}`,
        icon: '⬇️',
        detail: 'Connecting to Ollama / Hugging Face...',
        pct: 2,
        indeterminate: false,
        onCancel: () => pullCtrl.abort(),
        onChange: (snap) => {
          if (logEl && global.HtetStudioProgress?.renderInlineProgress) {
            global.HtetStudioProgress.renderInlineProgress(logEl, snap);
          }
        }
      });
      setTimeout(() => global.HtetStudioProgress?.refreshRemoteJobs?.(), 450);
      try {
        const res = await fetch(`${getBridgeBase()}${route}`, {
          method: 'POST',
          signal: pullCtrl.signal,
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
          body: JSON.stringify({ model: modelRef })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Pull failed (${res.status})`);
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
                const pctNum = j.total ? ((j.completed || 0) / j.total) * 100 : undefined;
                progTask?.update({
                  loadedBytes: j.completed,
                  totalBytes: j.total,
                  pct: pctNum,
                  indeterminate: false,
                  phase: `${j.status || 'Downloading weights'}${pctNum !== undefined ? ` (${pctNum.toFixed(1)}%)` : ''}`
                });
              } catch (e) {
                if (e.message && !e.message.includes('JSON')) throw e;
              }
            }
          }
        }
        progTask?.complete(`${modelRef} Ready ✓`);
        cfg.model = modelRef;
        saveConfig(cfg);
        bridge.toast?.(`✓ ${modelRef} အသင့်ဖြစ်ပါပြီ ✓`, 'ok');
        await refreshStatusAndFiles();
      } catch (err) {
        progTask?.fail(err.message);
        if (logEl) logEl.textContent = `⚠️ ${err.message}`;
        bridge.toast?.(err.message, 'error');
      }
    }

    /* ========================================================================
     * COMPOSE AI COPILOT & SUPERVISOR LOGIC (Inside Compose Tab!)
     * ====================================================================== */
    function renderCopilotAudit(silent = false) {
      if (!global.HtetEnglishEngine || !bridge.collectPayload) return null;
      const payload = bridge.collectPayload();
      const htmlMm = $('#editor-mm')?.innerHTML || '';
      const htmlEn = $('#editor-en')?.innerHTML || '';
      const audit = global.HtetEnglishEngine.auditWorkspace(payload, htmlMm, htmlEn);

      const badge = $('#copilot-score-badge');
      if (badge) {
        badge.textContent = `${audit.score}%`;
        badge.className = `px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${
          audit.score >= 85
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
            : audit.score >= 60
              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
        }`;
      }

      const listEl = $('#copilot-audit-list');
      if (listEl) {
        const rows = audit.checks.map(c => `
          <div class="flex items-start gap-1.5 p-1.5 rounded-lg ${c.ok ? 'bg-cream/60' : 'bg-amber-500/10 border border-amber-500/25'}">
            <span class="shrink-0">${c.ok ? '✅' : '⚠️'}</span>
            <div class="min-w-0">
              <strong class="text-charcoal">${escapeHtml(c.area)}:</strong>
              <span class="text-muted">${escapeHtml(c.msg)}</span>
            </div>
          </div>`).join('');

        const lintRows = (audit.engLint?.issues || []).slice(0, 4).map(i => `
          <div class="flex items-start gap-1.5 p-1.5 rounded-lg bg-cream border border-hairline">
            <span class="shrink-0">${i.severity === 'high' ? '🔴' : '✏️'}</span>
            <div><strong>${escapeHtml(i.category)}:</strong> <span class="text-muted">${escapeHtml(i.message)}</span></div>
          </div>`).join('');

        listEl.innerHTML = rows + lintRows;
      }

      if (!silent) {
        bridge.toast?.(`Supervisor Audit: ${audit.score}% (${audit.missingFields.length} missing fields)`, audit.missingFields.length ? 'info' : 'ok');
      }
      return audit;
    }

    async function runAiAutoCompleteMissing() {
      // 1. First run deterministic extractor so rule-based fields are captured first
      bridge.runExtractMetadataFromManuscript?.(true, true);
      const audit = renderCopilotAudit(true);
      const payload = bridge.collectPayload?.() || {};
      const bodyMm = ($('#editor-mm')?.innerText || '').trim();
      const bodyEn = ($('#editor-en')?.innerText || '').trim();
      const sample = (bodyMm || bodyEn).slice(0, 2800);
      if (!sample) return bridge.toast?.('စာမူထဲတွင် စာသားအနည်းငယ် ထည့်သွင်းပြီးမှ AI Auto-Complete ကို နှိပ်ပါ', 'info');

      const outBox = $('#copilot-output');
      const actBox = $('#copilot-output-actions');
      if (outBox) {
        outBox.classList.remove('hidden');
        outBox.textContent = `🤖 AI Supervisor analyzing missing fields (${audit?.missingFields?.join(', ') || 'SEO & Polish'})... (Fast JSON Mode)`;
      }

      const system = 'You are Htet Studio Metadata, SEO & Research Supervisor AI. Reply ONLY with a valid raw JSON object (no markdown fences) containing the requested fields.';
      const prompt = `Inspect this article and generate clean values ONLY for missing or weak CMS metadata fields.
Existing values:
- title_mm: ${payload.title_mm || ''}
- title_en: ${payload.title_en || ''}
- category_mm: ${payload.category_mm || ''}
- category_en: ${payload.category_en || ''}
- slug: ${payload.slug || ''}
- tags: ${(payload.tags || []).join(', ')}

Return JSON with keys:
{
  "title_mm": "keep existing or synthesize concise Burmese title",
  "title_en": "concise scholarly English title",
  "excerpt_mm": "2-3 sentence Burmese abstract",
  "excerpt_en": "2-3 sentence scholarly English abstract",
  "slug": "lowercase-english-seo-slug-max-6-words",
  "category_mm": "Burmese primary category",
  "category_en": "English primary category (e.g. Film & Media Studies, Politics & Rights, Gender Justice & Feminism)",
  "secondary_categories": ["Cat1", "Cat2", "Cat3"],
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5", "tag6"],
  "methodology_mm": "brief Burmese methodology summary if research essay else empty string",
  "methodology_en": "brief English methodology summary if research essay else empty string"
}

Manuscript excerpt:
${sample}`;

      try {
        const res = await callAiChat(
          [{ role: 'system', content: system }, { role: 'user', content: prompt }],
          '',
          {
            think: false,
            format: 'json',
            numCtx: 4096,
            numPredict: 750,
            onToken: (partial) => {
              if (outBox) outBox.textContent = `🤖 Generating Metadata JSON...\n${partial}`;
            }
          }
        );
        const json = extractJsonBlock(res.reply);
        const applied = [];
        const fillEmpty = (sel, val, label) => {
          const el = $(sel);
          if (el && !el.value.trim() && val && String(val).trim()) {
            el.value = String(val).trim();
            applied.push(label);
          }
        };

        fillEmpty('#field-title-mm', json.title_mm, 'Title MM');
        fillEmpty('#field-title-en', json.title_en, 'Title EN');
        fillEmpty('#field-excerpt-mm', json.excerpt_mm, 'Abstract MM');
        fillEmpty('#field-excerpt-en', json.excerpt_en, 'Abstract EN');
        if ($('#field-slug') && (!/^[a-z0-9\-]{4,}$/.test($('#field-slug').value.trim())) && json.slug) {
          $('#field-slug').value = String(json.slug).toLowerCase().replace(/[^a-z0-9\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
          applied.push('SEO Slug');
        }
        fillEmpty('#field-cat-mm', json.category_mm, 'Category MM');
        fillEmpty('#field-cat-en', json.category_en, 'Category EN');
        if ($('#field-secondary-cats') && !$('#field-secondary-cats').value.trim() && Array.isArray(json.secondary_categories) && json.secondary_categories.length) {
          $('#field-secondary-cats').value = json.secondary_categories.join(', ');
          applied.push('Secondary Categories');
        }
        if ($('#field-tags')) {
          const curTags = $('#field-tags').value.split(',').map(s => s.trim()).filter(Boolean);
          if (curTags.length < 3 && Array.isArray(json.tags) && json.tags.length) {
            $('#field-tags').value = Array.from(new Set([...curTags, ...json.tags.map(String)])).slice(0, 12).join(', ');
            applied.push('SEO Tags');
          }
        }
        fillEmpty('#field-methodology-mm', json.methodology_mm, 'Methodology MM');
        fillEmpty('#field-methodology-en', json.methodology_en, 'Methodology EN');

        bridge.syncHeadingIdsInEditor?.();
        bridge.updateStickyHeaderTitle?.();
        bridge.updateWordStats?.();
        bridge.scheduleDraftSave?.();
        renderCopilotAudit(true);

        lastCopilotReply = `AI Supervisor Filled (${applied.length}): ${applied.join(', ') || 'All fields already complete ✓'}\n\nModel: ${res.model} (${((res.durationMs || 0) / 1000).toFixed(1)}s)`;
        if (outBox) outBox.textContent = lastCopilotReply;
        actBox?.classList.add('hidden');
        bridge.toast?.(applied.length ? `🤖 AI Auto-Filled: ${applied.join(' · ')} ✓` : 'All Meta & SEO fields are already filled ✓', 'ok');
      } catch (err) {
        if (outBox) outBox.textContent = `⚠️ ${err.message}\n\n(Local AI Engine မဖွင့်ရသေးပါက ~/HtetStudioLocal/Start-Htet-Local.command ကို ဖွင့်ပါ — Offline Rule Audit ကိုမူ အပေါ်တွင် ချက်ချင်းကြည့်နိုင်ပါသည်)`;
        bridge.toast?.(err.message, 'error');
      }
    }

    async function runCopilotEnglishTask(taskKey) {
      const spec = ENGLISH_COPILOT_TASKS[taskKey];
      if (!spec) return;
      const outBox = $('#copilot-output');
      const actBox = $('#copilot-output-actions');
      if (outBox) { outBox.classList.remove('hidden'); }

      const selText = window.getSelection()?.toString()?.trim();
      const mmFull = ($('#editor-mm')?.innerText || '').trim();
      const enFull = ($('#editor-en')?.innerText || '').trim();
      const activeTxt = selText && selText.length > 8 ? selText : (enFull || mmFull);
      const payload = bridge.collectPayload?.() || {};

      // Run instant deterministic engines FIRST (zero waiting)
      const lines = [`=== ${spec.label} (Instant Offline Engine) ===`];
      if (taskKey === 'uk_us_check') {
        const ukUs = global.HtetEnglishEngine?.analyzeUkUsConsistency(activeTxt);
        if (ukUs) {
          lines.push(`British (UK): ${ukUs.ukTotal} matches · American (US): ${ukUs.usTotal} matches · Status: ${ukUs.dominant}`);
          if (ukUs.ukHits.length) lines.push(`UK terms: ${ukUs.ukHits.map(x => `${x.word}(${x.count})`).join(', ')}`);
          if (ukUs.usHits.length) lines.push(`US terms: ${ukUs.usHits.map(x => `${x.word}(${x.count})`).join(', ')}`);
          if (ukUs.isMixed) lines.push('-> Tip: Click "🇬🇧 UK" or "🇺🇸 US" above to unify all spelling automatically!');
        }
      } else if (taskKey === 'mm_en_review') {
        const parity = global.HtetEnglishEngine?.analyzeBilingualParity($('#editor-mm')?.innerHTML || '', $('#editor-en')?.innerHTML || '');
        if (parity) {
          lines.push(`Headings: MM ${parity.hMm} vs EN ${parity.hEn} · Citations: MM ${parity.citeMm} vs EN ${parity.citeEn}`);
          if (parity.warnings.length) parity.warnings.forEach(w => lines.push(`⚠️ ${w}`));
          else lines.push('✓ Heading, paragraph & numeric year parity look balanced.');
        }
      } else {
        const lint = global.HtetEnglishEngine?.lintEnglishProse(activeTxt);
        if (lint && !lint.empty) {
          lines.push(`Words: ${lint.metrics.words} · Avg Sentence: ${lint.metrics.avgSentenceLen}w · FK Grade: ${lint.metrics.fleschKincaid} · TTR: ${lint.metrics.ttrPercent}% · Passive: ${lint.metrics.passiveCount}`);
          lint.issues.slice(0, 8).forEach(i => lines.push(`• [${i.category}] ${i.message}`));
        }
      }

      // Query Mac LanguageTool / Vale if bridge connected during grammar_syntax
      if (taskKey === 'grammar_syntax' && activeTxt) {
        try {
          const lt = await fetchLocalBridge('/api/local/english-lint', {
            method: 'POST',
            timeoutMs: 4000,
            body: JSON.stringify({ text: activeTxt.slice(0, 15000), language: 'en-US' })
          });
          if (lt.matches?.length) {
            lines.push(`\n=== ${lt.engine} Diagnostics (${lt.matches.length}) ===`);
            lt.matches.slice(0, 8).forEach(m => {
              const rep = m.replacements?.length ? ` -> [${m.replacements.join(' / ')}]` : '';
              lines.push(`• ${m.message}${rep}`);
            });
          }
        } catch {}
      }

      if (outBox) outBox.textContent = `${lines.join('\n')}\n\n🤖 Running Deep AI ${spec.label}...`;

      // Now invoke local AI for deep analysis / refinement
      if (!activeTxt) {
        if (outBox) outBox.textContent = lines.join('\n');
        return;
      }
      try {
        const res = await callAiChat(
          [
            { role: 'system', content: spec.system },
            { role: 'user', content: spec.buildPrompt(activeTxt.slice(0, 4200), payload, mmFull, enFull) }
          ],
          '',
          {
            think: taskKey === 'argument_logic',
            numCtx: 4096,
            onToken: (partial) => {
              if (outBox) {
                outBox.textContent = taskKey === 'english_refine'
                  ? partial
                  : `${lines.join('\n')}\n\n=== Streaming Local AI... ===\n${partial}`;
              }
            }
          }
        );
        lastCopilotReply = res.reply || '';
        const finalOut = taskKey === 'english_refine'
          ? lastCopilotReply
          : `${lines.join('\n')}\n\n=== Local AI (${res.model}) · ${((res.durationMs || 0) / 1000).toFixed(1)}s ===\n${lastCopilotReply}`;
        if (outBox) outBox.textContent = finalOut;
        actBox?.classList.remove('hidden');
      } catch (err) {
        if (outBox) outBox.textContent = `${lines.join('\n')}\n\n[Local AI Offline — Start ~/HtetStudioLocal/Start-Htet-Local.command for deep AI analysis]`;
        actBox?.classList.add('hidden');
      }
    }

    let lastTranslatorReply = '';

    async function runComposeTranslator(useSelection = false) {
      const outBox = $('#translator-output');
      const actBox = $('#translator-output-actions');
      const progBox = $('#translator-progress-box');
      const dir = $('#translator-direction-select')?.value || 'auto';
      const style = $('#translator-style-select')?.value || 'formal';
      const engineVal = $('#translator-model-select')?.value || `llm:${getModelName()}`;

      const sel = window.getSelection()?.toString()?.trim();
      const mmTxt = ($('#editor-mm')?.innerText || '').trim();
      const enTxt = ($('#editor-en')?.innerText || '').trim();

      let srcText = '';
      if (useSelection && sel && sel.length > 2) srcText = sel;
      else if (!useSelection && sel && sel.length > 18) srcText = sel;
      else if (dir === 'en-mm') srcText = enTxt || mmTxt;
      else if (dir === 'mm-en' || dir === 's2w' || dir === 'w2s') srcText = mmTxt || enTxt;
      else {
        const activeId = document.activeElement?.id || '';
        srcText = activeId === 'editor-en' ? (enTxt || mmTxt) : (mmTxt || enTxt);
      }

      if (!srcText) {
        return bridge.toast?.(useSelection ? 'ဘာသာပြန်လိုသော စာသားကို Highlight ရွေးချယ်ပါ' : 'Editor ထဲတွင် ဘာသာပြန်ရန် စာသားထည့်သွင်းပါ', 'info');
      }

      const hasMm = /[\u1000-\u109F]/.test(srcText);
      let srcLang = hasMm ? 'my' : 'en';
      let tgtLang = hasMm ? 'en' : 'my';
      if (dir === 'mm-en') { srcLang = 'my'; tgtLang = 'en'; }
      else if (dir === 'en-mm') { srcLang = 'en'; tgtLang = 'my'; }
      else if (dir === 'my-shn') { srcLang = hasMm ? 'my' : 'en'; tgtLang = 'shn'; }
      else if (dir === 'shn-my') { srcLang = 'shn'; tgtLang = 'my'; }

      if (progBox) progBox.classList.remove('hidden');
      if (outBox) { outBox.classList.remove('hidden'); outBox.textContent = '🌐 Translating cleanly on MacBook...'; }
      actBox?.classList.add('hidden');

      try {
        let outputText = '';
        if (engineVal.startsWith('task:') || dir === 's2w' || dir === 'w2s') {
          const taskName = (dir === 's2w' || dir === 'w2s') ? dir : engineVal.slice(5);
          const done = await global.HtetStudioProgress.consumeNdjsonStream(
            `${getBridgeBase()}/api/local/translate/run`,
            {
              method: 'POST',
              timeoutMs: 600000,
              body: JSON.stringify({
                task: taskName,
                text: srcText.slice(0, 12000),
                src: srcLang,
                tgt: tgtLang,
                style,
                stream: true
              })
            },
            { title: `Translate (${srcLang} → ${tgtLang})`, icon: '🌐', inlineEl: progBox }
          );
          if (Array.isArray(done?.output)) {
            outputText = done.output.map(x => `${x.label || ''}: ${Math.round((x.score || 0) * 100)}%`).join('\n');
          } else {
            outputText = String(done?.output || '').trim();
          }
        } else {
          const taskObj = global.HtetStudioProgress?.startTask({
            title: `Translate (${srcLang} → ${tgtLang})`,
            icon: '🌐',
            phase: `Starting ${engineVal.replace(/^(llm|task):/, '')}...`,
            pct: 4,
            indeterminate: false,
            onChange: (snap) => {
              if (progBox && global.HtetStudioProgress?.renderInlineProgress) {
                global.HtetStudioProgress.renderInlineProgress(progBox, snap);
              }
            }
          });
          try {
            const model = engineVal.startsWith('llm:') ? engineVal.slice(4) : getModelName();
            const langLabels = { my: 'Burmese (Myanmar Unicode)', en: 'Academic English', shn: 'Shan (Tai Yai Unicode)' };
            const paras = srcText.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
            const chunks = [];
            let buf = '';
            for (const p of paras) {
              if ((buf + '\n\n' + p).length > 1800 && buf) { chunks.push(buf); buf = p; }
              else buf = buf ? `${buf}\n\n${p}` : p;
            }
            if (buf) chunks.push(buf);
            const outputs = [];
            for (let i = 0; i < chunks.length; i++) {
              const pct = 10 + (i / Math.max(1, chunks.length)) * 85;
              taskObj?.update({ pct, phase: `Translating section ${i + 1}/${chunks.length} via ${model.split('/').pop()}...` });
              const sysPrompt = `You are a scholarly bilingual translator specializing in Burmese, English, and Shan. Translate faithfully in ${style === 'spoken' ? 'natural conversational' : 'formal academic'} register from ${langLabels[srcLang] || srcLang} to ${langLabels[tgtLang] || tgtLang}. Return ONLY the translated text preserving paragraph breaks.`;
              const res = await callAiChat(
                [{ role: 'system', content: sysPrompt }, { role: 'user', content: chunks[i] }],
                model,
                {
                  think: false,
                  numCtx: 4096,
                  onToken: (partial) => {
                    if (outBox) outBox.textContent = [...outputs, partial].join('\n\n');
                  }
                }
              );
              outputs.push((res.reply || '').trim());
            }
            outputText = outputs.filter(Boolean).join('\n\n');
            taskObj?.complete(`Translation Ready (${chunks.length} section${chunks.length > 1 ? 's' : ''}) ✓`);
          } catch (innerErr) {
            taskObj?.fail(innerErr.message);
            throw innerErr;
          }
        }

        lastTranslatorReply = outputText;
        if (outBox) outBox.textContent = lastTranslatorReply || '(Empty translation output)';
        if (lastTranslatorReply) actBox?.classList.remove('hidden');
        bridge.toast?.('🌐 ဘာသာပြန်ဆိုခြင်း ပြီးစီးပါပြီ ✓', 'ok');
      } catch (err) {
        if (outBox) outBox.textContent = `⚠️ ${err.message}\n\n(MacBook AI Engine မဖွင့်ရသေးပါက Start-Htet-Local.command ကို ဖွင့်ပါ)`;
        bridge.toast?.(err.message, 'error');
      }
    }

    async function transcribeAudioFileIntoEditor(file) {
      if (!file) return;
      const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
      const progBox = $('#copilot-semantic-status');
      if (progBox) progBox.classList.remove('hidden');
      const taskObj = global.HtetStudioProgress?.startTask({
        title: `Transcribe (${file.name}) · Raj 0.6B`,
        icon: '🎤',
        phase: `Reading ${(file.size / 1024).toFixed(0)} KB audio file...`,
        pct: 12,
        onChange: (snap) => {
          if (progBox && global.HtetStudioProgress?.renderInlineProgress) {
            global.HtetStudioProgress.renderInlineProgress(progBox, snap);
          }
        }
      });
      try {
        const arrBuf = await file.arrayBuffer();
        const bytes = new Uint8Array(arrBuf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        }
        taskObj?.update({ pct: 45, phase: 'Converting to 16kHz Mono & running Raj 0.6B ASR on MacBook...' });
        const r = await fetchLocalBridge('/api/local/asr/transcribe', {
          method: 'POST',
          timeoutMs: 300000,
          body: JSON.stringify({ base64: btoa(bin), ext, modelId: 'aungzaythant/Raj-0.6B' })
        });
        if (!r?.text) throw new Error(r?.error || 'No speech transcript detected');
        bridge.switchStudioTab?.('compose');
        bridge.insertHtmlAtCursor?.(`<p>${escapeHtml(r.text)}</p>`);
        bridge.scheduleDraftSave?.();
        taskObj?.complete(`Transcribed "${file.name}" into Editor ✓`, file.size);
        bridge.toast?.(`🎤 Transcribed "${file.name}" into Editor ✓`, 'ok');
      } catch (err) {
        taskObj?.fail(err.message);
        bridge.toast?.(err.message, 'error');
      }
    }

    async function findRelatedArticles() {
      const items = bridge.getAllCloudItems?.() || [];
      const payload = bridge.collectPayload?.() || {};
      const q = `${payload.title_mm || ''} ${payload.title_en || ''} ${payload.excerpt_mm || ''} ${payload.excerpt_en || ''} ${($('#editor-mm')?.innerText || '').slice(0, 1200)}`.trim();
      const outBox = $('#copilot-output');
      const listBox = $('#semantic-results-list');
      const progBox = $('#copilot-semantic-status');
      const selectedSemanticModel = $('#semantic-model-select')?.value || 'DatarrX/myX-Semantic-Light';

      if (!items.length || !q) {
        if (listBox) { listBox.classList.remove('hidden'); listBox.innerHTML = '<p class="text-muted">Library tab ကို တစ်ချက်ဖွင့်ပြီး ဆောင်းပါးများ Sync ပြီးမှ ထပ်စမ်းပါ။</p>'; }
        return;
      }

      if (progBox) progBox.classList.remove('hidden');
      const semTask = global.HtetStudioProgress?.startTask({
        title: `Semantic Match · ${selectedSemanticModel.split('/').pop()}`,
        icon: '🔗',
        phase: `Comparing with ${items.length} articles...`,
        pct: 25,
        onChange: (snap) => {
          if (progBox && global.HtetStudioProgress?.renderInlineProgress) {
            global.HtetStudioProgress.renderInlineProgress(progBox, snap);
          }
        }
      });

      let hits = [];
      let methodLabel = 'Instant Semantic Keyword Match';
      if (selectedSemanticModel !== 'local-keyword') {
        try {
          const candidates = items.filter(it => it && it.id !== payload.id).slice(0, 45).map(c => ({
            id: c.id,
            title: c.title_mm || c.title_en || c.id,
            kind: c.kind || 'article',
            excerpt: `${c.excerpt_mm || ''} ${c.excerpt_en || ''} ${(c.tags || []).join(' ')}`
          }));
          const semRes = await fetchLocalBridge('/api/local/ai/semantic-search', {
            method: 'POST',
            timeoutMs: 120000,
            body: JSON.stringify({ modelId: selectedSemanticModel, query: q, docs: candidates })
          });
          if (Array.isArray(semRes?.matches) && semRes.matches.length) {
            hits = semRes.matches.map(m => ({
              item: items.find(x => x.id === m.id) || m,
              score: Number(m.score || 0) / 100
            }));
            methodLabel = `${selectedSemanticModel.split('/').pop()} (${semRes.provider || 'Neural'})`;
          }
        } catch {}
      }

      if (!hits.length) {
        hits = global.HtetEnglishEngine.rankRelatedTfIdf(q, items, payload.id);
      }

      if (!hits.length) {
        semTask?.complete('No similar articles found');
        if (listBox) { listBox.classList.remove('hidden'); listBox.innerHTML = '<p class="text-muted">ဆက်စပ်ဆောင်းပါး မတွေ့ရှိသေးပါ။</p>'; }
        return;
      }

      semTask?.complete(`Top ${hits.length} matches (${methodLabel}) ✓`);
      if (listBox) {
        listBox.classList.remove('hidden');
        listBox.innerHTML = `<div class="text-[10px] font-bold text-muted mb-1">${escapeHtml(methodLabel)}</div>` + hits.map(h => {
          const id = h.item.id || '';
          const title = h.item.title_mm || h.item.title_en || h.item.title || id;
          const pct = Math.max(1, Math.min(99, Math.round((h.score || 0) * 100)));
          return `
            <div class="p-2 rounded-xl bg-cream border border-hairline flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-semibold text-charcoal truncate">${escapeHtml(title)}</div>
                <div class="text-[10px] text-muted font-mono">${pct}% match · article.html?id=${escapeHtml(id)}</div>
              </div>
              <button type="button" data-insert-related-id="${escapeHtml(id)}" data-insert-related-title="${escapeHtml(title)}" class="shrink-0 px-2 py-1 rounded-lg bg-vermilion text-white text-[10px] font-bold cursor-pointer hover:opacity-95">+ Link</button>
            </div>`;
        }).join('');
      }
      lastCopilotReply = hits.map((h, i) => `${i + 1}. ${h.item.title_mm || h.item.title_en || h.item.title} (${Math.round((h.score || 0) * 100)}%) — article.html?id=${h.item.id}`).join('\n');
      if (outBox) { outBox.classList.remove('hidden'); outBox.textContent = `=== Related Articles (${methodLabel}) ===\n${lastCopilotReply}`; }
      $('#copilot-output-actions')?.classList.remove('hidden');
    }

    /* ========================================================================
     * Mac Folder Sync + Direct Tab AI
     * ====================================================================== */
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
        await fetchLocalBridge('/api/local/sync', { method: 'POST', body: JSON.stringify({ files }) });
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
      const snapshot = JSON.stringify({ exportedAt: new Date().toISOString(), source: 'htet.uk Cloudflare D1', total: items.length, items }, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      try {
        await fetchLocalBridge('/api/local/sync', {
          method: 'POST',
          timeoutMs: 12000,
          body: JSON.stringify({ files: [{ zone: 'cloud', filename: `d1-cloud-mirror-${stamp}.json`, content: snapshot }] })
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

    function getSelectedOrArticleText() {
      const sel = window.getSelection()?.toString()?.trim();
      if (sel && sel.length > 8) return { text: sel, isSelection: true };
      const ed = bridge.activeEditor?.();
      return { text: (ed?.innerText || '').trim().slice(0, 7500), isSelection: false };
    }

    async function runLocalTabChat(customUserPrompt, systemOverride = '') {
      if (aiBusy) return;
      const outBox = $('#local-ai-output');
      const metaBox = $('#local-ai-meta');
      const useCtx = $('#local-ai-use-context')?.checked !== false;

      let userText = (customUserPrompt ?? $('#local-ai-prompt-input')?.value ?? '').trim();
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

      aiBusy = true;
      if (outBox) outBox.textContent = `🦁 ${model} စဉ်းစားနေပါသည် (Running on MacBook)...`;
      if (metaBox) metaBox.textContent = '';

      try {
        const data = await callAiChat(
          [
            { role: 'system', content: systemOverride || 'You are Htet Studio Local AI running privately on the author’s MacBook. Support formal Myanmar Unicode and English research writing accurately.' },
            { role: 'user', content: userText }
          ],
          model,
          {
            think: false,
            numCtx: 4096,
            onToken: (partial) => { if (outBox) outBox.textContent = partial; }
          }
        );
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

      const syncModelPick = (val) => {
        if (!val) return;
        cfg.model = val;
        saveConfig(cfg);
        if ($('#local-ai-model-select')) $('#local-ai-model-select').value = val;
        if ($('#copilot-model-select')) $('#copilot-model-select').value = val;
      };

      $('#local-ai-model-select')?.addEventListener('change', (e) => syncModelPick(e.target.value));
      $('#copilot-model-select')?.addEventListener('change', (e) => syncModelPick(e.target.value));
      $('#local-ai-custom-model')?.addEventListener('change', (e) => {
        const v = e.target.value.trim();
        if (v) { cfg.model = v; saveConfig(cfg); }
      });

      $('#local-bridge-url-input')?.addEventListener('change', () => {
        cfg.bridgeUrl = getBridgeBase();
        saveConfig(cfg);
        refreshStatusAndFiles();
      });

      // Local Tab controls
      $('#btn-local-refresh')?.addEventListener('click', refreshStatusAndFiles);
      $('#btn-local-pick-folder')?.addEventListener('click', async () => {
        if (!window.showDirectoryPicker) return bridge.toast?.('Browser Directory Picker ကို Desktop Browser တွင်သာ ပံ့ပိုးပါသည် — Node Bridge ကို အသုံးပြုပါ', 'info');
        try {
          dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
          bridge.toast?.(`📁 Folder "${dirHandle.name}" ချိတ်ဆက်ပြီး ✓`, 'ok');
          refreshStatusAndFiles();
        } catch (err) { if (err?.name !== 'AbortError') bridge.toast?.(err.message, 'error'); }
      });

      $('#btn-local-save-draft')?.addEventListener('click', () => syncActiveDraftToMac(['local']));
      $('#btn-local-export-web')?.addEventListener('click', () => syncActiveDraftToMac(['local', 'web']));
      $('#btn-local-sync-cloud')?.addEventListener('click', syncAllCloudToMac);
      $('#btn-local-setup-essentials')?.addEventListener('click', async () => {
        const logEl = $('#local-ai-setup-log');
        try {
          await runNdjsonStream(
            `${getBridgeBase()}/api/local/engines/install`,
            { method: 'POST', body: JSON.stringify({ target: 'essentials', stream: true }) },
            { title: '1-Click Mac AI & Voice Setup', icon: '⚡', inlineEl: logEl }
          );
          bridge.toast?.('⚡ All Mac AI & Voice Essentials Ready ✓', 'ok');
          await refreshStatusAndFiles();
        } catch (err) { bridge.toast?.(err.message, 'error'); }
      });
      $('#btn-local-start-ollama')?.addEventListener('click', async () => {
        try {
          await fetchLocalBridge('/api/local/ai/start-ollama', { method: 'POST', timeoutMs: 12000, body: '{}' });
          bridge.toast?.('Ollama Daemon စတင်ပြီးပါပြီ ✓', 'ok');
          refreshStatusAndFiles();
        } catch (err) { bridge.toast?.(err.message, 'error'); }
      });
      $('#btn-local-setup-sealion')?.addEventListener('click', () => pullOllamaModel(getModelName(), '/api/local/ai/setup-sealion'));

      $('#btn-copy-local-setup-cmd')?.addEventListener('click', () => {
        navigator.clipboard?.writeText('node ~/HtetStudioLocal/bridge/server.mjs');
        bridge.toast?.('Copied start command ✓', 'ok');
      });
      $('#btn-copy-sealion-pull-cmd')?.addEventListener('click', () => {
        navigator.clipboard?.writeText('ollama pull hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M');
        bridge.toast?.('Copied SEA-LION v5 pull command ✓', 'ok');
      });

      $('#local-zone-filter')?.addEventListener('change', (e) => {
        cfg.activeZone = e.target.value;
        saveConfig(cfg);
        refreshStatusAndFiles();
      });

      $('#local-files-list')?.addEventListener('click', async (e) => {
        const ld = e.target.closest('[data-local-load-name]');
        if (ld) return openLocalFileIntoEditor(ld.getAttribute('data-local-load-zone'), ld.getAttribute('data-local-load-name'));
        const dl = e.target.closest('[data-local-del-name]');
        if (dl && window.confirm(`Delete ${dl.getAttribute('data-local-del-name')} from MacBook folder?`)) {
          try {
            await fetchLocalBridge(`/api/local/file?zone=${encodeURIComponent(dl.getAttribute('data-local-del-zone'))}&name=${encodeURIComponent(dl.getAttribute('data-local-del-name'))}`, { method: 'DELETE' });
            refreshStatusAndFiles();
          } catch (err) { bridge.toast?.(err.message, 'error'); }
        }
      });

      $('#local-model-catalog-grid')?.addEventListener('click', (e) => {
        const pullBtn = e.target.closest('[data-pull-model]');
        if (pullBtn) return pullOllamaModel(pullBtn.getAttribute('data-pull-model'), '/api/local/ai/pull');
        const useBtn = e.target.closest('[data-use-model]');
        if (useBtn) {
          syncModelPick(useBtn.getAttribute('data-use-model'));
          bridge.toast?.(`Active AI Model: ${useBtn.getAttribute('data-use-model')} ✓`, 'ok');
        }
      });

      $('#local-english-engines-status')?.addEventListener('click', async (e) => {
        const engBtn = e.target.closest('[data-engine-install]');
        if (engBtn) {
          const target = engBtn.getAttribute('data-engine-install');
          const logEl = $('#local-ai-setup-log');
          try {
            await runNdjsonStream(
              `${getBridgeBase()}/api/local/engines/install`,
              { method: 'POST', body: JSON.stringify({ target, stream: true }) },
              { title: `Setup: ${target}`, icon: '⚙️', inlineEl: logEl }
            );
            bridge.toast?.(`✓ ${target} Ready on Mac ✓`, 'ok');
            await refreshStatusAndFiles();
          } catch (err) { bridge.toast?.(err.message, 'error'); }
          return;
        }
        const pullBtn = e.target.closest('[data-engine-pull-ollama]');
        if (pullBtn) {
          pullOllamaModel(pullBtn.getAttribute('data-engine-pull-ollama'), '/api/local/ai/pull');
        }
      });

      document.querySelectorAll('[data-local-ai-task]').forEach(btn => {
        btn.addEventListener('click', () => {
          const spec = TASK_PROMPTS[btn.getAttribute('data-local-ai-task')];
          if (!spec) return;
          const { text } = getSelectedOrArticleText();
          if (!text) return bridge.toast?.('Compose Editor ထဲတွင် စာသားအနည်းငယ် ထည့်သွင်းပြီးမှ Run ပါ', 'info');
          runLocalTabChat(spec.buildUser(text, /[\u1000-\u109F]/.test(text)), spec.system);
        });
      });

      $('#btn-local-ai-run')?.addEventListener('click', () => runLocalTabChat(null));
      $('#btn-local-ai-copy')?.addEventListener('click', () => {
        if (!lastAiReply) return;
        navigator.clipboard?.writeText(lastAiReply);
        bridge.toast?.('AI Output copied ✓', 'ok');
      });
      $('#btn-local-ai-insert')?.addEventListener('click', () => {
        if (!lastAiReply) return;
        bridge.switchStudioTab?.('compose');
        bridge.insertHtmlAtCursor?.(`<p>${escapeHtml(lastAiReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`);
        bridge.toast?.('Inserted AI text into Editor ✓', 'ok');
      });

      $('#tb-local-ai-btn')?.addEventListener('click', () => {
        bridge.switchStudioTab?.('local');
        setTimeout(() => $('#local-ai-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      });

      // Compose Copilot & Supervisor Events
      $('#btn-compose-ai-audit')?.addEventListener('click', () => {
        const p = $('#details-ai-copilot-panel');
        if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
        renderCopilotAudit(false);
      });
      $('#btn-copilot-audit')?.addEventListener('click', () => renderCopilotAudit(false));
      $('#btn-copilot-autofix')?.addEventListener('click', runAiAutoCompleteMissing);

      const unifyDialect = (dialect) => {
        const ed = $('#editor-en');
        if (!ed || !ed.innerText.trim()) return bridge.toast?.('English Editor (#editor-en) ထဲတွင် စာသားမရှိသေးပါ', 'info');
        const res = global.HtetEnglishEngine.convertHtmlUkUs(ed.innerHTML, dialect);
        if (res.changes > 0) {
          ed.innerHTML = res.html;
          bridge.scheduleDraftSave?.();
          renderCopilotAudit(true);
        }
        bridge.toast?.(res.changes > 0
          ? `✓ ${res.changes} word(s) standardized to ${dialect === 'en-GB' ? 'British (UK)' : 'American (US)'} English ✓`
          : `Already consistent with ${dialect === 'en-GB' ? 'British' : 'American'} English ✓`, 'ok');
      };
      $('#btn-english-unify-uk')?.addEventListener('click', () => unifyDialect('en-GB'));
      $('#btn-english-unify-us')?.addEventListener('click', () => unifyDialect('en-US'));
      $('#btn-copilot-related')?.addEventListener('click', findRelatedArticles);
      $('#semantic-results-list')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-insert-related-id]');
        if (!b) return;
        const id = b.getAttribute('data-insert-related-id');
        const title = b.getAttribute('data-insert-related-title') || id;
        bridge.insertHtmlAtCursor?.(`<a href="article.html?id=${escapeHtml(id)}" class="related-inline-link">${escapeHtml(title)}</a>`);
        bridge.scheduleDraftSave?.();
        bridge.toast?.(`🔗 Inserted link to "${title}" ✓`, 'ok');
      });

      $('#btn-compose-translate')?.addEventListener('click', () => {
        const p = $('#details-ai-translator-panel');
        if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      });
      $('#btn-translate-selection')?.addEventListener('click', () => runComposeTranslator(true));
      $('#btn-translate-full')?.addEventListener('click', () => runComposeTranslator(false));
      $('#btn-translator-copy')?.addEventListener('click', () => {
        if (!lastTranslatorReply) return;
        navigator.clipboard?.writeText(lastTranslatorReply);
        bridge.toast?.('Translation copied ✓', 'ok');
      });
      const applyTranslatedToEditor = (targetId) => {
        if (!lastTranslatorReply) return;
        const html = `<p>${escapeHtml(lastTranslatorReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
        const el = $(targetId);
        if (el) el.innerHTML = html;
        bridge.scheduleDraftSave?.();
        bridge.updateWordStats?.();
        bridge.toast?.(`✓ Applied translation to ${targetId === '#editor-en' ? 'English' : 'Burmese'} Editor ✓`, 'ok');
      };
      $('#btn-translator-apply-en')?.addEventListener('click', () => applyTranslatedToEditor('#editor-en'));
      $('#btn-translator-apply-mm')?.addEventListener('click', () => applyTranslatedToEditor('#editor-mm'));
      $('#btn-translator-insert-cursor')?.addEventListener('click', () => {
        if (!lastTranslatorReply) return;
        bridge.insertHtmlAtCursor?.(`<p>${escapeHtml(lastTranslatorReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`);
        bridge.scheduleDraftSave?.();
        bridge.toast?.('Inserted translation at cursor ✓', 'ok');
      });
      $('#compose-asr-file-input')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (f) await transcribeAudioFileIntoEditor(f);
        e.target.value = '';
      });

      global.HtetStudioLocalActions = {
        openTranslatorWithModel: (modelVal) => {
          bridge.switchStudioTab?.('compose');
          const p = $('#details-ai-translator-panel');
          if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
          if ($('#translator-model-select') && modelVal) $('#translator-model-select').value = modelVal;
        },
        openSemanticWithModel: (modelId) => {
          bridge.switchStudioTab?.('compose');
          const p = $('#details-ai-copilot-panel');
          if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
          if ($('#semantic-model-select') && modelId) $('#semantic-model-select').value = modelId;
          findRelatedArticles();
        },
        transcribeAudioFile: transcribeAudioFileIntoEditor
      };

      document.querySelectorAll('[data-copilot-en-task]').forEach(btn => {
        btn.addEventListener('click', () => runCopilotEnglishTask(btn.getAttribute('data-copilot-en-task')));
      });

      $('#btn-copilot-ask')?.addEventListener('click', async () => {
        const q = ($('#copilot-prompt-input')?.value || '').trim();
        if (!q) return bridge.toast?.('AI Copilot ကို မေးမြန်းလိုသည်များ ရိုက်ထည့်ပါ', 'info');
        const outBox = $('#copilot-output');
        const actBox = $('#copilot-output-actions');
        if (outBox) { outBox.classList.remove('hidden'); outBox.textContent = '🤖 Thinking on MacBook...'; }
        const { text: docText } = getSelectedOrArticleText();
        const userMsg = docText ? `${q}\n\n[Article Context]\n${docText.slice(0, 5500)}` : q;
        try {
          const res = await callAiChat(
            [
              { role: 'system', content: 'You are Htet Studio integrated Compose Copilot. Give clear, concise academic & editorial help.' },
              { role: 'user', content: userMsg }
            ],
            '',
            {
              think: false,
              numCtx: 4096,
              onToken: (partial) => { if (outBox) outBox.textContent = partial; }
            }
          );
          lastCopilotReply = res.reply || '';
          if (outBox) outBox.textContent = lastCopilotReply;
          actBox?.classList.remove('hidden');
        } catch (err) {
          if (outBox) outBox.textContent = `⚠️ ${err.message}`;
        }
      });

      $('#btn-copilot-copy')?.addEventListener('click', () => {
        if (!lastCopilotReply) return;
        navigator.clipboard?.writeText(lastCopilotReply);
        bridge.toast?.('Copilot output copied ✓', 'ok');
      });
      $('#btn-copilot-insert')?.addEventListener('click', () => {
        if (!lastCopilotReply) return;
        bridge.insertHtmlAtCursor?.(`<p>${escapeHtml(lastCopilotReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`);
        bridge.scheduleDraftSave?.();
        bridge.toast?.('Inserted into Editor ✓', 'ok');
      });
      $('#btn-copilot-replace-en')?.addEventListener('click', () => {
        if (!lastCopilotReply) return;
        const cleanReply = lastCopilotReply.replace(/^(?:===[\s\S]*?===\s*)/gm, '').trim();
        const html = `<p>${escapeHtml(cleanReply).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && $('#editor-en')?.contains(sel.anchorNode)) {
          bridge.insertHtmlAtCursor?.(html);
        } else if ($('#editor-en')) {
          $('#editor-en').innerHTML = html;
        }
        bridge.scheduleDraftSave?.();
        renderCopilotAudit(true);
        bridge.toast?.('Applied refined English ✓', 'ok');
      });

      renderModelSelector({});
      renderCatalogAndEngines({});
      setTimeout(() => {
        refreshStatusAndFiles().catch(() => {});
        renderCopilotAudit(true);
      }, 750);
    }

    init();
    return { refreshStatusAndFiles, syncActiveDraftToMac, syncAllCloudToMac, renderCopilotAudit };
  }

  global.HtetStudioLocal = { buildStudioLocalController, DEFAULT_SEALION_MODEL, LOCAL_MODEL_CATALOG };
})(window);
