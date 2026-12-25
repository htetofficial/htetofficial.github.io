/**
 * Htet Official — Unified Reader Account, Cloud Sync & Reader Services Data Layer
 * Coordinates local persistence + Cloudflare D1 Telegram Reader Profile synchronization for:
 *   - Personal Library (Saved Articles & Books/Publications)
 *   - Cross-Article Highlights & Study Notes
 *   - Reading History & Progress Resume
 *   - Reading Paths Progress
 *   - Account Identity, Research Interests & Newsletter Digest Preferences
 */
(function(global) {
  'use strict';

  const KEYS = {
    BOOKMARKS: 'htet_reading_list',
    SAVED_BOOKS: 'htet_saved_books_v1',
    NOTES_PREFIX: 'htet_reader_notes_v1_',
    RECOMMEND_V2: 'htet_recommend_affinity_v2',
    PATHS_PROGRESS: 'htet_reading_paths_v1',
    LOCAL_PROFILE: 'htet_reader_local_prefs_v1'
  };

  function safeParse(raw, fallback) {
    try {
      const v = JSON.parse(raw);
      return v !== null && v !== undefined ? v : fallback;
    } catch {
      return fallback;
    }
  }

  function apiBase() {
    if (global.HtetData && typeof global.HtetData.getApiBase === 'function') {
      return global.HtetData.getApiBase();
    }
    return '';
  }

  async function apiJson(path, opts = {}) {
    const res = await fetch(`${apiBase()}${path}`, {
      ...opts,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
    return j;
  }

  const ReaderAccount = {
    _state: { authenticated: false, profile: null, botUsername: 'HtetOfficialBot' },
    _syncTimer: null,

    getState() {
      return this._state;
    },

    getSavedArticleIds() {
      return safeParse(localStorage.getItem(KEYS.BOOKMARKS), []) || [];
    },

    setSavedArticleIds(ids) {
      const uniq = Array.from(new Set((Array.isArray(ids) ? ids : []).filter(Boolean)));
      try { localStorage.setItem(KEYS.BOOKMARKS, JSON.stringify(uniq)); } catch {}
      this.scheduleCloudSync();
      return uniq;
    },

    toggleSavedArticle(id) {
      const list = this.getSavedArticleIds();
      const idx = list.indexOf(id);
      const added = idx === -1;
      if (added) list.unshift(id);
      else list.splice(idx, 1);
      this.setSavedArticleIds(list);
      return added;
    },

    getSavedBookIds() {
      return safeParse(localStorage.getItem(KEYS.SAVED_BOOKS), []) || [];
    },

    setSavedBookIds(ids) {
      const uniq = Array.from(new Set((Array.isArray(ids) ? ids : []).filter(Boolean)));
      try { localStorage.setItem(KEYS.SAVED_BOOKS, JSON.stringify(uniq)); } catch {}
      this.scheduleCloudSync();
      return uniq;
    },

    toggleSavedBook(bookId) {
      const list = this.getSavedBookIds();
      const idx = list.indexOf(bookId);
      const added = idx === -1;
      if (added) list.unshift(bookId);
      else list.splice(idx, 1);
      this.setSavedBookIds(list);
      try {
        window.dispatchEvent(new CustomEvent('htet:savedbookschange', { detail: { savedBooks: list } }));
      } catch {}
      return added;
    },

    getAllNotesMap() {
      const map = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(KEYS.NOTES_PREFIX)) {
            const artId = k.slice(KEYS.NOTES_PREFIX.length);
            const arr = safeParse(localStorage.getItem(k), []);
            if (Array.isArray(arr) && arr.length) {
              map[artId] = arr;
            }
          }
        }
      } catch {}
      return map;
    },

    getAllNotesFlat() {
      const map = this.getAllNotesMap();
      const flat = [];
      for (const [articleId, list] of Object.entries(map)) {
        list.forEach((n, idx) => {
          flat.push({ articleId, idx, ...n });
        });
      }
      return flat.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    },

    saveArticleNotes(articleId, arr) {
      const cleanId = String(articleId || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!cleanId) return;
      try { localStorage.setItem(`${KEYS.NOTES_PREFIX}${cleanId}`, JSON.stringify(Array.isArray(arr) ? arr : [])); } catch {}
      this.scheduleCloudSync();
    },

    deleteSingleNote(articleId, idx) {
      const cleanId = String(articleId || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const cur = safeParse(localStorage.getItem(`${KEYS.NOTES_PREFIX}${cleanId}`), []);
      if (!Array.isArray(cur) || idx < 0 || idx >= cur.length) return;
      cur.splice(idx, 1);
      this.saveArticleNotes(cleanId, cur);
    },

    getReadingHistory() {
      const rec = safeParse(localStorage.getItem(KEYS.RECOMMEND_V2), null);
      const localHist = Array.isArray(rec?.history) ? rec.history : [];
      const cloudHist = Array.isArray(this._state.profile?.history) ? this._state.profile.history : [];
      const byId = new Map();
      for (const h of [...localHist, ...cloudHist]) {
        if (!h || !h.id) continue;
        const prev = byId.get(h.id);
        if (!prev || Number(h.ts || 0) > Number(prev.ts || 0)) {
          byId.set(h.id, {
            id: h.id,
            ts: Number(h.ts || Date.now()),
            depth: Math.max(Number(prev?.depth || 0), Number(h.depth || 0)),
            completed: Boolean(prev?.completed || h.completed)
          });
        }
      }
      return Array.from(byId.values()).sort((a, b) => b.ts - a.ts);
    },

    clearReadingHistory() {
      const rec = safeParse(localStorage.getItem(KEYS.RECOMMEND_V2), null) || {};
      rec.history = [];
      try { localStorage.setItem(KEYS.RECOMMEND_V2, JSON.stringify(rec)); } catch {}
      if (this._state.profile) this._state.profile.history = [];
      this.scheduleCloudSync();
    },

    getPathProgress() {
      const localP = safeParse(localStorage.getItem(KEYS.PATHS_PROGRESS), {}) || {};
      const cloudP = this._state.profile?.pathProgress || {};
      const merged = { ...localP };
      for (const [k, arr] of Object.entries(cloudP)) {
        if (Array.isArray(arr)) {
          merged[k] = Array.from(new Set([...(merged[k] || []), ...arr]));
        }
      }
      return merged;
    },

    togglePathStep(pathId, articleId) {
      const prog = this.getPathProgress();
      const set = new Set(prog[pathId] || []);
      if (set.has(articleId)) set.delete(articleId);
      else set.add(articleId);
      prog[pathId] = Array.from(set);
      try { localStorage.setItem(KEYS.PATHS_PROGRESS, JSON.stringify(prog)); } catch {}
      this.scheduleCloudSync();
      return prog;
    },

    getLocalPrefs() {
      return safeParse(localStorage.getItem(KEYS.LOCAL_PROFILE), {
        displayName: '',
        bio: '',
        email: '',
        digestEnabled: false,
        subscriptions: ['All']
      });
    },

    setLocalPrefs(patch = {}) {
      const next = { ...this.getLocalPrefs(), ...patch };
      try { localStorage.setItem(KEYS.LOCAL_PROFILE, JSON.stringify(next)); } catch {}
      return next;
    },

    mergeFromCloudProfile(prof) {
      if (!prof) return;
      this._state.authenticated = true;
      this._state.profile = prof;

      // 1. Merge Bookmarks
      const mergedBms = Array.from(new Set([...(prof.bookmarks || []), ...this.getSavedArticleIds()]));
      try { localStorage.setItem(KEYS.BOOKMARKS, JSON.stringify(mergedBms)); } catch {}

      // 2. Merge Saved Books
      const mergedBooks = Array.from(new Set([...(prof.savedBooks || []), ...this.getSavedBookIds()]));
      try { localStorage.setItem(KEYS.SAVED_BOOKS, JSON.stringify(mergedBooks)); } catch {}

      // 3. Merge Notes Map
      if (prof.notes && typeof prof.notes === 'object') {
        const localMap = this.getAllNotesMap();
        for (const [artId, cNotes] of Object.entries(prof.notes)) {
          if (!Array.isArray(cNotes)) continue;
          const lNotes = localMap[artId] || [];
          const dedupe = new Map();
          for (const n of [...lNotes, ...cNotes]) {
            const key = `${n.quote || ''}|${n.note || ''}`;
            if (!dedupe.has(key)) dedupe.set(key, n);
          }
          try {
            localStorage.setItem(`${KEYS.NOTES_PREFIX}${artId}`, JSON.stringify(Array.from(dedupe.values()).slice(0, 40)));
          } catch {}
        }
      }

      // 4. Merge Path Progress
      if (prof.pathProgress && typeof prof.pathProgress === 'object') {
        const mergedPaths = this.getPathProgress();
        try { localStorage.setItem(KEYS.PATHS_PROGRESS, JSON.stringify(mergedPaths)); } catch {}
      }

      // 5. Merge Prefs
      this.setLocalPrefs({
        displayName: prof.displayName || prof.first_name || this.getLocalPrefs().displayName,
        bio: prof.bio || this.getLocalPrefs().bio,
        email: prof.email || this.getLocalPrefs().email,
        digestEnabled: Boolean(prof.digestEnabled),
        subscriptions: Array.isArray(prof.subscriptions) ? prof.subscriptions : ['All']
      });
    },

    scheduleCloudSync() {
      if (!this._state.authenticated) return;
      clearTimeout(this._syncTimer);
      this._syncTimer = setTimeout(() => { this.syncToCloud().catch(() => {}); }, 600);
    },

    async syncToCloud(extra = {}) {
      if (!this._state.authenticated) return null;
      const prefs = this.getLocalPrefs();
      const payload = {
        displayName: extra.displayName ?? prefs.displayName,
        bio: extra.bio ?? prefs.bio,
        email: extra.email ?? prefs.email,
        digestEnabled: extra.digestEnabled ?? prefs.digestEnabled,
        lang: extra.lang ?? (localStorage.getItem('htet_lang') || 'mm'),
        subscriptions: extra.subscriptions ?? prefs.subscriptions,
        bookmarks: this.getSavedArticleIds(),
        savedBooks: this.getSavedBookIds(),
        notes: this.getAllNotesMap(),
        history: this.getReadingHistory().slice(0, 120),
        pathProgress: this.getPathProgress()
      };
      const res = await apiJson('/api/reader/profile', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.profile) this._state.profile = res.profile;
      return res.profile;
    },

    async subscribeNewsletter({ email, name = '', lang = 'mm', topics = ['All'], frequency = 'monthly', action = 'subscribe' }) {
      const res = await apiJson('/api/reader/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email, name, lang, topics, frequency, action })
      });
      if (action === 'subscribe') {
        this.setLocalPrefs({ email, displayName: name || this.getLocalPrefs().displayName, digestEnabled: true });
      } else {
        this.setLocalPrefs({ digestEnabled: false });
      }
      return res;
    },

    exportAccountJson() {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        site: 'https://htet.uk',
        prefs: this.getLocalPrefs(),
        bookmarks: this.getSavedArticleIds(),
        savedBooks: this.getSavedBookIds(),
        notes: this.getAllNotesMap(),
        history: this.getReadingHistory(),
        pathProgress: this.getPathProgress()
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `htet-reader-account-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    },

    async loadSession() {
      try {
        const [cfg, profRes] = await Promise.all([
          apiJson('/api/reader/public-config').catch(() => null),
          apiJson('/api/reader/profile').catch(() => null)
        ]);
        if (cfg?.botUsername) this._state.botUsername = cfg.botUsername;
        if (profRes?.authenticated && profRes.profile) {
          this.mergeFromCloudProfile(profRes.profile);
        }
      } catch {}
      return this._state;
    }
  };

  global.HtetReaderAccount = ReaderAccount;
})(typeof window !== 'undefined' ? window : globalThis);
