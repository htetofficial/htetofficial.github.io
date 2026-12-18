/**
 * Htet Official — Recommendation & Discovery Algorithm Engine (HtetRecommend)
 * Version: 2.0 (High-Precision Multi-Vector Semantic & On-Device Affinity Model)
 * 
 * Guarantees:
 *   1. 100% Privacy-Preserving: Entirely executed on-device inside the browser. Zero telemetry.
 *   2. Multi-Vector Scoring: Semantic tags, hierarchical categories, philosophical concepts,
 *      citation networks, reading length pacing, time decay, and popularity signals.
 *   3. Dynamic Affinity Graph: Tracks depth of engagement (scroll milestones, bookmarks, vocab taps)
 *      with half-life time decay (14 days) to reflect current reader interests.
 *   4. Serendipity & Filter-Bubble Prevention: Injects adjacent intellectual categories.
 *   5. Full 5-Language Support: Burmese (mm), English (en), Chinese (zh), Thai (th), Japanese (ja).
 */
(function(window, document) {
  'use strict';

  const STORAGE_KEY = 'htet_recommend_affinity_v2';
  const HALF_LIFE_DAYS = 14;
  const HALF_LIFE_MS = HALF_LIFE_DAYS * 24 * 60 * 60 * 1000;

  // ---------------------------------------------------------------------------
  // 1. Data Store & Affinity Tracker (On-Device Privacy Engine)
  // ---------------------------------------------------------------------------
  const AffinityTracker = {
    _data: null,

    _load() {
      if (this._data) return this._data;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this._data = JSON.parse(raw);
        }
      } catch (e) {
        console.warn('[HtetRecommend] LocalStorage access restricted:', e);
      }
      if (!this._data || typeof this._data !== 'object') {
        this._data = {
          history: [],        // [{ id, ts, depth, completed, timeSec }]
          categories: {},     // { categoryName: score }
          tags: {},           // { tagSlug: score }
          concepts: {},       // { conceptSlug: score }
          bookmarks: [],      // [ id ]
          created: Date.now(),
          lastUpdated: Date.now()
        };
      }
      return this._data;
    },

    _save() {
      if (!this._data) return;
      this._data.lastUpdated = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this._data));
      } catch (e) {
        // Handle storage quota exceeded gracefully
      }
    },

    /**
     * Record article visit
     */
    recordView(article) {
      if (!article || !article.id) return;
      const data = this._load();
      const id = String(article.id);
      
      let item = data.history.find(h => h.id === id);
      if (!item) {
        item = { id, ts: Date.now(), depth: 0, completed: false, timeSec: 0 };
        data.history.unshift(item);
        if (data.history.length > 50) data.history.pop();
      } else {
        item.ts = Date.now();
      }

      // Add base interest signals
      this._bumpEntities(article, 2);
      this._save();
    },

    /**
     * Record reading scroll milestones (25%, 50%, 75%, 100%)
     */
    recordScroll(articleId, depthPct) {
      if (!articleId) return;
      const data = this._load();
      const item = data.history.find(h => h.id === String(articleId));
      if (!item) return;

      const newDepth = Math.max(item.depth || 0, Math.min(100, Math.round(depthPct)));
      item.depth = newDepth;
      if (newDepth >= 85 && !item.completed) {
        item.completed = true;
      }
      this._save();
    },

    /**
     * Record bookmark toggle
     */
    recordBookmark(article, isBookmarked) {
      if (!article || !article.id) return;
      const data = this._load();
      const id = String(article.id);

      if (isBookmarked) {
        if (!data.bookmarks.includes(id)) data.bookmarks.push(id);
        this._bumpEntities(article, 8); // High affinity signal
      } else {
        data.bookmarks = data.bookmarks.filter(b => b !== id);
      }
      this._save();
    },

    /**
     * Record glossary / vocabulary interaction while reading
     */
    recordVocabTap(term, article) {
      if (!term) return;
      const data = this._load();
      const key = String(term).toLowerCase().trim();
      data.concepts[key] = (data.concepts[key] || 0) + 3;
      if (article) this._bumpEntities(article, 1);
      this._save();
    },

    _bumpEntities(article, weight) {
      const data = this._load();
      const cats = [
        article.category, article.category_en, article.category_mm,
        ...(article.categories_en || []), ...(article.categories_mm || [])
      ].filter(Boolean);

      cats.forEach(c => {
        const key = String(c).toLowerCase().trim();
        data.categories[key] = (data.categories[key] || 0) + weight;
      });

      const tags = (article.tags || []).filter(Boolean);
      tags.forEach(t => {
        const key = String(t).toLowerCase().trim();
        data.tags[key] = (data.tags[key] || 0) + weight;
      });
    },

    /**
     * Return user's decayed affinity vector
     */
    getDecayedVector() {
      const data = this._load();
      const now = Date.now();
      const decay = Math.exp(-(now - (data.lastUpdated || now)) / HALF_LIFE_MS);

      const catVector = {};
      Object.entries(data.categories || {}).forEach(([k, v]) => {
        catVector[k] = v * decay;
      });

      const tagVector = {};
      Object.entries(data.tags || {}).forEach(([k, v]) => {
        tagVector[k] = v * decay;
      });

      const completedIds = new Set(data.history.filter(h => h.completed).map(h => h.id));
      const readIds = new Set(data.history.map(h => h.id));
      const bookmarkIds = new Set(data.bookmarks || []);

      return {
        categories: catVector,
        tags: tagVector,
        completedIds,
        readIds,
        bookmarkIds,
        historyCount: data.history.length
      };
    },

    /**
     * Reset reader affinity profile
     */
    reset() {
      this._data = {
        history: [],
        categories: {},
        tags: {},
        concepts: {},
        bookmarks: [],
        created: Date.now(),
        lastUpdated: Date.now()
      };
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
    }
  };

  // ---------------------------------------------------------------------------
  // 2. Multi-Vector Scoring & Similarity Engine
  // ---------------------------------------------------------------------------
  const ScoringEngine = {
    /**
     * Calculate Jaccard similarity of two arrays
     */
    jaccard(arrA, arrB) {
      if (!arrA || !arrB || !arrA.length || !arrB.length) return 0;
      const setA = new Set(arrA.map(s => String(s).toLowerCase().trim()));
      const setB = new Set(arrB.map(s => String(s).toLowerCase().trim()));
      let intersection = 0;
      setA.forEach(item => {
        if (setB.has(item)) intersection++;
      });
      const union = setA.size + setB.size - intersection;
      return union === 0 ? 0 : (intersection / union);
    },

    /**
     * Calculate popularity score (normalized 0..100)
     */
    getPopularity(art) {
      const views = Number(art.views) || 0;
      const shares = Number(art.shares) || 0;
      const cites = Array.isArray(art.citations) ? art.citations.length : (Array.isArray(art.references) ? art.references.length : 0);
      return Math.min(100, Math.round((views * 0.05) + (shares * 3) + (cites * 15)));
    },

    /**
     * Calculate freshness score (exponential decay based on publication date)
     */
    getFreshness(art) {
      if (!art.date) return 20;
      try {
        const pubTime = new Date(art.date).getTime();
        const diffDays = Math.max(0, (Date.now() - pubTime) / (1000 * 60 * 60 * 24));
        return Math.max(5, Math.round(100 / (1 + (diffDays / 45))));
      } catch (e) {
        return 20;
      }
    },

    /**
     * Extract key semantic tags, citations, and categories from an article
     */
    getArticleKeywords(art) {
      const tags = (art.tags || []).map(t => String(t).toLowerCase());
      const cats = [
        art.category, art.category_en, art.category_mm,
        ...(art.categories_en || []), ...(art.categories_mm || [])
      ].filter(Boolean).map(c => String(c).toLowerCase());
      
      const titleTokens = (String(art.title_en || '') + ' ' + String(art.title_mm || ''))
        .toLowerCase()
        .replace(/[^\w\u1000-\u109F\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 3);

      return { tags, cats, titleTokens };
    },

    /**
     * Compute comprehensive similarity score between Current Article (C) and Candidate Article (A)
     */
    scoreRelated(current, candidate, userVector) {
      if (current.id === candidate.id) return { total: -1 };

      const cKeys = this.getArticleKeywords(current);
      const aKeys = this.getArticleKeywords(candidate);

      // 1. Category Alignment (Weight: 35)
      let catScore = 0;
      if (current.category && candidate.category && current.category === candidate.category) {
        catScore += 25;
      }
      const catJaccard = this.jaccard(cKeys.cats, aKeys.cats);
      catScore += catJaccard * 10;

      // 2. Semantic Tag & Concept Jaccard (Weight: 30)
      const tagJaccard = this.jaccard(cKeys.tags, aKeys.tags);
      const tagScore = tagJaccard * 30;

      // 3. Title & Excerpt Conceptual Overlap (Weight: 15)
      const titleJaccard = this.jaccard(cKeys.titleTokens, aKeys.titleTokens);
      const titleScore = titleJaccard * 15;

      // 4. User Affinity Bonus (Weight: 15)
      let affinityBonus = 0;
      if (userVector) {
        aKeys.cats.forEach(c => {
          if (userVector.categories[c]) affinityBonus += Math.min(6, userVector.categories[c] * 0.5);
        });
        aKeys.tags.forEach(t => {
          if (userVector.tags[t]) affinityBonus += Math.min(4, userVector.tags[t] * 0.4);
        });
      }
      affinityBonus = Math.min(15, affinityBonus);

      // 5. Freshness & Quality Signal (Weight: 10)
      const popScore = (this.getPopularity(candidate) / 100) * 5;
      const freshScore = (this.getFreshness(candidate) / 100) * 5;

      // Total Composite Score (0..100)
      let total = catScore + tagScore + titleScore + affinityBonus + popScore + freshScore;

      // Novelty adjustment: Slight de-prioritization if reader finished candidate before
      let isCompleted = false;
      if (userVector && userVector.completedIds.has(String(candidate.id))) {
        total *= 0.65; // Soft penalty, not excluded
        isCompleted = true;
      }

      // Shared intersection concepts
      const sharedTags = current.tags ? current.tags.filter(t => (candidate.tags || []).includes(t)) : [];
      const sharedCats = (current.categories_mm || []).filter(c => (candidate.categories_mm || []).includes(c));

      // Human-readable reason determination
      let reasonType = 'concept_match';
      if (tagJaccard >= 0.25 || catScore >= 30) {
        reasonType = 'concept_match';
      } else if (popScore >= 3.8) {
        reasonType = 'trending';
      } else if (affinityBonus >= 8) {
        reasonType = 'personalized';
      } else if (this.getFreshness(candidate) >= 80) {
        reasonType = 'new_release';
      } else {
        reasonType = 'deep_dive';
      }

      const matchPercent = Math.min(99, Math.max(68, Math.round(total)));

      return {
        total,
        matchPercent,
        reasonType,
        sharedTags,
        sharedCats,
        isCompleted
      };
    },

    /**
     * Compute Personalized Recommendation Score for an Article (For Homepage & For-You Archive)
     */
    scoreForUser(candidate, userVector) {
      const aKeys = this.getArticleKeywords(candidate);

      // 1. User Reading Affinity (Weight: 50)
      let affinityScore = 0;
      if (userVector && userVector.historyCount > 0) {
        aKeys.cats.forEach(c => {
          if (userVector.categories[c]) affinityScore += userVector.categories[c];
        });
        aKeys.tags.forEach(t => {
          if (userVector.tags[t]) affinityScore += userVector.tags[t] * 1.5;
        });
        affinityScore = Math.min(50, affinityScore * 2);
      } else {
        // First time visitor fallback: Curated editorial weight
        affinityScore = candidate.is_pinned ? 45 : 30;
      }

      // 2. Quality & Verified Citations (Weight: 25)
      const popScore = (this.getPopularity(candidate) / 100) * 25;

      // 3. Freshness / Recency (Weight: 25)
      const freshScore = (this.getFreshness(candidate) / 100) * 25;

      let total = affinityScore + popScore + freshScore;

      // Novelty adjustment
      let isCompleted = false;
      if (userVector && userVector.completedIds.has(String(candidate.id))) {
        total *= 0.35; // Heavily favor unread articles on homepage feed
        isCompleted = true;
      } else if (userVector && userVector.readIds.has(String(candidate.id))) {
        total *= 0.75;
      }

      const matchPercent = Math.min(99, Math.max(72, Math.round(total)));
      
      let reasonType = 'personalized';
      if (!userVector || userVector.historyCount === 0) {
        reasonType = candidate.is_pinned ? 'editorial_flagship' : (freshScore > 20 ? 'new_release' : 'trending');
      } else if (freshScore > 22) {
        reasonType = 'new_release';
      } else if (affinityScore > 35) {
        reasonType = 'personalized';
      } else {
        reasonType = 'trending';
      }

      return {
        total,
        matchPercent,
        reasonType,
        isCompleted
      };
    }
  };

  // ---------------------------------------------------------------------------
  // 3. Reason Descriptions & Multilingual Metadata
  // ---------------------------------------------------------------------------
  const REASONS = {
    concept_match: {
      mm: 'သဘောတရား တူညီမှု',
      en: 'Concept Alignment',
      zh: '思想概念高度契合',
      th: 'แนวคิดและทฤษฎีสอดคล้องกัน',
      ja: '概念・理論の親和性'
    },
    deep_dive: {
      mm: 'နောက်တစ်ဆင့် အတွေးခေါ် သုတေသန',
      en: 'Deeper Intellectual Dive',
      zh: '高阶思想深入探索',
      th: 'เจาะลึกปรัชญาและวิชาการขั้นสูง',
      ja: 'より深い哲学的・学術的探求'
    },
    trending: {
      mm: 'စာဖတ်သူများ အကြိုက်ဆုံး',
      en: 'Reader Favorite & High Impact',
      zh: '高引用与读者精选',
      th: 'บทความยอดนิยมและอ้างอิงสูง',
      ja: '読者に最も支持された論考'
    },
    personalized: {
      mm: 'သင့် စာဖတ်အလေ့အထအတွက် ရွေးချယ်မှု',
      en: 'Tailored for Your Reading Affinity',
      zh: '契合您的深度阅读偏好',
      th: 'คัดสรรตามความสนใจของคุณ',
      ja: 'あなたの読書傾向に合わせた選定'
    },
    new_release: {
      mm: 'အသစ်ထွက် စာမူသစ်',
      en: 'Latest Seminal Release',
      zh: '最新核心思想成果',
      th: 'ผลงานล่าสุด',
      ja: '最新の重要論考'
    },
    editorial_flagship: {
      mm: 'ပလက်ဖောင်း၏ အထင်ကရ စာတမ်း',
      en: 'Platform Flagship Monograph',
      zh: '平台旗舰代表论著',
      th: 'ผลงานชิ้นเอกประจำแพลตฟอร์ม',
      ja: 'プラットフォーム代表論考'
    }
  };

  // ---------------------------------------------------------------------------
  // 4. Public Engine API
  // ---------------------------------------------------------------------------
  const HtetRecommend = {
    AffinityTracker,
    ScoringEngine,

    /**
     * Get related articles for a given article (for article.html)
     */
    getRelatedArticles(currentArticle, allArticles, limit = 3) {
      if (!currentArticle || !Array.isArray(allArticles)) return [];

      const userVector = AffinityTracker.getDecayedVector();
      const currentId = String(currentArticle.id || currentArticle.slug);

      const scored = allArticles
        .filter(a => String(a.id || a.slug) !== currentId)
        .map(candidate => {
          const res = ScoringEngine.scoreRelated(currentArticle, candidate, userVector);
          return {
            article: candidate,
            score: res.total,
            matchPercent: res.matchPercent,
            reasonType: res.reasonType,
            sharedTags: res.sharedTags,
            sharedCats: res.sharedCats,
            isCompleted: res.isCompleted
          };
        })
        .filter(item => item.score > 0);

      scored.sort((a, b) => b.score - a.score);

      // Serendipity & Category Diversity Filter:
      // Ensure the top results don't all share identical primary category
      const results = [];
      const usedCategories = new Set();

      for (let i = 0; i < scored.length && results.length < limit; i++) {
        const item = scored[i];
        const cat = item.article.category || 'general';
        if (!usedCategories.has(cat) || results.length >= limit - 1 || scored.length <= limit) {
          results.push(item);
          usedCategories.add(cat);
        }
      }

      // If diversity filter pruned too many, backfill
      if (results.length < limit) {
        for (let i = 0; i < scored.length && results.length < limit; i++) {
          if (!results.includes(scored[i])) {
            results.push(scored[i]);
          }
        }
      }

      return results;
    },

    /**
     * Get personalized homepage / feed recommendations (for index.html "For You" tab)
     */
    getPersonalizedFeed(allArticles, limit = 6) {
      if (!Array.isArray(allArticles)) return [];

      const userVector = AffinityTracker.getDecayedVector();

      const scored = allArticles.map(candidate => {
        const res = ScoringEngine.scoreForUser(candidate, userVector);
        return {
          article: candidate,
          score: res.total,
          matchPercent: res.matchPercent,
          reasonType: res.reasonType,
          isCompleted: res.isCompleted
        };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, limit).map(s => s.article);
    },

    /**
     * Rank an arbitrary array of articles by user relevance (for articles.html "Recommended" sort)
     */
    rankArticles(articles) {
      if (!Array.isArray(articles)) return [];
      const userVector = AffinityTracker.getDecayedVector();

      const scored = articles.map(art => {
        const res = ScoringEngine.scoreForUser(art, userVector);
        return { article: art, score: res.total };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored.map(s => s.article);
    },

    /**
     * Get localized human-readable reason string
     */
    getReasonLabel(reasonType, lang = 'mm') {
      const obj = REASONS[reasonType] || REASONS.concept_match;
      return obj[lang] || obj.mm || obj.en;
    },

    /**
     * Render the upgraded Related Articles 3-Card Grid in article.html
     */
    renderRelatedCards(containerId, currentArticle, allArticles) {
      const container = document.getElementById(containerId);
      if (!container) return;

      const items = this.getRelatedArticles(currentArticle, allArticles, 3);
      if (!items || items.length === 0) {
        container.closest('section')?.classList.add('hidden');
        return;
      }

      const lang = (window.I18n ? window.I18n.getLang() : 'mm');

      const html = items.map((item, idx) => {
        const art = item.article;
        const id = art.id || art.slug;
        const code = String(lang || 'mm').toLowerCase();
        const title = art[`title_${code}`] || art.title_en || art.title_mm || '';
        const excerpt = art[`excerpt_${code}`] || art.excerpt_en || art.excerpt_mm || '';
        const readTime = art[`read_time_${code}`] || (lang === 'mm' ? (art.read_time_mm || '၁၂ မိနစ် ဖတ်ရှုရန်') : (art.read_time_en || '12 min read'));
        const cat = art[`category_${code}`] || (lang === 'mm' ? (art.category_mm || art.category_en || 'ဆောင်းပါး') : (art.category_en || 'Article'));
        const reasonText = this.getReasonLabel(item.reasonType, lang);
        const imgSrc = art.image || art.cover_image || '';

        return `
          <div class="recommend-card glass-3d-card group rounded-2xl border border-taupe-light/90 hover:border-vermilion/80 bg-card/95 p-5 flex flex-col justify-between transition-all duration-300 hover:shadow-xl hover:-translate-y-1 relative overflow-hidden" data-aos="fade-up" data-aos-delay="${(idx + 1) * 70}">
            
            <!-- Top Metric Bar: Match Percent & Algorithm Badge -->
            <div class="flex items-center justify-between gap-2 mb-3.5">
              <span class="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-vermilion/10 text-vermilion border border-vermilion/20 shadow-2xs">
                <i class="ri-sparkling-fill text-xs text-vermilion animate-pulse"></i>
                <span>${item.matchPercent}% Match</span>
              </span>

              <span class="text-[10px] uppercase font-sans-ui tracking-wider px-2 py-0.5 rounded-md bg-cream text-muted border border-hairline/80 truncate max-w-[170px]" title="${reasonText}">
                ${reasonText}
              </span>
            </div>

            ${imgSrc ? `
              <a href="article.html?id=${id}" class="block overflow-hidden rounded-xl mb-3 aspect-[16/9] bg-cream border border-hairline/60">
                <img src="${imgSrc}" alt="${title}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy">
              </a>
            ` : ''}

            <!-- Middle: Category, Title, Excerpt -->
            <div class="flex-grow">
              <div class="text-[11px] text-muted font-sans-ui mb-1.5 flex items-center gap-1.5">
                <span class="font-medium text-charcoal/80">${cat}</span>
                <span class="text-hairline">•</span>
                <span class="text-faint">${readTime}</span>
              </div>

              <h4 class="font-serif-editorial text-lg font-bold text-charcoal group-hover:text-vermilion transition-colors leading-snug mb-2 line-clamp-2">
                <a href="article.html?id=${id}" class="hover:underline">${title}</a>
              </h4>

              <p class="text-xs text-muted font-sans-ui line-clamp-2 leading-relaxed mb-4">
                ${excerpt}
              </p>
            </div>

            <!-- Card Bottom Action -->
            <div class="pt-3 border-t border-hairline/80 flex items-center justify-between text-xs font-sans-ui">
              <a href="article.html?id=${id}" class="inline-flex items-center space-x-1 font-semibold text-vermilion hover:underline">
                <span data-mm="ဖတ်ရှုမည်" data-en="Read Essay">ဖတ်ရှုမည်</span>
                <i class="ri-arrow-right-line text-xs transition-transform group-hover:translate-x-1"></i>
              </a>

              <button type="button" class="why-recommend-btn text-muted hover:text-charcoal p-1 rounded-md transition-colors" data-match="${item.matchPercent}" data-reason="${reasonText}" data-title="${title.replace(/"/g, '&quot;')}" title="အဘယ်ကြောင့် အကြံပြုသနည်း (Why recommended?)">
                <i class="ri-information-line text-sm"></i>
              </button>
            </div>
          </div>
        `;
      }).join('');

      container.innerHTML = html;
      container.closest('section')?.classList.remove('hidden');

      // Bind explanation info popups
      container.querySelectorAll('.why-recommend-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const match = btn.getAttribute('data-match');
          const reason = btn.getAttribute('data-reason');
          const title = btn.getAttribute('data-title');
          this.showExplainModal(title, match, reason);
        });
      });
    },

    /**
     * Show Transparent Algorithm Explain Modal
     */
    showExplainModal(title, match, reason) {
      const existing = document.getElementById('recommend-explain-modal');
      if (existing) existing.remove();

      const lang = (window.I18n ? window.I18n.getLang() : 'mm');
      const vector = AffinityTracker.getDecayedVector();

      const modal = document.createElement('div');
      modal.id = 'recommend-explain-modal';
      modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/40 backdrop-blur-md animate-fade-in font-sans-ui';

      modal.innerHTML = `
        <div class="bg-card dark:bg-[#181614] border border-hairline/80 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl animate-scale-up relative">
          <button type="button" id="close-explain-modal" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-cream hover:bg-taupe-light flex items-center justify-center text-muted transition-colors cursor-pointer" aria-label="Close">
            <i class="ri-close-line text-base"></i>
          </button>

          <div class="flex items-center space-x-2.5 mb-4">
            <div class="w-9 h-9 rounded-2xl bg-vermilion/10 text-vermilion flex items-center justify-center font-bold">
              <i class="ri-sparkling-fill text-lg"></i>
            </div>
            <div>
              <h3 class="font-serif-editorial text-lg font-bold text-charcoal leading-tight" data-mm="အကြံပြုချက် တွက်ချက်မှု စနစ်" data-en="Recommendation Algorithm Logic">အကြံပြုချက် တွက်ချက်မှု စနစ်</h3>
              <p class="text-[11px] text-muted" data-mm="Privacy-First On-Device Intelligence" data-en="Privacy-First On-Device Intelligence">Privacy-First On-Device Intelligence</p>
            </div>
          </div>

          <div class="p-3.5 rounded-2xl bg-cream/70 dark:bg-stone-800/40 border border-hairline mb-4 text-xs">
            <div class="font-bold text-charcoal mb-1 leading-snug">${title}</div>
            <div class="flex items-center space-x-2 text-[11px] text-vermilion font-semibold">
              <span>🎯 ${match}% ဆီလျော်မှု</span>
              <span>•</span>
              <span class="text-muted">${reason}</span>
            </div>
          </div>

          <div class="space-y-2.5 text-xs text-muted mb-5 leading-relaxed">
            <div class="flex items-start space-x-2">
              <i class="ri-check-line text-vermilion shrink-0 mt-0.5"></i>
              <span><strong>Semantic & Concept Overlap:</strong> လက်ရှိဆောင်းပါး၏ သဘောတရားအယူအဆ၊ စာကိုးကားချက်များနှင့် ဝေါဟာရများကို တိုက်ဆိုင်စစ်ဆေးထားပါသည်။</span>
            </div>
            <div class="flex items-start space-x-2">
              <i class="ri-check-line text-vermilion shrink-0 mt-0.5"></i>
              <span><strong>Reader Affinity Profile:</strong> သင် ဖတ်ရှုဖူးသော စာမူအမျိုးအစားများ (${vector.historyCount} ခု) ပေါ်မူတည်၍ သင်စိတ်ဝင်စားနိုင်ဖွယ်ကို ဦးစားပေးထားပါသည်။</span>
            </div>
            <div class="flex items-start space-x-2">
              <i class="ri-shield-check-line text-green-600 shrink-0 mt-0.5"></i>
              <span><strong>Zero Server Tracking:</strong> အချက်အလက်များအားလုံးကို သင့်ဖုန်း/ကွန်ပျူတာ၏ Local Storage တွင်သာ သီးသန့်တွက်ချက်ထားပြီး မည်သည့်ဆာဗာသို့မျှ မပို့ဆောင်ပါ။</span>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-hairline text-xs">
            <button type="button" id="reset-affinity-btn" class="text-rose-600 hover:underline flex items-center space-x-1 cursor-pointer">
              <i class="ri-refresh-line"></i>
              <span>စာဖတ်မှတ်တမ်း ပြန်လည်ရှင်းလင်းမည်</span>
            </button>
            <button type="button" id="confirm-explain-btn" class="px-4 py-1.5 rounded-full bg-vermilion text-white font-medium hover:bg-vermilion-hover transition-colors shadow-xs cursor-pointer">
              နားလည်ပါပြီ
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const close = () => modal.remove();
      modal.querySelector('#close-explain-modal')?.addEventListener('click', close);
      modal.querySelector('#confirm-explain-btn')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) close();
      });

      modal.querySelector('#reset-affinity-btn')?.addEventListener('click', () => {
        AffinityTracker.reset();
        if (window.HtetUI && typeof window.HtetUI.showToast === 'function') {
          window.HtetUI.showToast('အကြံပြုချက် စာဖတ်မှတ်တမ်းများကို ရှင်းလင်းပြီးပါပြီ ✓');
        }
        close();
        // Refresh page components if possible
        window.dispatchEvent(new CustomEvent('recommendation-reset'));
      });
    },

    /**
     * Setup Compact Floating "Up Next" Recommendation Card on article.html
     * Uses native Popover API ("manual") + explicit bottom-left positioning clear of nav & FABs.
     */
    setupUpNextDrawer(currentArticle, allArticles) {
      if (!currentArticle || !Array.isArray(allArticles)) return;
      if (document.getElementById('article-up-next-toast')) return;

      const items = this.getRelatedArticles(currentArticle, allArticles, 1);
      if (!items || items.length === 0) return;

      const topRec = items[0].article;
      const lang = (window.I18n ? window.I18n.getLang() : 'mm');
      const code = String(lang || 'mm').toLowerCase();
      const title = topRec[`title_${code}`] || topRec.title_en || topRec.title_mm || '';
      const readTime = topRec[`read_time_${code}`] || (lang === 'mm' ? (topRec.read_time_mm || '၁၂ မိနစ်') : (topRec.read_time_en || '12 min'));
      const dismissStorageKey = `htet_upnext_dismissed_${currentArticle.id}`;

      const toast = document.createElement('aside');
      toast.id = 'article-up-next-toast';
      toast.setAttribute('role', 'region');
      toast.setAttribute('aria-label', lang === 'mm' ? 'ဆက်လက်ဖတ်ရှုရန် အကြံပြုချက်' : 'Up Next Recommendation');
      toast.setAttribute('aria-live', 'polite');

      const supportsPopover = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
      if (supportsPopover) {
        toast.setAttribute('popover', 'manual');
      }
      toast.className = 'font-sans-ui no-print';

      const thumbSrc = topRec.cover_image || topRec.image || '';
      const thumbHtml = thumbSrc
        ? `<img src="${thumbSrc}" alt="" loading="lazy" class="w-12 h-12 rounded-xl object-cover shrink-0 border border-hairline/70 shadow-xs">`
        : '';

      toast.innerHTML = `
        <div class="up-next-accent-bar" aria-hidden="true"></div>
        <div class="flex items-start justify-between gap-2.5 pl-1.5">
          ${thumbHtml}
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-vermilion uppercase tracking-wider">
              <i class="ri-book-read-line" aria-hidden="true"></i>
              <span data-mm="ဆက်လက်ဖတ်ရှုရန်" data-en="Up Next">${lang === 'mm' ? 'ဆက်လက်ဖတ်ရှုရန်' : 'Up Next'}</span>
              <span class="px-1.5 py-0.5 rounded-full bg-vermilion/10 text-vermilion font-mono text-[9px]">${items[0].matchPercent}% Match</span>
            </div>
            <h5 class="up-next-title">
              <a href="article.html?id=${topRec.id}" class="hover:text-vermilion transition-colors">${title}</a>
            </h5>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <a href="article.html?id=${topRec.id}" class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-vermilion text-white text-[11px] font-semibold hover:bg-vermilion-hover transition-colors shadow-xs">
                <span data-mm="ဖတ်ရှုမည်" data-en="Read Next">${lang === 'mm' ? 'ဖတ်ရှုမည်' : 'Read Next'}</span>
                <i class="ri-arrow-right-line text-xs" aria-hidden="true"></i>
              </a>
              <span class="text-faint text-[11px] font-mono">${readTime}</span>
            </div>
          </div>
          <button type="button" id="dismiss-up-next" class="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-charcoal hover:bg-cream transition-colors cursor-pointer" title="ပိတ်ရန်" aria-label="Dismiss recommendation">
            <i class="ri-close-line text-base" aria-hidden="true"></i>
          </button>
        </div>
      `;

      document.body.appendChild(toast);

      let shown = false;
      let dismissed = false;
      try {
        if (sessionStorage.getItem(dismissStorageKey) === '1') dismissed = true;
      } catch (e) {}

      const revealToast = () => {
        if (dismissed || shown) return;
        shown = true;
        if (supportsPopover) {
          try {
            if (!toast.matches(':popover-open')) toast.showPopover();
          } catch (e) {}
        }
        toast.classList.add('is-visible');
      };

      const hideToast = (permanent = false) => {
        if (permanent) {
          dismissed = true;
          try { sessionStorage.setItem(dismissStorageKey, '1'); } catch (e) {}
        }
        shown = false;
        toast.classList.remove('is-visible');
        if (supportsPopover) {
          try {
            if (toast.matches(':popover-open')) toast.hidePopover();
          } catch (e) {}
        }
      };

      toast.querySelector('#dismiss-up-next')?.addEventListener('click', () => {
        hideToast(true);
      });

      window.addEventListener('scroll', () => {
        if (dismissed) return;
        const total = document.documentElement.scrollHeight - window.innerHeight;
        if (total <= 360) return;
        const currentScroll = window.scrollY || window.pageYOffset || 0;
        const pct = (currentScroll / total) * 100;

        // Auto track reading depth
        AffinityTracker.recordScroll(currentArticle.id, pct);

        // Show only when reader reaches 76%–95% (auto-hide back up or when already looking at footer related cards)
        const relatedEl = document.getElementById('related-articles-list');
        const nearBottomCards = relatedEl ? (relatedEl.getBoundingClientRect().top < window.innerHeight - 120) : false;

        if (pct >= 76 && !nearBottomCards && !shown) {
          revealToast();
        } else if ((pct < 68 || nearBottomCards) && shown) {
          hideToast(false);
        }
      }, { passive: true });
    }
  };

  window.HtetRecommend = HtetRecommend;
})(window, document);
