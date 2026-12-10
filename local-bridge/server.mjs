#!/usr/bin/env node
/**
 * Htet Studio — MacBook Local + Cloud + Web Sync & AI Bridge Server
 * Binds ONLY to loopback 127.0.0.1 (port 4891) and strictly allowlists htet.uk origins.
 * Connects ~/HtetStudioLocal/{local,cloud,web,ai} + local Ollama / llama.cpp (SEA-LION v5 Nemotron 4B)
 * directly to live https://htet.uk/studio.html.
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.HTET_LOCAL_PORT || 4891);
const HOST = '127.0.0.1';
const ROOT_DIR = path.resolve(process.env.HTET_LOCAL_DIR || path.join(os.homedir(), 'HtetStudioLocal'));
const OLLAMA_URL = (process.env.OLLAMA_HOST_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const REQUIRED_MODEL_DEFAULT = 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M';

const ZONES = {
  local: path.join(ROOT_DIR, 'local'),
  cloud: path.join(ROOT_DIR, 'cloud'),
  web: path.join(ROOT_DIR, 'web'),
  models: path.join(ROOT_DIR, 'ai', 'models'),
  prompts: path.join(ROOT_DIR, 'ai', 'prompts')
};

const ALLOWED_ORIGINS = new Set([
  'https://htet.uk',
  'https://official.htet.uk',
  'https://me.htet.uk',
  'https://web.htetofficial.workers.dev',
  'https://htetofficial.github.io',
  'https://htetofficialgithubio.vercel.app'
]);

function isOriginAllowed(origin) {
  if (!origin) return true; // same-host CLI / curl
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin);
}

function corsHeaders(req) {
  const origin = req.headers.origin || '';
  const h = {
    Vary: 'Origin, Access-Control-Request-Private-Network',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With, Authorization',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  };
  if (origin && isOriginAllowed(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
  }
  if (String(req.headers['access-control-request-private-network'] || '').toLowerCase() === 'true') {
    h['Access-Control-Allow-Private-Network'] = 'true';
  }
  return h;
}

function sendJson(res, req, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(req) });
  res.end(JSON.stringify(payload));
}

async function ensureWorkspaceDirs() {
  for (const dir of Object.values(ZONES)) {
    await fsp.mkdir(dir, { recursive: true });
  }
  await fsp.mkdir(path.join(ROOT_DIR, 'bridge'), { recursive: true });
}

function sanitizeFileName(rawName) {
  const clean = path.basename(String(rawName || '').trim()).replace(/[\x00-\x1f<>:"|?*]/g, '_');
  if (!clean || clean === '.' || clean === '..') return '';
  return clean.slice(0, 140);
}

function resolveZoneFile(zone, filename) {
  const base = ZONES[zone];
  if (!base) return null;
  const safe = sanitizeFileName(filename);
  if (!safe) return null;
  const target = path.resolve(base, safe);
  if (!target.startsWith(base + path.sep)) return null;
  return { base, safe, target };
}

async function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function listZoneFiles(zoneKey) {
  const dir = ZONES[zoneKey];
  if (!dir) return [];
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const ent of entries) {
      if (!ent.isFile() || ent.name.startsWith('.DS_Store')) continue;
      const full = path.join(dir, ent.name);
      const st = await fsp.stat(full);
      out.push({
        zone: zoneKey,
        name: ent.name,
        size: st.size,
        updatedAt: st.mtimeMs
      });
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

async function getDiskInfo() {
  try {
    const { stdout } = await execFileAsync('df', ['-k', ROOT_DIR]);
    const lines = stdout.trim().split('\n');
    const cols = (lines[1] || '').trim().split(/\s+/);
    const totalKb = Number(cols[1] || 0);
    const availKb = Number(cols[3] || 0);
    return {
      totalGb: +(totalKb / 1024 / 1024).toFixed(1),
      availGb: +(availKb / 1024 / 1024).toFixed(1)
    };
  } catch {
    return { totalGb: 0, availGb: 0 };
  }
}

async function fetchWithTimeout(url, opts = {}, timeoutMs = 1800) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function detectOllamaBinary() {
  for (const p of ['/opt/homebrew/bin/ollama', '/usr/local/bin/ollama', '/Applications/Ollama.app/Contents/Resources/ollama']) {
    if (fs.existsSync(p)) return p;
  }
  try {
    const { stdout } = await execFileAsync('which', ['ollama']);
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

async function probeAiRuntimes() {
  const runtimes = {
    ollama: { running: false, url: OLLAMA_URL, models: [] },
    openaiLocal: { running: false, url: '', models: [] }
  };

  try {
    const r = await fetchWithTimeout(`${OLLAMA_URL}/api/tags`, {}, 1500);
    if (r.ok) {
      const data = await r.json();
      runtimes.ollama.running = true;
      runtimes.ollama.models = (data.models || []).map(m => ({
        name: m.name,
        sizeGb: m.size ? +(m.size / 1024 / 1024 / 1024).toFixed(2) : null
      }));
    }
  } catch {}

  for (const endpoint of ['http://127.0.0.1:8080', 'http://127.0.0.1:1234']) {
    try {
      const r = await fetchWithTimeout(`${endpoint}/v1/models`, {}, 1000);
      if (r.ok) {
        const data = await r.json();
        runtimes.openaiLocal = {
          running: true,
          url: endpoint,
          models: (data.data || []).map(m => ({ name: m.id }))
        };
        break;
      }
    } catch {}
  }

  return runtimes;
}

async function ensureOllamaRunning() {
  const probe = await probeAiRuntimes();
  if (probe.ollama.running) return { ok: true, alreadyRunning: true };
  const bin = await detectOllamaBinary();
  if (!bin) return { ok: false, error: 'Ollama is not installed (/opt/homebrew/bin/ollama not found).' };

  const child = spawn(bin, ['serve'], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, OLLAMA_ORIGINS: 'https://htet.uk,https://official.htet.uk,http://127.0.0.1:*,http://localhost:*' }
  });
  child.unref();

  for (let i = 0; i < 16; i++) {
    await new Promise(r => setTimeout(r, 400));
    const check = await probeAiRuntimes();
    if (check.ollama.running) return { ok: true, started: true };
  }
  return { ok: false, error: 'Timed out starting ollama serve.' };
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (!isOriginAllowed(origin)) {
    return sendJson(res, req, 403, { error: 'Origin not allowed by Htet Local Bridge' });
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders(req));
    return res.end();
  }

  // Require explicit Studio header for state-changing requests from browser origins
  if (origin && req.method !== 'GET' && req.headers['x-requested-with'] !== 'HtetStudio') {
    return sendJson(res, req, 403, { error: 'Missing X-Requested-With: HtetStudio header' });
  }

  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const route = url.pathname;

  try {
    await ensureWorkspaceDirs();

    if (req.method === 'GET' && route === '/api/local/status') {
      const [localFiles, cloudFiles, webFiles, modelFiles, disk, runtimes, ollamaBin] = await Promise.all([
        listZoneFiles('local'),
        listZoneFiles('cloud'),
        listZoneFiles('web'),
        listZoneFiles('models'),
        getDiskInfo(),
        probeAiRuntimes(),
        detectOllamaBinary()
      ]);

      const allModels = [
        ...runtimes.ollama.models.map(m => ({ ...m, provider: 'ollama' })),
        ...runtimes.openaiLocal.models.map(m => ({ ...m, provider: 'openai-local' }))
      ];
      const hasSeaLion = allModels.some(m => /sea-lion|sealion|nemotron.*v5/i.test(m.name));
      const localGgufs = modelFiles.filter(f => /\.gguf$/i.test(f.name));

      return sendJson(res, req, 200, {
        ok: true,
        bridgeVersion: '1.0.0',
        rootDir: ROOT_DIR,
        zones: ZONES,
        counts: {
          local: localFiles.length,
          cloud: cloudFiles.length,
          web: webFiles.length,
          models: modelFiles.length
        },
        disk,
        ollamaBinary: ollamaBin,
        runtimes,
        hasSeaLion,
        recommendedModel: REQUIRED_MODEL_DEFAULT,
        localGgufs
      });
    }

    if (req.method === 'GET' && route === '/api/local/files') {
      const zone = url.searchParams.get('zone') || 'all';
      const targetZones = zone === 'all' ? ['local', 'cloud', 'web', 'models', 'prompts'] : [zone];
      const items = [];
      for (const z of targetZones) {
        if (ZONES[z]) items.push(...(await listZoneFiles(z)));
      }
      return sendJson(res, req, 200, { ok: true, rootDir: ROOT_DIR, files: items });
    }

    if (req.method === 'GET' && route === '/api/local/file') {
      const zone = url.searchParams.get('zone') || 'local';
      const name = url.searchParams.get('name') || '';
      const resolved = resolveZoneFile(zone, name);
      if (!resolved) return sendJson(res, req, 400, { error: 'Invalid zone or filename' });
      if (!fs.existsSync(resolved.target)) return sendJson(res, req, 404, { error: 'File not found' });
      if (/\.gguf$/i.test(resolved.safe)) return sendJson(res, req, 400, { error: 'Binary GGUF weights cannot be streamed as text' });
      const content = await fsp.readFile(resolved.target, 'utf8');
      return sendJson(res, req, 200, { ok: true, zone, name: resolved.safe, content });
    }

    if (req.method === 'DELETE' && route === '/api/local/file') {
      const zone = url.searchParams.get('zone') || 'local';
      const name = url.searchParams.get('name') || '';
      if (zone === 'models') return sendJson(res, req, 403, { error: 'Delete GGUF model files manually from Finder for safety' });
      const resolved = resolveZoneFile(zone, name);
      if (!resolved) return sendJson(res, req, 400, { error: 'Invalid zone or filename' });
      if (fs.existsSync(resolved.target)) await fsp.unlink(resolved.target);
      return sendJson(res, req, 200, { ok: true, deleted: resolved.safe });
    }

    if (req.method === 'POST' && route === '/api/local/sync') {
      const body = await readJsonBody(req);
      const batch = Array.isArray(body.files)
        ? body.files
        : [{ zone: body.zone || 'local', filename: body.filename, content: body.content }];
      const saved = [];
      for (const item of batch) {
        const resolved = resolveZoneFile(item.zone || 'local', item.filename);
        if (!resolved || typeof item.content !== 'string') continue;
        await fsp.writeFile(resolved.target, item.content, 'utf8');
        saved.push({ zone: item.zone || 'local', name: resolved.safe, bytes: Buffer.byteLength(item.content, 'utf8') });
      }
      return sendJson(res, req, 200, { ok: true, count: saved.length, saved });
    }

    if (req.method === 'POST' && route === '/api/local/ai/start-ollama') {
      const started = await ensureOllamaRunning();
      if (!started.ok) return sendJson(res, req, 500, started);
      const runtimes = await probeAiRuntimes();
      return sendJson(res, req, 200, { ok: true, ...started, runtimes });
    }

    if (req.method === 'POST' && route === '/api/local/ai/setup-sealion') {
      const disk = await getDiskInfo();
      const modelFiles = await listZoneFiles('models');
      const localGguf = modelFiles.find(f => /sea-lion.*4b.*\.gguf$/i.test(f.name) || /\.gguf$/i.test(f.name));

      const started = await ensureOllamaRunning();
      if (!started.ok) return sendJson(res, req, 500, started);
      const bin = await detectOllamaBinary();

      if (localGguf) {
        if (disk.availGb > 0 && disk.availGb < 5.5) {
          return sendJson(res, req, 507, {
            error: `MacBook Disk နေရာ (${disk.availGb} GB) နည်းနေသဖြင့် GGUF import မလုပ်ခင် အနည်းဆုံး 6 GB လွတ်အောင်ရှင်းပေးပါ (သို့) llama-server ဖြင့် ~/HtetStudioLocal/ai/models/${localGguf.name} ကို တိုက်ရိုက် run ပါ။`
          });
        }
        const ggufPath = path.join(ZONES.models, localGguf.name);
        const modelfilePath = path.join(ZONES.models, 'Modelfile.sea-lion-v5');
        await fsp.writeFile(modelfilePath, `FROM ${ggufPath}\nPARAMETER num_ctx 8192\nPARAMETER temperature 0.45\nSYSTEM "You are Htet Studio's bilingual Burmese and English academic editorial assistant powered by SEA-LION v5 Nemotron 4B."\n`, 'utf8');
        await execFileAsync(bin, ['create', 'sea-lion-v5-4b', '-f', modelfilePath]);
        return sendJson(res, req, 200, { ok: true, model: 'sea-lion-v5-4b', source: ggufPath });
      }

      if (disk.availGb > 0 && disk.availGb < 6.0) {
        return sendJson(res, req, 507, {
          error: `SEA-LION v5 Nemotron 4B (Q4_K_M) သည် ~5.33 GB ရှိပြီး လက်ရှိ MacBook တွင် ${disk.availGb} GB သာ လွတ်နေပါသည်။ macOS ဘေးကင်းစေရန် အနည်းဆုံး 6.5 GB ရှင်းပြီးမှ Pull လုပ်ပါ။`
        });
      }

      const body = await readJsonBody(req).catch(() => ({}));
      const modelRef = String(body.model || REQUIRED_MODEL_DEFAULT).trim();
      if (!/^[a-zA-Z0-9._:/-]+$/.test(modelRef)) {
        return sendJson(res, req, 400, { error: 'Invalid model identifier' });
      }

      // Trigger pull via Ollama HTTP API and stream progress cleanly
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...corsHeaders(req) });
      const pullRes = await fetch(`${OLLAMA_URL}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelRef, stream: true })
      });
      if (!pullRes.body) {
        res.end(JSON.stringify({ status: 'error', error: 'No response stream from Ollama' }) + '\n');
        return;
      }
      for await (const chunk of pullRes.body) {
        res.write(chunk);
      }
      res.end();
      return;
    }

    if (req.method === 'POST' && route === '/api/local/ai/chat') {
      const body = await readJsonBody(req);
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (!messages.length) return sendJson(res, req, 400, { error: 'messages array required' });

      const runtimes = await probeAiRuntimes();
      let useOpenAi = body.provider === 'openai-local' || (!runtimes.ollama.running && runtimes.openaiLocal.running);

      if (!useOpenAi && !runtimes.ollama.running) {
        const booted = await ensureOllamaRunning();
        if (!booted.ok && !runtimes.openaiLocal.running) {
          return sendJson(res, req, 503, { error: booted.error || 'No local AI runtime running. Start Ollama or llama-server.' });
        }
      }

      const model = String(body.model || REQUIRED_MODEL_DEFAULT).trim();
      const t0 = Date.now();

      if (useOpenAi && runtimes.openaiLocal.running) {
        const aiRes = await fetch(`${runtimes.openaiLocal.url}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            temperature: typeof body.temperature === 'number' ? body.temperature : 0.45,
            max_tokens: typeof body.maxTokens === 'number' ? body.maxTokens : 2048,
            stream: false
          })
        });
        const data = await aiRes.json();
        if (!aiRes.ok) return sendJson(res, req, aiRes.status, { error: data?.error?.message || 'Local OpenAI-compatible runtime error' });
        return sendJson(res, req, 200, {
          ok: true,
          provider: 'openai-local',
          model: data.model || model,
          reply: data.choices?.[0]?.message?.content || '',
          durationMs: Date.now() - t0
        });
      }

      const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: {
            temperature: typeof body.temperature === 'number' ? body.temperature : 0.45,
            num_ctx: typeof body.numCtx === 'number' ? body.numCtx : 8192
          }
        })
      });
      const oData = await ollamaRes.json();
      if (!ollamaRes.ok) {
        return sendJson(res, req, ollamaRes.status, {
          error: oData?.error || 'Ollama failed. Make sure SEA-LION v5 Nemotron 4B is pulled in Htet Studio.'
        });
      }
      return sendJson(res, req, 200, {
        ok: true,
        provider: 'ollama',
        model: oData.model || model,
        reply: oData.message?.content || '',
        durationMs: Date.now() - t0
      });
    }

    return sendJson(res, req, 404, { error: 'Unknown bridge route' });
  } catch (err) {
    return sendJson(res, req, 500, { error: err?.message || 'Local bridge internal error' });
  }
});

ensureWorkspaceDirs().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`\n  Htet Studio Local + Cloud + Web Bridge active:`);
    console.log(`  • Endpoint : http://${HOST}:${PORT}`);
    console.log(`  • Mac Root : ${ROOT_DIR}`);
    console.log(`  • Zones    : local/ · cloud/ · web/ · ai/models/`);
    console.log(`  • Allowed  : https://htet.uk/studio\n`);
  });
});
