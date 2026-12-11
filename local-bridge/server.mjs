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
  audio: path.join(ROOT_DIR, 'audio'),
  models: path.join(ROOT_DIR, 'ai', 'models'),
  tts: path.join(ROOT_DIR, 'ai', 'tts'),
  prompts: path.join(ROOT_DIR, 'ai', 'prompts'),
  engines: path.join(ROOT_DIR, 'engines')
};
const VENV_DIR = path.join(ROOT_DIR, 'ai', 'venv');
const VENV_PY = path.join(VENV_DIR, 'bin', 'python3');
const HF_CACHE_DIR = path.join(ROOT_DIR, 'ai', 'hf-cache');
const PREFS_FILE = path.join(ROOT_DIR, 'ai', 'preferences.json');

const MODEL_CATALOG = [
  { id: 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', label: 'SEA-LION v5 Nemotron 4B (Q4_K_M)', sizeGb: 5.3, role: 'Myanmar + English + SEA Research', ramOk16: true },
  { id: 'qwen3.5:0.8b', label: 'Qwen 3.5 0.8B', sizeGb: 1.3, role: 'Category, Tag & Quick Summary', ramOk16: true },
  { id: 'qwen3.5:2b', label: 'Qwen 3.5 2B', sizeGb: 3.0, role: 'Basic Text & Meta Extraction', ramOk16: true },
  { id: 'qwen3.5:4b', label: 'Qwen 3.5 4B', sizeGb: 3.8, role: 'Lightweight Editorial Assistant', ramOk16: true },
  { id: 'gemma4:e2b', label: 'Gemma 4 E2B (128K)', sizeGb: 5.8, role: 'Bilingual Analysis & Translation', ramOk16: true },
  { id: 'qwen3.5:9b', label: 'Qwen 3.5 9B', sizeGb: 7.2, role: 'Article & Research Analysis', ramOk16: true },
  { id: 'gemma4:12b', label: 'Gemma 4 12B', sizeGb: 8.0, role: 'General Editorial Analysis', ramOk16: true },
  { id: 'bge-m3:567m', label: 'BGE-M3 567M (Embeddings)', sizeGb: 1.2, role: 'Semantic Search & Related Posts', ramOk16: true, embeddingOnly: true },
  { id: 'gpt-oss:20b', label: 'OpenAI GPT-OSS 20B (Apache 2.0 · 128K)', sizeGb: 14.0, role: 'Deep Reasoning & Structured Output', ramOk16: false },
  { id: 'gemma4:26b', label: 'Gemma 4 26B', sizeGb: 18.0, role: 'Advanced Manuscript Review', ramOk16: false },
  { id: 'qwen3.5:27b', label: 'Qwen 3.5 27B', sizeGb: 19.0, role: 'Research & Argumentation', ramOk16: false },
  { id: 'gemma4:31b', label: 'Gemma 4 31B', sizeGb: 20.0, role: 'Advanced Language Analysis', ramOk16: false },
  { id: 'gpt-oss:120b', label: 'OpenAI GPT-OSS 120B', sizeGb: 65.0, role: 'High-Memory Research Workstation', ramOk16: false }
];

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
  await fsp.mkdir(HF_CACHE_DIR, { recursive: true });
}

async function readPreferences() {
  try {
    const raw = await fsp.readFile(PREFS_FILE, 'utf8');
    const p = JSON.parse(raw);
    return typeof p === 'object' && p ? p : {};
  } catch {
    return { favorites: [], liked: [], hidden: [], notes: {}, defaultVoice: 'macos-Samantha', defaultSpeed: 1.0 };
  }
}

async function writePreferences(prefs) {
  await fsp.mkdir(path.dirname(PREFS_FILE), { recursive: true });
  await fsp.writeFile(PREFS_FILE, JSON.stringify({ ...prefs, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
}

const WEIGHT_EXT_RE = /\.(gguf|onnx|safetensors|bin|pt|pth|npz|ckpt|h5|tflite|mlmodel|msgpack|model|tiktoken)$/i;

async function inspectModelWeightsDir(dirPath, depth = 0) {
  let bytes = 0;
  let weightFiles = 0;
  let totalFiles = 0;
  if (depth > 4 || !fs.existsSync(dirPath)) return { hasWeights: false, bytes: 0, weightFiles: 0, totalFiles: 0 };
  try {
    const entries = await fsp.readdir(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === '.DS_Store' || ent.name === '.cache' || ent.name === '.huggingface' || ent.name === '.locks' || ent.name.endsWith('.incomplete') || ent.name.endsWith('.lock')) continue;
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        const sub = await inspectModelWeightsDir(full, depth + 1);
        bytes += sub.bytes;
        weightFiles += sub.weightFiles;
        totalFiles += sub.totalFiles;
      } else if (ent.isFile() || ent.isSymbolicLink()) {
        try {
          const st = await fsp.stat(full);
          if (st.size > 0) {
            totalFiles += 1;
            bytes += st.size;
            if (WEIGHT_EXT_RE.test(ent.name) && st.size >= 64 * 1024) {
              weightFiles += 1;
            }
          }
        } catch {}
      }
    }
  } catch {}
  const hasWeights = weightFiles > 0 || (totalFiles >= 2 && bytes >= 512 * 1024);
  return { hasWeights, bytes, weightFiles, totalFiles };
}

async function probeTtsAndVenv() {
  const out = {
    sayAvailable: fs.existsSync('/usr/bin/say'),
    ffmpegAvailable: fs.existsSync('/opt/homebrew/bin/ffmpeg') || fs.existsSync('/usr/local/bin/ffmpeg'),
    venvReady: fs.existsSync(VENV_PY),
    pythonPackages: {},
    installedDirs: [],
    installedDetails: {},
    hfCachedRepos: []
  };
  if (out.venvReady) {
    try {
      const { stdout } = await execFileAsync(VENV_PY, [
        '-c',
        'import importlib.util as u, json; pkgs=["edge_tts","kokoro","kittentts","qwen_tts","f5_myanmar_tts","myanmartts","omnivoice","voxcpm","transformers","ctranslate2","huggingface_hub","mlx_whisper","sentence_transformers","torch","sentencepiece"]; print(json.dumps({p: u.find_spec(p) is not None for p in pkgs}))'
      ]);
      out.pythonPackages = JSON.parse(stdout.trim() || '{}');
    } catch {}
  }
  try {
    for (const parent of [ZONES.tts, ZONES.models]) {
      const ents = await fsp.readdir(parent, { withFileTypes: true });
      for (const ent of ents) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const key = `${path.basename(parent)}/${ent.name}`;
        const info = await inspectModelWeightsDir(path.join(parent, ent.name));
        if (info.hasWeights) {
          out.installedDirs.push(key);
          out.installedDetails[key] = { sizeMb: +(info.bytes / 1024 / 1024).toFixed(1), files: info.totalFiles };
        }
      }
    }
  } catch {}
  try {
    const hubRoots = [path.join(HF_CACHE_DIR, 'hub'), path.join(os.homedir(), '.cache', 'huggingface', 'hub')];
    const seen = new Set();
    for (const hubDir of hubRoots) {
      if (!fs.existsSync(hubDir)) continue;
      const ents = await fsp.readdir(hubDir, { withFileTypes: true });
      for (const ent of ents) {
        if (!ent.isDirectory() || !ent.name.startsWith('models--')) continue;
        const repo = ent.name.slice('models--'.length).replace(/--/g, '/');
        if (seen.has(repo)) continue;
        const info = await inspectModelWeightsDir(path.join(hubDir, ent.name));
        if (info.hasWeights) {
          seen.add(repo);
          out.hfCachedRepos.push(repo);
          out.installedDetails[`hf:${repo}`] = { sizeMb: +(info.bytes / 1024 / 1024).toFixed(1), files: info.totalFiles };
        }
      }
    }
  } catch {}
  return out;
}

async function ensureVenvReady() {
  if (fs.existsSync(VENV_PY)) return VENV_PY;
  await execFileAsync('python3', ['-m', 'venv', VENV_DIR]);
  await execFileAsync(VENV_PY, ['-m', 'pip', 'install', '--upgrade', 'pip']);
  return VENV_PY;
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

async function probeEnglishEngines() {
  const engines = {
    languageTool: { available: false, binaryAvailable: false, url: '', bin: '' },
    vale: { available: false, bin: '' },
    harper: { available: false, path: '' }
  };

  for (const ltp of ['/opt/homebrew/bin/languagetool-server', '/usr/local/bin/languagetool-server']) {
    if (fs.existsSync(ltp)) {
      engines.languageTool.binaryAvailable = true;
      engines.languageTool.bin = ltp;
      break;
    }
  }
  if (!engines.languageTool.binaryAvailable) {
    try {
      const { stdout } = await execFileAsync('which', ['languagetool-server']);
      if (stdout.trim()) {
        engines.languageTool.binaryAvailable = true;
        engines.languageTool.bin = stdout.trim();
      }
    } catch {}
  }

  for (const ltUrl of ['http://127.0.0.1:8081', 'http://127.0.0.1:8010']) {
    try {
      const r = await fetchWithTimeout(`${ltUrl}/v2/languages`, {}, 900);
      if (r.ok) {
        engines.languageTool = { ...engines.languageTool, available: true, binaryAvailable: true, url: ltUrl };
        break;
      }
    } catch {}
  }

  for (const vp of ['/opt/homebrew/bin/vale', '/usr/local/bin/vale']) {
    if (fs.existsSync(vp)) {
      engines.vale = { available: true, bin: vp };
      break;
    }
  }
  if (!engines.vale.available) {
    try {
      const { stdout } = await execFileAsync('which', ['vale']);
      if (stdout.trim()) engines.vale = { available: true, bin: stdout.trim() };
    } catch {}
  }

  const harperPkg = path.join(ZONES.engines, 'node_modules', 'harper.js');
  if (fs.existsSync(harperPkg)) {
    engines.harper = { available: true, path: harperPkg };
  }
  return engines;
}

const activeJobs = new Map();
let bridgeJobSeq = 0;

function createBridgeJob({ title, category = 'download', phase = 'Starting...', detail = '' } = {}) {
  const id = `job-${Date.now().toString(36)}-${++bridgeJobSeq}`;
  const now = Date.now();
  const job = {
    id,
    title: String(title || 'Mac Bridge Task'),
    category,
    status: 'active',
    pct: 0,
    loadedBytes: 0,
    totalBytes: 0,
    speedBps: 0,
    etaSec: 0,
    phase: String(phase || ''),
    detail: String(detail || ''),
    startedAt: now,
    updatedAt: now,
    finishedAt: 0,
    cancelled: false,
    _child: null,
    _abortCtrl: null,
    _samples: []
  };
  activeJobs.set(id, job);
  if (activeJobs.size > 40) {
    for (const [oldId, oldJob] of activeJobs.entries()) {
      if (activeJobs.size <= 40) break;
      if (oldJob.status !== 'active') activeJobs.delete(oldId);
    }
  }
  return {
    id,
    job,
    setChild(child) { job._child = child; },
    setAbort(ctrl) { job._abortCtrl = ctrl; },
    update(patch = {}) {
      if (job.cancelled) return;
      const t = Date.now();
      job.updatedAt = t;
      if (typeof patch.totalBytes === 'number' && patch.totalBytes >= 0) job.totalBytes = patch.totalBytes;
      if (typeof patch.loadedBytes === 'number' && patch.loadedBytes >= 0) {
        job.loadedBytes = patch.loadedBytes;
        job._samples.push({ t, b: patch.loadedBytes });
        while (job._samples.length > 1 && t - job._samples[0].t > 3000) job._samples.shift();
        const dt = Math.max(0.1, (t - job._samples[0].t) / 1000);
        const db = patch.loadedBytes - job._samples[0].b;
        job.speedBps = job._samples.length > 1 && db >= 0
          ? db / dt
          : patch.loadedBytes / Math.max(0.2, (t - job.startedAt) / 1000);
        if (job.totalBytes > 0 && job.speedBps > 0) {
          job.etaSec = Math.max(0, (job.totalBytes - patch.loadedBytes) / job.speedBps);
        }
      }
      if (typeof patch.pct === 'number' && Number.isFinite(patch.pct)) {
        job.pct = Math.max(0, Math.min(100, patch.pct));
      } else if (job.totalBytes > 0) {
        job.pct = Math.min(100, (job.loadedBytes / job.totalBytes) * 100);
      }
      if (typeof patch.phase === 'string') job.phase = patch.phase;
      if (typeof patch.detail === 'string') job.detail = patch.detail;
    },
    complete(msg = 'Completed ✓', finalBytes = 0) {
      if (job.cancelled) return;
      job.status = 'done';
      job.pct = 100;
      job.etaSec = 0;
      job.updatedAt = Date.now();
      job.finishedAt = job.updatedAt;
      if (finalBytes > 0) { job.loadedBytes = finalBytes; job.totalBytes = finalBytes; }
      else if (job.totalBytes > 0) job.loadedBytes = job.totalBytes;
      if (msg) job.phase = msg;
      job._child = null;
      job._abortCtrl = null;
    },
    fail(errMsg = 'Failed') {
      if (job.cancelled) return;
      job.status = 'error';
      job.updatedAt = Date.now();
      job.finishedAt = job.updatedAt;
      job.phase = String(errMsg || 'Failed');
      job._child = null;
      job._abortCtrl = null;
    },
    cancel() {
      job.cancelled = true;
      job.status = 'cancelled';
      job.updatedAt = Date.now();
      job.finishedAt = job.updatedAt;
      job.phase = 'Cancelled by user';
      try { job._abortCtrl?.abort?.(); } catch {}
      try { job._child?.kill?.('SIGTERM'); } catch {}
      job._child = null;
      job._abortCtrl = null;
    }
  };
}

function serializeJob(job) {
  return {
    id: job.id,
    source: 'mac-bridge',
    title: job.title,
    category: job.category,
    status: job.status,
    pct: +Number(job.pct || 0).toFixed(1),
    loadedBytes: job.loadedBytes || 0,
    totalBytes: job.totalBytes || 0,
    speedBps: Math.round(job.speedBps || 0),
    etaSec: Math.round(job.etaSec || 0),
    elapsedSec: +((((job.finishedAt || Date.now()) - job.startedAt) / 1000).toFixed(1)),
    phase: job.phase,
    detail: job.detail,
    startedAt: job.startedAt,
    updatedAt: job.updatedAt,
    finishedAt: job.finishedAt
  };
}

async function detectStartupPipJob() {
  const pidFile = path.join(ROOT_DIR, 'bridge', 'pip-setup.pid');
  const logFile = path.join(ROOT_DIR, 'bridge', 'pip-setup.log');
  if (!fs.existsSync(pidFile)) return null;
  try {
    const pid = Number((await fsp.readFile(pidFile, 'utf8')).trim());
    if (!pid) return null;
    try { process.kill(pid, 0); } catch { return null; }
    let tail = 'Installing Mac runtime dependencies...';
    if (fs.existsSync(logFile)) {
      const txt = await fsp.readFile(logFile, 'utf8');
      const lines = txt.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length) tail = lines[lines.length - 1].slice(0, 90);
    }
    return {
      id: `startup-pip-${pid}`,
      source: 'mac-bridge',
      title: 'Start-Htet-Local Background Runtime Setup',
      category: 'engine',
      status: 'active',
      pct: 50,
      loadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      etaSec: 0,
      elapsedSec: 0,
      phase: tail,
      detail: 'pip install in ~/HtetStudioLocal/ai/venv',
      startedAt: Date.now(),
      updatedAt: Date.now(),
      finishedAt: 0,
      _pid: pid
    };
  } catch { return null; }
}

function startNdjson(res, req) {
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'X-Accel-Buffering': 'no',
    ...corsHeaders(req)
  });
  return (obj) => {
    try { res.write(`${JSON.stringify(obj)}\n`); } catch {}
  };
}

function parseLastRunnerJson(stdout) {
  const line = String(stdout || '').trim().split(/\r?\n/).reverse().find(l => l.trim().startsWith('{'));
  if (!line) return {};
  try { return JSON.parse(line); } catch { return {}; }
}

function runSpawnStreaming(bin, args, opts = {}, onLine = null, jobHandle = null) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    jobHandle?.setChild?.(child);
    let stdoutAll = '';
    let stderrAll = '';
    let bufOut = '';
    let bufErr = '';
    const flushLines = (chunk, isErr) => {
      const txt = chunk.toString('utf8');
      if (isErr) stderrAll += txt;
      else stdoutAll += txt;
      if (isErr) bufErr += txt;
      else bufOut += txt;
      const lines = (isErr ? bufErr : bufOut).split(/\r?\n/);
      const rem = lines.pop() || '';
      if (isErr) bufErr = rem;
      else bufOut = rem;
      for (const l of lines) {
        if (l.trim() && onLine) onLine(l, isErr);
      }
    };
    child.stdout.on('data', d => flushLines(d, false));
    child.stderr.on('data', d => flushLines(d, true));
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (bufOut.trim() && onLine) onLine(bufOut, false);
      if (bufErr.trim() && onLine) onLine(bufErr, true);
      if (jobHandle?.job?.cancelled || signal === 'SIGTERM') {
        return reject(new Error('Cancelled by user'));
      }
      if (code === 0) resolve({ stdout: stdoutAll, stderr: stderrAll });
      else {
        const lastJsonErr = stdoutAll.trim().split(/\r?\n/).reverse().find(l => l.startsWith('{'));
        let parsedMsg = '';
        if (lastJsonErr) {
          try { parsedMsg = JSON.parse(lastJsonErr).error || ''; } catch {}
        }
        reject(new Error(parsedMsg || stderrAll.trim().slice(-600) || `Command exited with code ${code}`));
      }
    });
  });
}

async function detectBrewBinary() {
  for (const bp of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']) {
    if (fs.existsSync(bp)) return bp;
  }
  try {
    const { stdout } = await execFileAsync('which', ['brew']);
    return stdout.trim() || null;
  } catch { return null; }
}

async function detectFfmpegBinary() {
  for (const fp of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
    if (fs.existsSync(fp)) return fp;
  }
  try {
    const { stdout } = await execFileAsync('which', ['ffmpeg']);
    return stdout.trim() || null;
  } catch { return null; }
}

async function installPipPackagesStreaming(py, pkgList, emit, basePct = 5, spanPct = 20, jobHandle = null) {
  if (!pkgList.length) return;
  const disk = await getDiskInfo();
  if (typeof disk?.availGb === 'number' && disk.availGb < 0.6) {
    throw new Error(`MacBook Disk Space Critically Low (${disk.availGb} GB free). Free at least 1–2 GB in Downloads or Trash before installing Python packages.`);
  }
  let seenCount = 0;
  const initPhase = `Installing Python packages: ${pkgList.join(', ')}...`;
  emit({ type: 'progress', pct: basePct, phase: initPhase, detail: 'pip' });
  jobHandle?.update({ pct: basePct, phase: initPhase, detail: 'pip' });
  await runSpawnStreaming(py, ['-m', 'pip', 'install', '--no-cache-dir', ...pkgList], { maxBuffer: 10 * 1024 * 1024 }, (line) => {
    const clean = line.trim();
    if (/Collecting|Downloading|Installing collected|Successfully installed/i.test(clean)) {
      seenCount++;
      const p = Math.min(basePct + spanPct - 1, basePct + seenCount * 2.5);
      const ph = clean.slice(0, 76);
      emit({ type: 'progress', pct: p, phase: ph, detail: pkgList.join(', ') });
      jobHandle?.update({ pct: p, phase: ph, detail: pkgList.join(', ') });
    }
  }, jobHandle);
  const donePhase = `Installed Python runtime (${pkgList.join(', ')}) ✓`;
  emit({ type: 'progress', pct: basePct + spanPct, phase: donePhase });
  jobHandle?.update({ pct: basePct + spanPct, phase: donePhase });
}

async function downloadHfRepoStreaming(py, hfRepo, dest, emit, basePct = 25, spanPct = 72, allowPatterns = null, jobHandle = null) {
  const disk = await getDiskInfo();
  if (typeof disk?.availGb === 'number' && disk.availGb < 0.6) {
    throw new Error(`MacBook Disk Space Critically Low (${disk.availGb} GB free). Free at least 1–2 GB before downloading ${hfRepo}.`);
  }
  const fetchMsg = `Fetching file sizes from HuggingFace (${hfRepo})...`;
  emit({ type: 'progress', pct: basePct, phase: fetchMsg, detail: hfRepo });
  jobHandle?.update({ pct: basePct, phase: fetchMsg, detail: hfRepo });
  const patternsJson = Array.isArray(allowPatterns) && allowPatterns.length ? JSON.stringify(allowPatterns) : '';
  const pyScript = `
import os, sys, json, threading, time, fnmatch, shutil
os.environ["HF_HUB_DISABLE_XET"] = "1"
os.environ["HF_HUB_ENABLE_HF_TRANSFER"] = "0"
from huggingface_hub import HfApi, snapshot_download

repo_id = sys.argv[1]
dest = sys.argv[2]
patterns_raw = sys.argv[3] if len(sys.argv) > 3 else ""
allow_patterns = json.loads(patterns_raw) if patterns_raw else None
os.makedirs(dest, exist_ok=True)

total_bytes = 0
try:
    info = HfApi().repo_info(repo_id=repo_id, files_metadata=True)
    for sib in (info.siblings or []):
        if sib.size:
            if allow_patterns and not any(fnmatch.fnmatch(sib.rfilename, p.replace("**", "*")) or sib.rfilename.startswith(p.replace("/**", "/").replace("**", "")) for p in allow_patterns):
                continue
            total_bytes += int(sib.size)
except Exception:
    pass

stop_ev = threading.Event()

def calc_dir_bytes(path):
    tot = 0
    latest_name = ""
    for root, _, files in os.walk(path):
        for f in files:
            if f in (".DS_Store",): continue
            fp = os.path.join(root, f)
            try:
                tot += os.path.getsize(fp)
                if not f.endswith(".lock"):
                    latest_name = f.replace(".incomplete", "")
            except Exception:
                pass
    return tot, latest_name

def monitor():
    last_b = -1
    while not stop_ev.is_set():
        b, name = calc_dir_bytes(dest)
        if b != last_b:
            last_b = b
            print("PROGRESS:" + json.dumps({"loadedBytes": b, "totalBytes": total_bytes, "file": name}, ensure_ascii=False), flush=True)
        time.sleep(0.35)

t = threading.Thread(target=monitor, daemon=True)
t.start()
try:
    kwargs = {"repo_id": repo_id, "local_dir": dest, "ignore_patterns": ["checkpoint-*", "*.msgpack", "*.h5"]}
    if allow_patterns:
        kwargs["allow_patterns"] = allow_patterns
    snapshot_download(**kwargs)
    shutil.rmtree(os.path.join(dest, ".cache"), ignore_errors=True)
finally:
    stop_ev.set()
    t.join(timeout=2)
    b, name = calc_dir_bytes(dest)
    print("PROGRESS:" + json.dumps({"loadedBytes": max(b, total_bytes), "totalBytes": max(b, total_bytes), "file": "Complete"}, ensure_ascii=False), flush=True)
`;
  const args = ['-c', pyScript, hfRepo, dest];
  if (patternsJson) args.push(patternsJson);
  await runSpawnStreaming(py, args, {
    env: { ...process.env, HF_HOME: HF_CACHE_DIR, HF_HUB_DISABLE_XET: '1', HF_HUB_ENABLE_HF_TRANSFER: '0' }
  }, (line) => {
    if (line.startsWith('PROGRESS:')) {
      try {
        const p = JSON.parse(line.slice(9));
        const loaded = Number(p.loadedBytes || 0);
        const total = Number(p.totalBytes || 0);
        const frac = total > 0 ? Math.min(1, loaded / total) : 0.25;
        const pct = basePct + frac * spanPct;
        const ph = `Downloading ${hfRepo.split('/').pop()} (${p.file || 'weights'})...`;
        const det = total > 0 ? `${(loaded / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB` : `${(loaded / 1048576).toFixed(1)} MB`;
        emit({ type: 'progress', pct: +pct.toFixed(1), loadedBytes: loaded, totalBytes: total, phase: ph, detail: det });
        jobHandle?.update({ pct: +pct.toFixed(1), loadedBytes: loaded, totalBytes: total, phase: ph, detail: det });
      } catch {}
    }
  }, jobHandle);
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
      const [localFiles, cloudFiles, webFiles, audioFiles, modelFiles, disk, runtimes, ollamaBin, engines, ttsInfo, preferences] = await Promise.all([
        listZoneFiles('local'),
        listZoneFiles('cloud'),
        listZoneFiles('web'),
        listZoneFiles('audio'),
        listZoneFiles('models'),
        getDiskInfo(),
        probeAiRuntimes(),
        detectOllamaBinary(),
        probeEnglishEngines(),
        probeTtsAndVenv(),
        readPreferences()
      ]);

      const allModels = [
        ...runtimes.ollama.models.map(m => ({ ...m, provider: 'ollama' })),
        ...runtimes.openaiLocal.models.map(m => ({ ...m, provider: 'openai-local' }))
      ];
      const hasSeaLion = allModels.some(m => /sea-lion|sealion|nemotron.*v5/i.test(m.name));
      const hasBgeM3 = allModels.some(m => /bge-m3/i.test(m.name));
      const localGgufs = modelFiles.filter(f => /\.gguf$/i.test(f.name));

      return sendJson(res, req, 200, {
        ok: true,
        bridgeVersion: '1.2.5',
        activeJobsCount: Array.from(activeJobs.values()).filter(j => j.status === 'active').length + ((await detectStartupPipJob()) ? 1 : 0),
        rootDir: ROOT_DIR,
        zones: ZONES,
        counts: {
          local: localFiles.length,
          cloud: cloudFiles.length,
          web: webFiles.length,
          audio: audioFiles.length,
          models: modelFiles.length
        },
        disk,
        ollamaBinary: ollamaBin,
        runtimes,
        engines,
        ttsInfo,
        preferences,
        catalog: MODEL_CATALOG,
        hasSeaLion,
        hasBgeM3,
        recommendedModel: REQUIRED_MODEL_DEFAULT,
        localGgufs
      });
    }

    if (req.method === 'GET' && route === '/api/local/jobs') {
      const startupPip = await detectStartupPipJob();
      const list = Array.from(activeJobs.values()).map(serializeJob);
      if (startupPip) list.unshift(startupPip);
      list.sort((a, b) => ((b.status === 'active' ? 1 : 0) - (a.status === 'active' ? 1 : 0)) || ((b.updatedAt || 0) - (a.updatedAt || 0)));
      const disk = await getDiskInfo();
      return sendJson(res, req, 200, {
        ok: true,
        bridgeVersion: '1.2.5',
        activeCount: list.filter(j => j.status === 'active').length,
        disk,
        jobs: list
      });
    }

    if (req.method === 'POST' && route === '/api/local/jobs/cancel') {
      const body = await readJsonBody(req).catch(() => ({}));
      const id = String(body.id || '').trim();
      const startupPip = await detectStartupPipJob();
      if (startupPip && startupPip.id === id && startupPip._pid) {
        try { process.kill(startupPip._pid, 'SIGTERM'); } catch {}
        await fsp.unlink(path.join(ROOT_DIR, 'bridge', 'pip-setup.pid')).catch(() => {});
        return sendJson(res, req, 200, { ok: true, cancelled: id });
      }
      const existing = activeJobs.get(id);
      if (!existing) return sendJson(res, req, 404, { error: 'Job not found' });
      existing.cancelled = true;
      existing.status = 'cancelled';
      existing.finishedAt = Date.now();
      existing.phase = 'Cancelled by user';
      try { existing._abortCtrl?.abort?.(); } catch {}
      try { existing._child?.kill?.('SIGTERM'); } catch {}
      return sendJson(res, req, 200, { ok: true, cancelled: id });
    }

    if (req.method === 'POST' && route === '/api/local/jobs/clear') {
      for (const [id, job] of activeJobs.entries()) {
        if (job.status !== 'active') activeJobs.delete(id);
      }
      return sendJson(res, req, 200, { ok: true });
    }

    if (req.method === 'GET' && route === '/api/local/preferences') {
      return sendJson(res, req, 200, { ok: true, preferences: await readPreferences() });
    }

    if (req.method === 'POST' && route === '/api/local/preferences') {
      const body = await readJsonBody(req);
      const next = body.preferences && typeof body.preferences === 'object' ? body.preferences : body;
      await writePreferences(next);
      return sendJson(res, req, 200, { ok: true, preferences: next });
    }

    if (req.method === 'GET' && route === '/api/local/audio') {
      const name = url.searchParams.get('name') || '';
      const resolved = resolveZoneFile('audio', name);
      if (!resolved || !fs.existsSync(resolved.target)) return sendJson(res, req, 404, { error: 'Audio file not found' });
      const ext = path.extname(resolved.safe).toLowerCase();
      const mime = ext === '.wav' ? 'audio/wav' : ext === '.m4a' ? 'audio/mp4' : 'audio/mpeg';
      const buf = await fsp.readFile(resolved.target);
      res.writeHead(200, { 'Content-Type': mime, 'Content-Length': buf.length, ...corsHeaders(req) });
      return res.end(buf);
    }

    if (req.method === 'GET' && route === '/api/local/files') {
      const zone = url.searchParams.get('zone') || 'all';
      const targetZones = zone === 'all' ? ['local', 'cloud', 'web', 'audio', 'models', 'tts', 'prompts'] : [zone];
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

    if (req.method === 'POST' && route === '/api/local/tts/synthesize') {
      const body = await readJsonBody(req);
      const text = String(body.text || '').trim().slice(0, 60000);
      if (!text) return sendJson(res, req, 400, { error: 'text required' });
      const engine = String(body.engine || 'macos-say');
      const voice = String(body.voice || 'Samantha').replace(/[^a-zA-Z0-9._ \-]/g, '').trim();
      const rate = Math.max(0.6, Math.min(1.6, Number(body.rate || 1.0)));
      const fmt = body.format === 'wav' ? 'wav' : 'mp3';
      const wantStream = body.stream === true;
      const baseSlug = sanitizeFileName(String(body.slug || 'article').replace(/[^a-zA-Z0-9\-_]+/g, '-').slice(0, 48)) || 'article';
      const stamp = new Date().toISOString().slice(0, 10);
      const outName = `${baseSlug}-${voice.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'voice'}-${stamp}.${fmt}`;
      const resolved = resolveZoneFile('audio', outName);
      if (!resolved) return sendJson(res, req, 400, { error: 'Invalid audio filename' });

      const emit = wantStream ? startNdjson(res, req) : () => {};
      const sendErr = (status, msg) => {
        job.fail(msg);
        return wantStream ? (emit({ type: 'error', error: msg }), res.end()) : sendJson(res, req, status, { error: msg });
      };
      const job = createBridgeJob({
        title: `Voice Synthesis · ${voice}`,
        category: 'tts',
        phase: `Starting ${engine} (${voice})...`
      });

      try {
        if (engine === 'macos-say') {
          const p1 = `Step 1/2: Synthesizing macOS Voice (${voice})...`;
          emit({ type: 'progress', pct: 20, phase: p1 });
          job.update({ pct: 20, phase: p1 });
          const wpm = Math.round(175 * rate);
          const aiffTmp = path.join(os.tmpdir(), `htet-say-${Date.now()}.aiff`);
          const txtTmp = path.join(os.tmpdir(), `htet-say-${Date.now()}.txt`);
          try {
            await fsp.writeFile(txtTmp, text, 'utf8');
            await execFileAsync('/usr/bin/say', ['-v', voice || 'Samantha', '-r', String(wpm), '-f', txtTmp, '-o', aiffTmp]);
            const p2 = `Step 2/2: Encoding ${fmt.toUpperCase()} via ffmpeg...`;
            emit({ type: 'progress', pct: 70, phase: p2 });
            job.update({ pct: 70, phase: p2 });
            const ffBin = (await detectFfmpegBinary()) || 'ffmpeg';
            if (fmt === 'mp3') {
              await execFileAsync(ffBin, ['-y', '-i', aiffTmp, '-c:a', 'libmp3lame', '-q:a', '3', resolved.target]);
            } else {
              await execFileAsync(ffBin, ['-y', '-i', aiffTmp, '-ar', '24000', '-ac', '1', resolved.target]);
            }
          } finally {
            await fsp.unlink(aiffTmp).catch(() => {});
            await fsp.unlink(txtTmp).catch(() => {});
          }
        } else {
          const s1 = `Step 1/3: Checking MacBook runtime for ${engine}...`;
          emit({ type: 'progress', pct: 4, phase: s1 });
          job.update({ pct: 4, phase: s1 });
          const py = await ensureVenvReady();
          const currentTts = await probeTtsAndVenv();
          const needPkgs = [];
          if (engine === 'edge-tts' && !currentTts.pythonPackages?.edge_tts) needPkgs.push('edge-tts');
          if (engine === 'kitten-tts' && !currentTts.pythonPackages?.kittentts) needPkgs.push('kittentts', 'soundfile', 'huggingface_hub');
          if (engine === 'kokoro' && !currentTts.pythonPackages?.kokoro) needPkgs.push('kokoro', 'soundfile', 'numpy', 'huggingface_hub');
          if (engine === 'howard-0.6b' && !currentTts.pythonPackages?.qwen_tts) needPkgs.push('qwen-tts', 'soundfile', 'numpy', 'huggingface_hub', 'torch');
          if (engine === 'f5-myanmar-tts' && !currentTts.pythonPackages?.f5_myanmar_tts) needPkgs.push('f5-myanmar-tts', 'soundfile', 'numpy', 'huggingface_hub', 'torch');
          if (engine === 'myanmar-tts' && !currentTts.pythonPackages?.myanmartts) needPkgs.push('myanmartts', 'soundfile', 'numpy', 'huggingface_hub', 'torch');
          if (engine === 'omnivoice' && !currentTts.pythonPackages?.omnivoice) needPkgs.push('omnivoice', 'soundfile', 'numpy', 'huggingface_hub', 'torch');
          if (engine === 'voxcpm2' && !currentTts.pythonPackages?.voxcpm) needPkgs.push('voxcpm', 'soundfile', 'numpy', 'huggingface_hub', 'torch');
          if (engine === 'nara-mini-v1' || engine === 'nara-browser') {
            if (!currentTts.pythonPackages?.huggingface_hub) needPkgs.push('huggingface_hub');
          }
          if (needPkgs.length) {
            await installPipPackagesStreaming(py, needPkgs, emit, 6, 16, job);
          }

          if (engine === 'nara-mini-v1' || engine === 'nara-browser') {
            const voiceId = (voice || 'shoon').toLowerCase();
            const naraDest = path.join(ZONES.tts, 'nara-mini-v1');
            const needModel = !fs.existsSync(path.join(naraDest, 'onnx', voiceId, 'encoder.onnx')) || !fs.existsSync(path.join(naraDest, 'frontend', 'nara_frontend.py'));
            if (needModel) {
              await downloadHfRepoStreaming(
                py,
                'YeeNyunn/nara-mini-v1',
                naraDest,
                emit,
                8,
                42,
                ['frontend/**', 'config.json', 'inference_config.json', `onnx/${voiceId}/**`],
                job
              );
            }
            const s2 = `Step 2/3: Running Nara Mini v1 (${voiceId}) ONNX on Mac...`;
            emit({ type: 'progress', pct: 52, phase: s2 });
            job.update({ pct: 52, phase: s2 });
          } else {
            const s2 = `Step 2/3: Running ${engine} (${voice})...`;
            emit({ type: 'progress', pct: 22, phase: s2 });
            job.update({ pct: 22, phase: s2 });
          }

          const runner = path.join(ROOT_DIR, 'bridge', 'ai_runner.py');
          const txtTmp = path.join(os.tmpdir(), `htet-tts-${Date.now()}.txt`);
          let refTmp = '';
          await fsp.writeFile(txtTmp, text, 'utf8');
          if (body.refAudioBase64) {
            const rawExt = String(body.refAudioExt || 'wav').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'wav';
            refTmp = path.join(os.tmpdir(), `htet-ref-${Date.now()}.${rawExt}`);
            await fsp.writeFile(refTmp, Buffer.from(String(body.refAudioBase64), 'base64'));
          }
          const runnerArgs = [
            runner, 'tts', '--engine', engine, '--voice', voice, '--model-id', String(body.modelId || ''), '--rate', String(rate), '--text-file', txtTmp, '--out', resolved.target
          ];
          if (refTmp) runnerArgs.push('--ref-audio', refTmp);
          if (body.refText) runnerArgs.push('--ref-text', String(body.refText));
          if (body.stylePrompt) runnerArgs.push('--style', String(body.stylePrompt));
          try {
            await runSpawnStreaming(py, runnerArgs, { env: { ...process.env, HTET_LOCAL_DIR: ROOT_DIR, HF_HOME: HF_CACHE_DIR } }, (line) => {
              if (line.startsWith('PROGRESS:')) {
                try {
                  const p = JSON.parse(line.slice(9));
                  emit({ type: 'progress', pct: p.pct, phase: p.phase, detail: p.detail });
                  job.update({ pct: p.pct, phase: p.phase, detail: p.detail });
                } catch {}
              }
            }, job);
          } finally {
            await fsp.unlink(txtTmp).catch(() => {});
            if (refTmp) await fsp.unlink(refTmp).catch(() => {});
          }
        }

        const buf = await fsp.readFile(resolved.target);
        let durationSec = 0;
        try {
          const { stdout } = await execFileAsync('afinfo', [resolved.target]);
          const dm = stdout.match(/estimated duration:\s*([\d.]+)/i);
          if (dm) durationSec = Math.round(Number(dm[1]) * 10) / 10;
        } catch {}

        const doneMsg = `Audio Ready: ${resolved.safe} (${Math.round(buf.length / 1024)} KB · ${durationSec || '?'}s)`;
        job.complete(doneMsg, buf.length);
        const payload = {
          type: 'done',
          ok: true,
          filename: resolved.safe,
          url: `http://${HOST}:${PORT}/api/local/audio?name=${encodeURIComponent(resolved.safe)}`,
          size: buf.length,
          durationSec,
          engine,
          voice,
          mime: fmt === 'wav' ? 'audio/wav' : 'audio/mpeg',
          base64: buf.toString('base64'),
          message: doneMsg
        };
        if (wantStream) {
          emit(payload);
          return res.end();
        }
        return sendJson(res, req, 200, payload);
      } catch (err) {
        return sendErr(500, err.message || 'TTS runner error');
      }
    }

    if (req.method === 'POST' && route === '/api/local/audio/convert') {
      const body = await readJsonBody(req, 60 * 1024 * 1024);
      if (!body.base64) return sendJson(res, req, 400, { error: 'base64 WAV audio required' });
      const rate = Math.max(0.6, Math.min(1.6, Number(body.rate || 1.0)));
      const fmt = body.format === 'wav' ? 'wav' : 'mp3';
      const baseSlug = sanitizeFileName(String(body.slug || 'article').replace(/[^a-zA-Z0-9\-_]+/g, '-').slice(0, 48)) || 'article';
      const voiceSlug = sanitizeFileName(String(body.voice || 'nara').toLowerCase().replace(/[^a-z0-9]+/g, '-')) || 'nara';
      const stamp = new Date().toISOString().slice(0, 10);
      const outName = `${baseSlug}-${voiceSlug}-${stamp}.${fmt}`;
      const resolved = resolveZoneFile('audio', outName);
      if (!resolved) return sendJson(res, req, 400, { error: 'Invalid filename' });
      const wavTmp = path.join(os.tmpdir(), `htet-nara-${Date.now()}.wav`);
      await fsp.writeFile(wavTmp, Buffer.from(body.base64, 'base64'));
      try {
        const ffBin = await detectFfmpegBinary();
        if (!ffBin) return sendJson(res, req, 500, { error: 'ffmpeg not found — click Setup Tools on Mac Local tab.' });
        const ffArgs = ['-y', '-i', wavTmp];
        if (Math.abs(rate - 1.0) > 0.02) ffArgs.push('-filter:a', `atempo=${rate.toFixed(2)}`);
        if (fmt === 'mp3') ffArgs.push('-c:a', 'libmp3lame', '-q:a', '3');
        ffArgs.push(resolved.target);
        await execFileAsync(ffBin, ffArgs);
      } finally {
        await fsp.unlink(wavTmp).catch(() => {});
      }
      const buf = await fsp.readFile(resolved.target);
      let durationSec = 0;
      try {
        const { stdout } = await execFileAsync('afinfo', [resolved.target]);
        const dm = stdout.match(/estimated duration:\s*([\d.]+)/i);
        if (dm) durationSec = Math.round(Number(dm[1]) * 10) / 10;
      } catch {}
      return sendJson(res, req, 200, {
        ok: true,
        filename: resolved.safe,
        url: `http://${HOST}:${PORT}/api/local/audio?name=${encodeURIComponent(resolved.safe)}`,
        size: buf.length,
        durationSec,
        mime: fmt === 'wav' ? 'audio/wav' : 'audio/mpeg',
        base64: buf.toString('base64')
      });
    }

    if (req.method === 'POST' && route === '/api/local/engines/install') {
      const body = await readJsonBody(req);
      const target = String(body.target || '').trim();
      const wantStream = body.stream !== false;
      const emit = wantStream ? startNdjson(res, req) : () => {};
      const job = createBridgeJob({ title: `Setup Tool · ${target}`, category: 'engine', phase: `Starting ${target} setup...` });
      const failOut = (msg) => {
        job.fail(msg);
        return wantStream ? (emit({ type: 'error', error: msg }), res.end()) : sendJson(res, req, 500, { error: msg });
      };

      try {
        const finishOk = async (msg) => {
          job.complete(msg);
          const engines = await probeEnglishEngines();
          const ttsInfo = await probeTtsAndVenv();
          const payload = { type: 'done', ok: true, target, message: msg, engines, ttsInfo };
          if (wantStream) { emit(payload); return res.end(); }
          return sendJson(res, req, 200, payload);
        };

        if (target === 'harper') {
          emit({ type: 'progress', pct: 20, phase: 'Step 1/2: Creating ~/HtetStudioLocal/engines folder...' });
          job.update({ pct: 20, phase: 'Step 1/2: Creating engines folder...' });
          await fsp.mkdir(ZONES.engines, { recursive: true });
          emit({ type: 'progress', pct: 45, phase: 'Step 2/2: Running npm install harper.js...' });
          job.update({ pct: 45, phase: 'Step 2/2: Installing harper.js...' });
          const npmBin = fs.existsSync('/opt/homebrew/bin/npm') ? '/opt/homebrew/bin/npm' : 'npm';
          await runSpawnStreaming(npmBin, ['install', '--no-audit', '--no-fund', 'harper.js'], { cwd: ZONES.engines }, (line) => {
            const ph = `npm: ${line.trim().slice(0, 72)}`;
            emit({ type: 'progress', pct: 75, phase: ph });
            job.update({ pct: 75, phase: ph });
          }, job);
          return await finishOk('Harper Offline Grammar (harper.js) installed ✓');
        }

        if (target === 'vale' || target === 'ffmpeg' || target === 'languagetool') {
          const brew = await detectBrewBinary();
          if (!brew) return failOut('Homebrew (/opt/homebrew/bin/brew) not found on Mac.');
          if (target === 'languagetool') {
            const eng = await probeEnglishEngines();
            if (!eng.languageTool.binaryAvailable) {
              emit({ type: 'progress', pct: 15, phase: 'Installing LanguageTool via Homebrew (this takes ~1 min)...' });
              job.update({ pct: 15, phase: 'Installing LanguageTool via Homebrew...' });
              await runSpawnStreaming(brew, ['install', 'languagetool'], {}, (line) => {
                if (/Pouring|Downloading|Installing|Summary/i.test(line)) {
                  const ph = line.trim().slice(0, 76);
                  emit({ type: 'progress', pct: 55, phase: ph });
                  job.update({ pct: 55, phase: ph });
                }
              }, job);
            }
            emit({ type: 'progress', pct: 80, phase: 'Starting LanguageTool HTTP Server on port 8081...' });
            job.update({ pct: 80, phase: 'Starting LanguageTool Server...' });
            const ltBin = fs.existsSync('/opt/homebrew/bin/languagetool-server') ? '/opt/homebrew/bin/languagetool-server' : 'languagetool-server';
            const child = spawn(ltBin, ['--port', '8081', '--allow-origin'], { detached: true, stdio: 'ignore' });
            child.unref();
            for (let i = 0; i < 16; i++) {
              await new Promise(r => setTimeout(r, 500));
              try {
                const check = await fetchWithTimeout('http://127.0.0.1:8081/v2/languages', {}, 900);
                if (check.ok) break;
              } catch {}
            }
            return await finishOk('LanguageTool Server running on 127.0.0.1:8081 ✓');
          }
          emit({ type: 'progress', pct: 25, phase: `Installing ${target} via Homebrew...` });
          job.update({ pct: 25, phase: `Installing ${target} via Homebrew...` });
          await runSpawnStreaming(brew, ['install', target], {}, (line) => {
            if (/Pouring|Downloading|Installing|Summary/i.test(line)) {
              const ph = line.trim().slice(0, 76);
              emit({ type: 'progress', pct: 65, phase: ph });
              job.update({ pct: 65, phase: ph });
            }
          }, job);
          return await finishOk(`${target} installed cleanly on Mac ✓`);
        }

        if (target === 'start-languagetool') {
          emit({ type: 'progress', pct: 35, phase: 'Starting LanguageTool Server on 127.0.0.1:8081...' });
          job.update({ pct: 35, phase: 'Starting LanguageTool Server...' });
          const ltBin = fs.existsSync('/opt/homebrew/bin/languagetool-server') ? '/opt/homebrew/bin/languagetool-server' : 'languagetool-server';
          const child = spawn(ltBin, ['--port', '8081', '--allow-origin'], { detached: true, stdio: 'ignore' });
          child.unref();
          for (let i = 0; i < 16; i++) {
            await new Promise(r => setTimeout(r, 500));
            try {
              const check = await fetchWithTimeout('http://127.0.0.1:8081/v2/languages', {}, 900);
              if (check.ok) break;
            } catch {}
          }
          return await finishOk('LanguageTool Server started ✓');
        }

        if (target === 'essentials') {
          emit({ type: 'progress', pct: 10, phase: 'Step 1/4: Starting Ollama Engine...' });
          job.update({ pct: 10, phase: 'Step 1/4: Starting Ollama...' });
          await ensureOllamaRunning();
          emit({ type: 'progress', pct: 30, phase: 'Step 2/4: Checking Python Virtualenv & Edge Burmese TTS...' });
          job.update({ pct: 30, phase: 'Step 2/4: Checking Python TTS...' });
          const py = await ensureVenvReady();
          const tInfo = await probeTtsAndVenv();
          if (!tInfo.pythonPackages?.edge_tts) {
            await installPipPackagesStreaming(py, ['edge-tts', 'huggingface_hub'], emit, 32, 28, job);
          }
          emit({ type: 'progress', pct: 68, phase: 'Step 3/4: Checking Harper Offline Grammar (harper.js)...' });
          job.update({ pct: 68, phase: 'Step 3/4: Checking Harper...' });
          const harperPkg = path.join(ZONES.engines, 'node_modules', 'harper.js');
          if (!fs.existsSync(harperPkg)) {
            await fsp.mkdir(ZONES.engines, { recursive: true });
            const npmBin = fs.existsSync('/opt/homebrew/bin/npm') ? '/opt/homebrew/bin/npm' : 'npm';
            await runSpawnStreaming(npmBin, ['install', '--no-audit', '--no-fund', 'harper.js'], { cwd: ZONES.engines }, null, job);
          }
          emit({ type: 'progress', pct: 90, phase: 'Step 4/4: Verifying ffmpeg & local folders...' });
          job.update({ pct: 90, phase: 'Step 4/4: Verifying ffmpeg...' });
          if (!(await detectFfmpegBinary())) {
            const brew = await detectBrewBinary();
            if (brew) await runSpawnStreaming(brew, ['install', 'ffmpeg'], null, null, job);
          }
          return await finishOk('All Essential MacBook AI & Voice Tools Ready ✓');
        }

        return failOut(`Unknown install target: ${target}`);
      } catch (err) {
        return failOut(err.message || 'Engine install failed');
      }
    }

    if (req.method === 'POST' && route === '/api/local/ai/install-pack') {
      const body = await readJsonBody(req);
      const pkgList = Array.isArray(body.pipPackages) ? body.pipPackages.filter(p => /^[a-zA-Z0-9._\-\[\]]+$/.test(p)) : [];
      const hfRepo = body.hfRepo && /^[a-zA-Z0-9._\-]+\/[a-zA-Z0-9._\-]+$/.test(body.hfRepo) ? body.hfRepo : '';
      const allowPatterns = Array.isArray(body.allowPatterns) ? body.allowPatterns.map(s => String(s)).filter(Boolean) : null;
      const subDir = sanitizeFileName(body.subDir || (hfRepo ? hfRepo.split('/')[1] : 'pack'));
      const jobTitle = hfRepo ? `Download ${hfRepo.split('/').pop()}` : `Install ${pkgList.join(', ')}`;
      const job = createBridgeJob({ title: jobTitle, category: body.zone === 'tts' ? 'voice' : 'model', phase: 'Preparing Python environment on MacBook...' });
      const wantStream = body.stream === true;
      const emit = wantStream ? startNdjson(res, req) : () => {};
      const sendErr = (status, msg) => {
        job.fail(msg);
        return wantStream ? (emit({ type: 'error', error: msg }), res.end()) : sendJson(res, req, status, { error: msg });
      };

      try {
        const disk = await getDiskInfo();
        if (disk.availGb > 0 && disk.availGb < 1.2) {
          return sendErr(507, `MacBook Disk (${disk.availGb} GB) နည်းလွန်းနေပါသည်။`);
        }
        emit({ type: 'progress', pct: 3, phase: 'Preparing Python environment on MacBook...' });
        const py = await ensureVenvReady();
        if (pkgList.length) {
          await installPipPackagesStreaming(py, pkgList, emit, 5, hfRepo ? 20 : 88, job);
        }
        if (hfRepo) {
          const dest = path.join(body.zone === 'tts' ? ZONES.tts : ZONES.models, subDir);
          try {
            await downloadHfRepoStreaming(py, hfRepo, dest, emit, pkgList.length ? 26 : 6, pkgList.length ? 70 : 90, allowPatterns, job);
          } catch (dlErr) {
            const check = await inspectModelWeightsDir(dest);
            if (!check.hasWeights) await fsp.rm(dest, { recursive: true, force: true }).catch(() => {});
            throw dlErr;
          }
        }
        const ttsInfo = await probeTtsAndVenv();
        const doneMsg = `${hfRepo || pkgList.join(', ')} Installed ✓`;
        job.complete(doneMsg);
        const donePayload = { type: 'done', ok: true, installed: { pkgList, hfRepo }, ttsInfo, message: doneMsg };
        if (wantStream) { emit(donePayload); return res.end(); }
        return sendJson(res, req, 200, donePayload);
      } catch (err) {
        return sendErr(500, err.message || 'Install pack failed');
      }
    }

    if (req.method === 'DELETE' && route === '/api/local/ai/model') {
      const targetType = url.searchParams.get('type') || 'ollama';
      const id = String(url.searchParams.get('id') || '').trim();
      const hfRepo = String(url.searchParams.get('hfRepo') || '').trim();
      if (!id) return sendJson(res, req, 400, { error: 'id required' });

      if (hfRepo && /^[a-zA-Z0-9._\-]+\/[a-zA-Z0-9._\-]+$/.test(hfRepo)) {
        const hfFolder = `models--${hfRepo.replace(/\//g, '--')}`;
        for (const hubRoot of [path.join(HF_CACHE_DIR, 'hub'), path.join(os.homedir(), '.cache', 'huggingface', 'hub')]) {
          const target = path.join(hubRoot, hfFolder);
          if (fs.existsSync(target)) await fsp.rm(target, { recursive: true, force: true }).catch(() => {});
        }
      }

      if (targetType === 'ollama') {
        if (!/^[a-zA-Z0-9._:/-]+$/.test(id)) return sendJson(res, req, 400, { error: 'Invalid ollama id' });
        const started = await ensureOllamaRunning();
        if (!started.ok) return sendJson(res, req, 500, started);
        const bin = await detectOllamaBinary();
        await execFileAsync(bin, ['rm', id]);
        return sendJson(res, req, 200, { ok: true, removed: id, type: 'ollama' });
      }

      if (targetType === 'pip') {
        if (!/^[a-zA-Z0-9._\-]+$/.test(id)) return sendJson(res, req, 400, { error: 'Invalid package' });
        if (fs.existsSync(VENV_PY)) await execFileAsync(VENV_PY, ['-m', 'pip', 'uninstall', '-y', id]);
        return sendJson(res, req, 200, { ok: true, removed: id, type: 'pip' });
      }

      if (targetType === 'dir' || targetType === 'file') {
        const safeRel = id.replace(/^\/+/, '');
        const candidate = path.resolve(path.join(ROOT_DIR, 'ai'), safeRel);
        if (!candidate.startsWith(path.join(ROOT_DIR, 'ai') + path.sep)) {
          return sendJson(res, req, 403, { error: 'Path outside ai/ folder not allowed' });
        }
        await fsp.rm(candidate, { recursive: true, force: true });
        return sendJson(res, req, 200, { ok: true, removed: safeRel, type: targetType });
      }

      return sendJson(res, req, 400, { error: 'Unsupported uninstall type' });
    }

    if (req.method === 'POST' && route === '/api/local/translate/run') {
      const body = await readJsonBody(req);
      const task = String(body.task || 'w2s').trim();
      const text = String(body.text || '').trim();
      const src = String(body.src || 'auto').trim();
      const tgt = String(body.tgt || 'auto').trim();
      const style = String(body.style || 'formal').trim();
      const wantStream = body.stream === true;
      if (!text) return sendJson(res, req, 400, { error: 'text required' });

      const emit = wantStream ? startNdjson(res, req) : () => {};
      const job = createBridgeJob({
        title: `Translate / Style · ${task}`,
        category: 'model',
        phase: `Preparing ${task} (${src} → ${tgt})...`
      });
      const txtTmp = path.join(os.tmpdir(), `htet-tr-${Date.now()}.txt`);
      try {
        await fsp.writeFile(txtTmp, text, 'utf8');
        const py = await ensureVenvReady();
        const current = await probeTtsAndVenv();
        const needPkgs = [];
        if (!current.pythonPackages?.huggingface_hub) needPkgs.push('huggingface_hub');
        if (!current.pythonPackages?.transformers) needPkgs.push('transformers');
        if (!current.pythonPackages?.sentencepiece) needPkgs.push('sentencepiece');
        if ((task === 'm2m100' || task === 'nllb200') && !current.pythonPackages?.ctranslate2) needPkgs.push('ctranslate2');
        else if (!current.pythonPackages?.torch) needPkgs.push('torch');
        if (needPkgs.length) {
          await installPipPackagesStreaming(py, needPkgs, emit, 5, 22, job);
        }

        const runner = path.join(ROOT_DIR, 'bridge', 'ai_runner.py');
        const { stdout } = await runSpawnStreaming(py, [
          runner, 'translate', '--task', task, '--text-file', txtTmp, '--src', src, '--tgt', tgt, '--style', style
        ], { env: { ...process.env, HTET_LOCAL_DIR: ROOT_DIR, HF_HOME: HF_CACHE_DIR } }, (line) => {
          if (line.startsWith('PROGRESS:')) {
            try {
              const p = JSON.parse(line.slice(9));
              emit({ type: 'progress', pct: p.pct, phase: p.phase, detail: p.detail });
              job.update({ pct: p.pct, phase: p.phase, detail: p.detail });
            } catch {}
          }
        }, job);

        const parsed = parseLastRunnerJson(stdout);
        job.complete(`Translation Complete ✓`);
        const outPayload = { type: 'done', ok: true, ...parsed };
        if (wantStream) { emit(outPayload); res.end(); return; }
        return sendJson(res, req, 200, outPayload);
      } catch (err) {
        const msg = err?.message || 'Translation failed';
        job.fail(msg);
        if (wantStream) { emit({ type: 'error', error: msg }); res.end(); return; }
        return sendJson(res, req, 500, { error: msg });
      } finally {
        await fsp.unlink(txtTmp).catch(() => {});
      }
    }

    if (req.method === 'POST' && route === '/api/local/ai/semantic-search') {
      const body = await readJsonBody(req);
      const query = String(body.query || '').trim();
      const docs = Array.isArray(body.docs) ? body.docs.slice(0, 60) : [];
      const modelId = String(body.modelId || 'DatarrX/myX-Semantic-Light').trim();
      if (!query || !docs.length) return sendJson(res, req, 200, { ok: true, matches: [] });

      // 1) Try Ollama embedding endpoint first when using an Ollama embedding model like bge-m3:567m
      if (modelId.includes(':') || /bge-m3/i.test(modelId)) {
        try {
          const allTexts = [query.slice(0, 2500), ...docs.map(d => `${d.title || ''}\n${d.excerpt || ''}`.slice(0, 1200))];
          const embRes = await fetch(`${OLLAMA_URL}/api/embed`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: modelId, input: allTexts })
          });
          if (embRes.ok) {
            const embJson = await embRes.json();
            const vecs = embJson.embeddings || [];
            if (vecs.length === allTexts.length) {
              const cosine = (a, b) => {
                let dot = 0, na = 0, nb = 0;
                for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
                return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
              };
              const qv = vecs[0];
              const matches = docs.map((d, idx) => ({
                id: d.id,
                title: d.title,
                kind: d.kind || 'article',
                score: Math.round(cosine(qv, vecs[idx + 1]) * 1000) / 10
              })).sort((a, b) => b.score - a.score).slice(0, 8);
              return sendJson(res, req, 200, { ok: true, model: modelId, provider: 'ollama', matches });
            }
          }
        } catch {}
      }

      // 2) HuggingFace SentenceTransformer embedding model (DatarrX/myX-Semantic-Light, MiniLM, E5, GTE, LaBSE)
      const py = await ensureVenvReady();
      const current = await probeTtsAndVenv();
      const needPkgs = [];
      if (!current.pythonPackages?.sentence_transformers) needPkgs.push('sentence-transformers', 'huggingface_hub');
      if (needPkgs.length) {
        await installPipPackagesStreaming(py, needPkgs, () => {}, 10, 40, null);
      }
      const inTmp = path.join(os.tmpdir(), `htet-emb-${Date.now()}.json`);
      await fsp.writeFile(inTmp, JSON.stringify({ query, docs }), 'utf8');
      try {
        const runner = path.join(ROOT_DIR, 'bridge', 'ai_runner.py');
        const { stdout } = await runSpawnStreaming(py, [
          runner, 'embed', '--model-id', modelId, '--input-json', inTmp
        ], { env: { ...process.env, HTET_LOCAL_DIR: ROOT_DIR, HF_HOME: HF_CACHE_DIR } });
        return sendJson(res, req, 200, { ok: true, provider: 'sentence-transformers', ...parseLastRunnerJson(stdout) });
      } finally {
        await fsp.unlink(inTmp).catch(() => {});
      }
    }

    if (req.method === 'POST' && route === '/api/local/asr/transcribe') {
      const body = await readJsonBody(req);
      if (!body.base64) return sendJson(res, req, 400, { error: 'base64 audio required' });
      const ext = String(body.ext || 'webm').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'webm';
      const audioTmp = path.join(os.tmpdir(), `htet-asr-${Date.now()}.${ext}`);
      await fsp.writeFile(audioTmp, Buffer.from(body.base64, 'base64'));
      try {
        const py = await ensureVenvReady();
        const runner = path.join(ROOT_DIR, 'bridge', 'ai_runner.py');
        const { stdout } = await execFileAsync(py, [
          runner, 'asr', '--audio', audioTmp, '--model-id', String(body.modelId || 'aungzaythant/Raj-0.6B')
        ], { env: { ...process.env, HTET_LOCAL_DIR: ROOT_DIR, HF_HOME: HF_CACHE_DIR }, maxBuffer: 8 * 1024 * 1024 });
        return sendJson(res, req, 200, parseLastRunnerJson(stdout));
      } finally {
        await fsp.unlink(audioTmp).catch(() => {});
      }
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

    if (req.method === 'POST' && (route === '/api/local/ai/setup-sealion' || route === '/api/local/ai/pull')) {
      const disk = await getDiskInfo();
      const body = await readJsonBody(req).catch(() => ({}));
      const modelRef = String(body.model || REQUIRED_MODEL_DEFAULT).trim();
      if (!/^[a-zA-Z0-9._:/-]+$/.test(modelRef)) {
        return sendJson(res, req, 400, { error: 'Invalid model identifier' });
      }
      const catalogHit = MODEL_CATALOG.find(m => m.id === modelRef || modelRef.startsWith(m.id.split(':')[0]));
      const neededGb = Math.max(2.0, ((catalogHit?.sizeGb || 5.3) + 1.0));

      const modelFiles = await listZoneFiles('models');
      const localGguf = route === '/api/local/ai/setup-sealion'
        ? modelFiles.find(f => /sea-lion.*4b.*\.gguf$/i.test(f.name) || /\.gguf$/i.test(f.name))
        : null;

      const started = await ensureOllamaRunning();
      if (!started.ok) return sendJson(res, req, 500, started);
      const bin = await detectOllamaBinary();

      if (localGguf) {
        if (disk.availGb > 0 && disk.availGb < 5.5) {
          return sendJson(res, req, 507, {
            error: `MacBook Disk (${disk.availGb} GB) နည်းနေသဖြင့် GGUF import မလုပ်ခင် အနည်းဆုံး 6 GB လွတ်အောင်ရှင်းပေးပါ။`
          });
        }
        const ggufPath = path.join(ZONES.models, localGguf.name);
        const modelfilePath = path.join(ZONES.models, 'Modelfile.sea-lion-v5');
        await fsp.writeFile(modelfilePath, `FROM ${ggufPath}\nPARAMETER num_ctx 8192\nPARAMETER temperature 0.45\nSYSTEM "You are Htet Studio's bilingual Burmese and English academic editorial assistant powered by SEA-LION v5 Nemotron 4B."\n`, 'utf8');
        await execFileAsync(bin, ['create', 'sea-lion-v5-4b', '-f', modelfilePath]);
        return sendJson(res, req, 200, { ok: true, model: 'sea-lion-v5-4b', source: ggufPath });
      }

      if (disk.availGb > 0 && disk.availGb < neededGb) {
        return sendJson(res, req, 507, {
          error: `${modelRef} သည် ~${catalogHit?.sizeGb || 5.3} GB ရှိပြီး MacBook တွင် ${disk.availGb} GB သာ လွတ်နေပါသည်။ အနည်းဆုံး ${neededGb.toFixed(1)} GB လွတ်အောင်ရှင်းပြီးမှ Pull လုပ်ပါ။`
        });
      }

      const job = createBridgeJob({ title: `Ollama Pull · ${modelRef.split('/').pop()}`, category: 'model', phase: 'Connecting to Ollama...' });
      const pullCtrl = new AbortController();
      job.setAbort(pullCtrl);
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...corsHeaders(req) });
      let pullRes;
      try {
        pullRes = await fetch(`${OLLAMA_URL}/api/pull`, {
          method: 'POST',
          signal: pullCtrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: modelRef, stream: true })
        });
      } catch (err) {
        job.fail(err.message);
        res.end(JSON.stringify({ status: 'error', error: err.message }) + '\n');
        return;
      }
      if (!pullRes.body) {
        job.fail('No response stream from Ollama');
        res.end(JSON.stringify({ status: 'error', error: 'No response stream from Ollama' }) + '\n');
        return;
      }
      let lineBuf = '';
      try {
        for await (const chunk of pullRes.body) {
          try { res.write(chunk); } catch {}
          lineBuf += Buffer.from(chunk).toString('utf8');
          const lines = lineBuf.split('\n');
          lineBuf = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const j = JSON.parse(line);
              if (j.error) throw new Error(j.error);
              job.update({
                loadedBytes: typeof j.completed === 'number' ? j.completed : undefined,
                totalBytes: typeof j.total === 'number' ? j.total : undefined,
                phase: j.status || 'Downloading model...'
              });
            } catch (e) {
              if (e && !/JSON/i.test(e.message)) throw e;
            }
          }
        }
        job.complete(`Pulled ${modelRef.split('/').pop()} ✓`);
      } catch (err) {
        if (!job.job.cancelled) job.fail(err.message);
      }
      try { res.end(); } catch {}
      return;
    }

    if (req.method === 'POST' && route === '/api/local/ai/embed') {
      const body = await readJsonBody(req);
      const inputs = Array.isArray(body.inputs) ? body.inputs.slice(0, 40) : [];
      if (!inputs.length) return sendJson(res, req, 400, { error: 'inputs array required' });
      const started = await ensureOllamaRunning();
      if (!started.ok) return sendJson(res, req, 503, started);
      const embedModel = String(body.model || 'bge-m3:567m').trim();
      const embRes = await fetch(`${OLLAMA_URL}/api/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: embedModel, input: inputs })
      });
      const embData = await embRes.json();
      if (!embRes.ok) return sendJson(res, req, embRes.status, { error: embData?.error || 'Ollama embed failed (pull bge-m3:567m first)' });
      return sendJson(res, req, 200, { ok: true, model: embedModel, embeddings: embData.embeddings || [] });
    }

    if (req.method === 'POST' && route === '/api/local/english-lint') {
      const body = await readJsonBody(req);
      const text = String(body.text || '').slice(0, 45000);
      const lang = String(body.language || 'en-US');
      if (!text.trim()) return sendJson(res, req, 200, { ok: true, engine: 'none', matches: [] });

      const engines = await probeEnglishEngines();

      // 1. Try LanguageTool HTTP server if active on MacBook
      if (engines.languageTool.available) {
        try {
          const params = new URLSearchParams({ text, language: lang });
          const r = await fetch(`${engines.languageTool.url}/v2/check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString()
          });
          if (r.ok) {
            const j = await r.json();
            const matches = (j.matches || []).slice(0, 40).map(m => ({
              engine: 'LanguageTool',
              message: m.message,
              shortMessage: m.shortMessage || '',
              replacements: (m.replacements || []).slice(0, 4).map(x => x.value),
              context: m.context?.text || '',
              category: m.rule?.category?.name || 'Grammar'
            }));
            return sendJson(res, req, 200, { ok: true, engine: 'LanguageTool', matches });
          }
        } catch {}
      }

      // 2. Try Vale CLI prose linter if installed
      if (engines.vale.available) {
        const tmpFile = path.join(os.tmpdir(), `htet-vale-${Date.now()}.md`);
        try {
          await fsp.writeFile(tmpFile, text, 'utf8');
          const { stdout } = await execFileAsync(engines.vale.bin, ['--output=JSON', tmpFile]).catch(e => ({ stdout: e.stdout || '{}' }));
          const parsed = JSON.parse(stdout || '{}');
          const rawAlerts = parsed[tmpFile] || [];
          const matches = rawAlerts.slice(0, 40).map(a => ({
            engine: 'Vale',
            message: a.Message,
            category: a.Check || a.Severity || 'Style',
            line: a.Line
          }));
          return sendJson(res, req, 200, { ok: true, engine: 'Vale', matches });
        } catch {}
        finally { await fsp.unlink(tmpFile).catch(() => {}); }
      }

      return sendJson(res, req, 200, {
        ok: true,
        engine: engines.harper.available ? 'harper-installed' : 'browser-builtin',
        engines,
        matches: []
      });
    }

    if (req.method === 'POST' && route === '/api/local/ai/chat') {
      req.setTimeout(0);
      res.setTimeout(0);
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
      const wantStream = body.stream === true;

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

      const ollamaPayload = {
        model,
        messages,
        stream: wantStream,
        keep_alive: '15m',
        options: {
          temperature: typeof body.temperature === 'number' ? body.temperature : 0.4,
          num_ctx: typeof body.numCtx === 'number' ? body.numCtx : 4096,
          ...(typeof body.numPredict === 'number' ? { num_predict: body.numPredict } : {})
        }
      };
      if (typeof body.think === 'boolean') ollamaPayload.think = body.think;
      if (body.format === 'json') ollamaPayload.format = 'json';

      const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ollamaPayload)
      });

      if (!ollamaRes.ok) {
        const oErr = await ollamaRes.json().catch(() => ({}));
        return sendJson(res, req, ollamaRes.status, {
          error: oErr?.error || `Ollama HTTP ${ollamaRes.status}. Verify model "${model}" is installed or switch to a lighter model.`
        });
      }

      if (wantStream && ollamaRes.body) {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...corsHeaders(req) });
        for await (const chunk of ollamaRes.body) {
          res.write(chunk);
        }
        res.end();
        return;
      }

      const oData = await ollamaRes.json();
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
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.listen(PORT, HOST, () => {
    console.log(`\n  Htet Studio Local + Cloud + Web Bridge active:`);
    console.log(`  • Endpoint : http://${HOST}:${PORT}`);
    console.log(`  • Mac Root : ${ROOT_DIR}`);
    console.log(`  • Zones    : local/ · cloud/ · web/ · ai/models/`);
    console.log(`  • Allowed  : https://htet.uk/studio\n`);
  });
});
