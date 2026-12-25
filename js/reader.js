/**
 * Htet Official — Immersive Academic Reader Engine (Upgraded)
 * - Interactive Inline Citations with Floating Popover Cards
 * - Bi-directional Citation Jumping & Return to Reading Position
 * - Heading Enhancements (Anchor links, section pills, read-time estimates)
 * - Dynamic Active Scrollspy Table of Contents
 * - KaTeX Academic Notation Auto-Render
 * - Responsive Font Scaler with Persistence
 * - Keyboard Shortcuts & Clean Sino-Japanese Wabi-Sabi Aesthetics
 */
(function() {
  'use strict';

  // Instant global handlers for slide gallery and checklist
  window.setSlide = window.setSlide || function(n) {
    if (window.Reader && typeof window.Reader.setSlide === 'function') {
      window.Reader.setSlide(n);
    }
  };
  window.updatePrivScore = window.updatePrivScore || function() {
    if (window.Reader && typeof window.Reader.updatePrivScore === 'function') {
      window.Reader.updatePrivScore();
    }
  };

  const FONT_SIZE_KEY = 'reader_font_size';
  const DEFAULT_FONT_SIZE = 19; // px optimal for Pyidaungsu & Cormorant Garamond

  function pickLang(obj, base, lang) {
    if (!obj) return '';
    const code = String(lang || 'mm').toLowerCase();
    return obj[`${base}_${code}`] || obj[`${base}_en`] || obj[`${base}_mm`] || obj[base] || '';
  }

  function pickLangCats(obj, lang) {
    if (!obj) return [];
    const code = String(lang || 'mm').toLowerCase();
    if (Array.isArray(obj[`categories_${code}`]) && obj[`categories_${code}`].length) return obj[`categories_${code}`];
    if (obj[`category_${code}`]) return [obj[`category_${code}`]];
    if (Array.isArray(obj.categories_en) && obj.categories_en.length) return obj.categories_en;
    if (obj.category_en) return [obj.category_en];
    if (Array.isArray(obj.categories_mm) && obj.categories_mm.length) return obj.categories_mm;
    return obj.category_mm ? [obj.category_mm] : [];
  }

  const Reader = {
    fontSize: DEFAULT_FONT_SIZE,
    articleData: null,
    overrideLang: null, // null follows site lang; 'mm' or 'en' forces specific language
    parsedCitations: [],
    activeBadge: null,
    popoverEl: null,
    hidePopoverTimeout: null,
    scrollSpyObserver: null,
    activeCharts: {},
    earthquakeMap: null,

    init() {
      this.initFontSize();
      this.initProgressBar();
      this.initReadingHeader();
      this.initArticleView();
      this.initKeyboardShortcuts();
      this.initPopoverElement();
      this.initZenFocusMode();
      this.initLangToggle();
      this.initFloatingCompanion();
      this.initProReaderFeatures();
    },

    // --------------------------------------------------------------------------
    // 1. Font Size Engine
    // --------------------------------------------------------------------------
    initFontSize() {
      if (window.FontEngine) {
        window.FontEngine.init();
      }
      const saved = localStorage.getItem(FONT_SIZE_KEY);
      this.fontSize = saved ? parseFloat(saved) : this.getOptimalBaseFontSize();
      this.applyFontSize();

      document.addEventListener('click', (e) => {
        if (e.target.closest('#font-increase, [data-font-action="increase"]')) {
          if (window.FontEngine) {
            window.FontEngine.increase();
          } else if (this.fontSize < 26) {
            this.fontSize += 1.5;
            this.saveFontSize();
          }
        } else if (e.target.closest('#font-decrease, [data-font-action="decrease"]')) {
          if (window.FontEngine) {
            window.FontEngine.decrease();
          } else if (this.fontSize > 14) {
            this.fontSize -= 1.5;
            this.saveFontSize();
          }
        } else if (e.target.closest('#font-reset, [data-font-action="reset"]')) {
          if (window.FontEngine) {
            window.FontEngine.reset();
          } else {
            this.fontSize = this.getOptimalBaseFontSize();
            this.saveFontSize();
          }
        }
      });
    },

    getOptimalBaseFontSize() {
      const w = window.innerWidth;
      if (w <= 375) return 16.5;
      if (w <= 640) return 17.5;
      if (w <= 1024) return 18.5;
      return 19.5;
    },

    saveFontSize() {
      localStorage.setItem(FONT_SIZE_KEY, this.fontSize);
      this.applyFontSize();
    },

    applyFontSize() {
      const container = document.getElementById('article-content-body');
      if (container) {
        const scale = window.FontEngine ? window.FontEngine.getScale().scale : 1.0;
        container.style.fontSize = `${this.fontSize * scale}px`;
      }
    },

    // --------------------------------------------------------------------------
    // 2. Reading Progress & Remaining Time
    // --------------------------------------------------------------------------
    initProgressBar() {
      const bar = document.getElementById('reading-progress');
      const timeRemainingEl = document.getElementById('reading-time-remaining');
      const progressCircle = document.getElementById('reading-progress-circle');
      const companion = document.getElementById('floating-reading-companion');

      const updateProgress = () => {
        const docElem = document.documentElement;
        const totalHeight = docElem.scrollHeight - docElem.clientHeight;
        const currentY = window.pageYOffset || window.scrollY;
        const progress = totalHeight > 0 ? Math.min(100, Math.max(0, (currentY / totalHeight) * 100)) : 0;

        if (bar) {
          bar.style.width = `${progress}%`;
          if (currentY > 40 && progress > 0.5) {
            bar.classList.add('is-active');
          } else {
            bar.classList.remove('is-active');
          }
        }

        // Update SVG circular ring (circumference 2 * pi * 12.5 = 78.54)
        if (progressCircle) {
          const circumference = 78.54;
          const offset = circumference - (progress / 100) * circumference;
          progressCircle.style.strokeDashoffset = Math.max(0, Math.min(circumference, offset));
        }

        const percentEl = document.getElementById('article-scroll-percent');
        if (percentEl) {
          percentEl.textContent = `${Math.round(progress)}%`;
        }

        const drawerPercent = document.getElementById('drawer-scroll-percent');
        const drawerBar = document.getElementById('drawer-progress-bar');
        if (drawerPercent) drawerPercent.textContent = `${Math.round(progress)}%`;
        if (drawerBar) drawerBar.style.width = `${progress}%`;

        // Top button subtle opacity indicator when at very top
        const topBtn = document.getElementById('article-scroll-top-btn');
        if (topBtn) {
          if (currentY < 40) {
            topBtn.classList.add('opacity-60');
          } else {
            topBtn.classList.remove('opacity-60');
          }
        }

        // Dynamically compute remaining minutes
        if (timeRemainingEl) {
          const rawMinutes = parseInt(this.articleData?.read_time_en || this.articleData?.read_time_mm, 10) || 12;
          const fractionLeft = totalHeight > 0 ? Math.max(0, 1 - (currentY / totalHeight)) : 1;
          const minsLeft = Math.max(1, Math.ceil(rawMinutes * fractionLeft));
          const lang = window.I18n ? window.I18n.getLang() : 'mm';
          timeRemainingEl.innerHTML = (lang === 'mm') 
            ? `<i class="ri-hourglass-2-line animate-pulse"></i> <span>ဖတ်ရန် ${minsLeft} မိနစ် ခန့်ကျန်</span>`
            : `<i class="ri-hourglass-2-line animate-pulse"></i> <span>~${minsLeft} min remaining</span>`;
        }

        // Master Floating Navigation Hub & Companion is ALWAYS accessible & visible
        if (companion) {
          companion.classList.add('visible');
          companion.style.opacity = '1';
          companion.style.pointerEvents = 'auto';
          companion.style.transform = 'translateY(0)';
        }
      };

      this.updateProgress = updateProgress;
      window.addEventListener('scroll', updateProgress, { passive: true });
      updateProgress();
    },

    // --------------------------------------------------------------------------
    // 2.5. Immersive Reading Header (Auto-hides on reading down, reveals on scroll up)
    // --------------------------------------------------------------------------
    initReadingHeader() {
      const header = document.querySelector('header.sticky');
      if (!header) return;

      let lastScrollY = window.pageYOffset || window.scrollY;
      let isHidden = false;
      let ticking = false;

      window.addEventListener('scroll', () => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            const currentScrollY = window.pageYOffset || window.scrollY;

            // When near top (first 120px), header is always visible
            if (currentScrollY < 120) {
              if (isHidden) {
                header.style.transform = 'translateY(0)';
                isHidden = false;
              }
              lastScrollY = currentScrollY;
              ticking = false;
              return;
            }

            // Scrolling down into the article: hide header for 100% immersive reading
            if (currentScrollY > lastScrollY + 8) {
              if (!isHidden) {
                header.style.transform = 'translateY(-100%)';
                isHidden = true;
              }
            } 
            // Scrolling up: reveal header so user can access menu/tools
            else if (currentScrollY < lastScrollY - 8) {
              if (isHidden) {
                header.style.transform = 'translateY(0)';
                isHidden = false;
              }
            }

            lastScrollY = currentScrollY;
            ticking = false;
          });
          ticking = true;
        }
      }, { passive: true });
    },
    async initArticleView() {
      const contentContainer = document.getElementById('article-content-body');
      if (!contentContainer) return; // Not on article detail page

      const urlParams = new URLSearchParams(window.location.search);
      const reqLangParam = String(urlParams.get('lang') || '').toLowerCase().trim();
      if (['mm', 'en', 'zh', 'th', 'ja'].includes(reqLangParam)) {
        this.overrideLang = reqLangParam;
      }
      let rawParam = urlParams.get('id') || urlParams.get('slug');
      if (!rawParam) {
        const metaId = document.querySelector('meta[name="article-id"]');
        if (metaId && metaId.getAttribute('content')) {
          rawParam = metaId.getAttribute('content');
        }
      }
      if (!rawParam) {
        const pathMatches = window.location.pathname.match(/\/articles\/([^\/\.]+)(?:\.html)?/i)
                         || window.location.pathname.match(/\/([^\/\.]+)\.html$/i);
        if (pathMatches && pathMatches[1] && pathMatches[1] !== 'article' && pathMatches[1] !== 'articles' && pathMatches[1] !== 'index') {
          rawParam = pathMatches[1];
        }
      }
      if (!rawParam) rawParam = 'aung-san-suu-kyi-freedom-from-fear-1990-mm';
      let articleId = rawParam;
      try {
        articleId = decodeURIComponent(rawParam);
      } catch(e) {}
      const lower = String(articleId).toLowerCase().trim();
      const rawLower = String(rawParam).toLowerCase().trim();

      // 1. Instant Synchronous In-Memory Render (0ms latency, zero delay or flicker)
      const backupList = window.HTET_ARTICLES_BACKUP || window.articlesData || [];
      let article = backupList.find(a => 
        (a.id && (a.id.toLowerCase() === lower || a.id.toLowerCase() === rawLower)) || 
        (a.slug && (a.slug.toLowerCase() === lower || a.slug.toLowerCase() === rawLower))
      ) || null;

      if (article) {
        this.articleData = article;
        this.renderArticle();
        this.initDownloadMenu();
      }

      // 2. Background Asynchronous Re-sync with HtetData if fresh updates exist
      if (window.HtetData) {
        window.HtetData.getArticleById(articleId).then(freshArticle => {
          if (freshArticle) {
            const hasChanged = !this.articleData
              || (this.articleData.id !== freshArticle.id)
              || (this.articleData.date !== freshArticle.date)
              || (freshArticle.source === 'studio')
              || (freshArticle.updated_at && freshArticle.updated_at !== this.articleData.updated_at);
            if (hasChanged) {
              this.articleData = freshArticle;
              this.renderArticle();
              this.initDownloadMenu();
            }
          } else if (!this.articleData) {
            this.renderNotFound();
          }
        }).catch(err => {
          console.warn('[Reader] Background data fetch completed/fallback kept.', err);
          if (!this.articleData) {
            this.renderNotFound();
          }
        });
      } else if (!article) {
        this.renderNotFound();
      }

      // Listen to language changes to re-render dynamically
      if (!this._langListenerBound) {
        this._langListenerBound = true;
        window.addEventListener('langchange', () => {
          this.overrideLang = null;
          if (this.articleData) {
            this.renderArticle();
          }
        });
      }
    },

    renderArticle() {
      const article = this.articleData;
      const siteLang = window.I18n ? window.I18n.getLang() : 'mm';
      const effectiveLang = this.overrideLang || siteLang;
      const lang = effectiveLang;
      this.updateMetaAndSchema(article, lang);

      // Update #article-lang-toggle-btn label and title
      const langToggleBtn = document.getElementById('article-lang-toggle-btn');
      const langFlag = document.getElementById('article-lang-flag');
      const langText = document.getElementById('article-lang-text');
      if (langToggleBtn) {
        if (siteLang !== 'mm') {
          const backToSiteLabels = {
            en: 'English Translation',
            zh: '中文译本',
            th: 'ฉบับแปลภาษาไทย',
            ja: '日本語版'
          };
          const viewOrigLabels = {
            en: 'Burmese Original (🇲🇲)',
            zh: '缅甸语原文 (🇲🇲)',
            th: 'ต้นฉบับพม่า (🇲🇲)',
            ja: 'ビルマ語原文 (🇲🇲)'
          };
          if (this.overrideLang === 'mm') {
            if (langFlag) langFlag.textContent = '🌐';
            if (langText) langText.textContent = backToSiteLabels[siteLang] || `${siteLang.toUpperCase()} Edition`;
            langToggleBtn.title = `Switch back to ${siteLang.toUpperCase()} translation`;
          } else {
            if (langFlag) langFlag.textContent = '🇲🇲';
            if (langText) langText.textContent = viewOrigLabels[siteLang] || 'Burmese Original';
            langToggleBtn.title = 'View original Burmese text (မူရင်းမြန်မာဘာသာဖြင့် ဖတ်ရှုရန်)';
          }
        } else {
          // Site is in Burmese
          if (this.overrideLang === 'en' && article.content_en) {
            if (langFlag) langFlag.textContent = '🇲🇲';
            if (langText) langText.textContent = 'မူရင်းစာမူ (မြန်မာ)';
            langToggleBtn.title = 'မူရင်းမြန်မာစာမူသို့ ပြန်သွားရန်';
          } else if (!article.content_mm && article.content_en) {
            if (langFlag) langFlag.textContent = '🇬🇧';
            if (langText) langText.textContent = 'English Original';
            langToggleBtn.title = 'English Original Article';
          } else if (article.content_en) {
            if (langFlag) langFlag.textContent = '🌐';
            if (langText) langText.textContent = 'English Translation';
            langToggleBtn.title = 'View English translation';
          } else {
            if (langFlag) langFlag.textContent = '🇲🇲';
            if (langText) langText.textContent = 'မူရင်းစာမူ (မြန်မာ)';
            langToggleBtn.title = 'မူရင်းမြန်မာဘာသာ စာတမ်း';
          }
        }
      }

      const compareBtn = document.getElementById('article-bilingual-compare-btn');
      if (compareBtn) {
        const targetCompareLang = (siteLang !== 'mm' && article[`content_${siteLang}`]) ? siteLang : 'en';
        const hasBoth = Boolean(article.content_mm && article[`content_${targetCompareLang}`]);
        compareBtn.classList.toggle('hidden', !hasBoth);
        compareBtn.classList.toggle('inline-flex', hasBoth);
        if (!hasBoth) this.bilingualCompare = false;
        compareBtn.setAttribute('aria-pressed', this.bilingualCompare ? 'true' : 'false');
        compareBtn.classList.toggle('border-vermilion', !!this.bilingualCompare);
        compareBtn.classList.toggle('text-vermilion', !!this.bilingualCompare);
        document.body.classList.toggle('article-compare-active', !!(this.bilingualCompare && hasBoth));
      } else {
        document.body.classList.remove('article-compare-active');
      }

      // Title & Excerpt
      const titleEl = document.getElementById('article-title');
      if (titleEl) {
        titleEl.textContent = pickLang(article, 'title', lang) || '';
      }

      const categoryEl = document.getElementById('article-category');
      if (categoryEl) {
        const primaryCats = pickLangCats(article, lang);
        const secondaryCats = Array.isArray(article.secondary_categories) ? article.secondary_categories : [];
        const primaryHtml = primaryCats.map(c => `
          <a href="articles.html?category=${encodeURIComponent(c)}" class="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-cream dark:bg-stone-900 hover:bg-taupe-light text-charcoal border border-hairline text-xs font-sans-ui transition-colors shadow-2xs">
            <i class="ri-folder-2-line text-vermilion"></i>
            <span>${c}</span>
          </a>
        `).join('');
        const secHtml = secondaryCats.filter(c => !primaryCats.includes(c)).map(c => `
          <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-ivory dark:bg-stone-800/70 text-muted border border-hairline/80 text-[11px] font-sans-ui">
            ${c}
          </span>
        `).join('');
        categoryEl.innerHTML = primaryHtml + secHtml;
      }

      const dateEl = document.getElementById('article-date');
      if (dateEl) dateEl.textContent = article.date || '2026-02-14';

      const readTimeEl = document.getElementById('article-read-time');
      if (readTimeEl) {
        readTimeEl.textContent = pickLang(article, 'read_time', lang) || (lang === 'mm' ? '၁၂ မိနစ် ဖတ်ရှုရန်' : '12 min read');
      }

      const excerptEl = document.getElementById('article-lead-excerpt');
      if (excerptEl) {
        excerptEl.textContent = pickLang(article, 'excerpt', lang) || '';
      }

      // Academic Dossier Strip (ORCID, Review Status, Version, License, DOI, Correction Notice)
      const orcidVal = article.orcid || '0009-0004-7908-2949';
      const orcidLink = document.getElementById('dossier-orcid-link');
      const orcidText = document.getElementById('dossier-orcid-text');
      if (orcidLink) orcidLink.href = `https://orcid.org/${orcidVal}`;
      if (orcidText) orcidText.textContent = orcidVal;

      const reviewEl = document.getElementById('dossier-review-status');
      if (reviewEl) {
        reviewEl.textContent = article.peerReviewStatus || article.peer_review_status || (article.isResearch ? 'Independent Research Manuscript' : 'Independent Critical Essay');
      }
      const verEl = document.getElementById('dossier-version-badge');
      if (verEl) verEl.textContent = `v${String(article.version || article.pub_version || '1.0').replace(/^v/i, '')}`;
      const licEl = document.getElementById('dossier-license-badge');
      if (licEl) licEl.textContent = article.license || 'CC BY-NC-SA 4.0';
      const doiVal = article.doi || article.doi_issn || '';
      const doiEl = document.getElementById('dossier-doi-link');
      if (doiEl) {
        if (doiVal) {
          doiEl.href = doiVal.startsWith('http') ? doiVal : `https://doi.org/${doiVal}`;
          doiEl.textContent = `DOI: ${doiVal}`;
          doiEl.classList.remove('hidden');
          doiEl.classList.add('inline-flex');
        } else {
          doiEl.classList.add('hidden');
          doiEl.classList.remove('inline-flex');
        }
      }
      const corrEl = document.getElementById('article-correction-banner');
      if (corrEl) {
        if (article.correctionNotice) {
          corrEl.textContent = `Editorial Notice: ${article.correctionNotice}`;
          corrEl.classList.remove('hidden');
        } else {
          corrEl.classList.add('hidden');
        }
      }

      const lowDataBtn = document.getElementById('article-lowdata-btn');
      if (lowDataBtn && window.HtetData?.isLowDataMode) {
        const isLow = window.HtetData.isLowDataMode();
        lowDataBtn.setAttribute('aria-pressed', isLow ? 'true' : 'false');
        lowDataBtn.classList.toggle('border-emerald-500', isLow);
        lowDataBtn.classList.toggle('text-emerald-700', isLow);
      }

      // Full Version PDF Action Banner
      const pdfBanner = document.getElementById('article-pdf-banner');
      const resolvedPdf = article.pdf_file || article.pdf_download || article.pdf_url;
      if (pdfBanner) {
        if (resolvedPdf) {
          pdfBanner.classList.remove('hidden');
          const dlBtn = document.getElementById('article-pdf-banner-download-btn');
          const viewBtn = document.getElementById('article-pdf-banner-view-btn');
          const titleEl = document.getElementById('article-pdf-banner-title');
          const descEl = document.getElementById('article-pdf-banner-desc');
          const btnTextEl = document.getElementById('article-pdf-banner-btn-text');
          const badgeEl = document.getElementById('article-pdf-banner-badge');

          const filename = resolvedPdf.split('/').pop();
          if (dlBtn) {
            dlBtn.href = resolvedPdf;
            dlBtn.setAttribute('download', filename);
          }
          if (viewBtn) {
            viewBtn.href = resolvedPdf;
          }
          if (badgeEl) {
            badgeEl.textContent = article.file_size ? article.file_size.split('/')[0].trim() : 'PDF';
          }
          if (lang === 'mm') {
            if (titleEl) titleEl.textContent = 'Full Version PDF စာတမ်းအပြည့်အစုံ';
            if (descEl) descEl.textContent = 'အော့ဖ်လိုင်းဖတ်ရှုရန် သို့မဟုတ် ပုံနှိပ်ထုတ်ယူရန် တရားဝင် မူရင်း PDF ဖိုင်ကို တိုက်ရိုက် ရယူနိုင်ပါသည်။';
            if (btnTextEl) btnTextEl.textContent = 'Full Version PDF ဒေါင်းလုဒ် ရယူရန်';
          } else {
            if (titleEl) titleEl.textContent = 'Full Version Official PDF Paper';
            if (descEl) descEl.textContent = 'Direct download of official complete PDF for offline reading and citation.';
            if (btnTextEl) btnTextEl.textContent = 'Download Full PDF';
          }
        } else {
          pdfBanner.classList.add('hidden');
        }
      }

      // External Original Source Link (မူရင်း Blogpost / Source)
      const origSourceBtn = document.getElementById('article-original-source-btn');
      if (origSourceBtn) {
        const sourceUrl = article.source_url || (article.content_mm && article.content_mm.match(/https?:\/\/[^\s"'<>]+/)?.[0]);
        if (sourceUrl) {
          origSourceBtn.href = sourceUrl;
          origSourceBtn.classList.remove('hidden');
          origSourceBtn.classList.add('inline-flex');
        } else {
          origSourceBtn.classList.add('hidden');
          origSourceBtn.classList.remove('inline-flex');
        }
      }

      // Featured Cover Image
      const imgWrapper = document.getElementById('article-featured-image-wrapper');
      const imgEl = document.getElementById('article-featured-image');
      const imgCaption = document.getElementById('article-featured-image-caption');
      if (imgWrapper && imgEl) {
        const imgSrc = article.image || article.cover_image;
        if (imgSrc) {
          imgEl.src = imgSrc;
          imgEl.alt = pickLang(article, 'title', lang);
          if (imgCaption) {
            imgCaption.textContent = pickLang(article, 'title', lang);
          }
          imgWrapper.classList.remove('hidden');
        } else {
          imgWrapper.classList.add('hidden');
        }
      }

      // Body Content
      const contentContainer = document.getElementById('article-content-body');
      if (contentContainer) {
        let bodyHtml = pickLang(article, 'content', lang) || '';
        const rawMeth = pickLang(article, 'methodology', lang) || '';
        const methHtml = this.formatMethodologyHtml(rawMeth);
        if (methHtml) {
          const methTitles = {
            mm: '🔬 သုတေသန နည်းစနစ် (Research Methodology)',
            en: '🔬 Research Methodology',
            zh: '🔬 研究方法论 (Research Methodology)',
            th: '🔬 ระเบียบวิธีวิจัย (Research Methodology)',
            ja: '🔬 研究方法論 (Research Methodology)'
          };
          bodyHtml = `<div class="callout-card callout-editorial mb-6"><p><strong>${methTitles[lang] || methTitles.en}</strong></p>${methHtml}</div>` + bodyHtml;
        }
        if (article._isPreview) {
          bodyHtml = `<div class="callout-card callout-amber mb-6"><p><strong>🔒 Private Draft Preview</strong> — Unlisted reviewer link (noindex).</p></div>` + bodyHtml;
        }

        // Append Publication & Academic Record Card cleanly if structured metadata exists
        const pubCardHtml = this.buildPublicationRecordCardHtml(article, lang);
        if (pubCardHtml) bodyHtml += pubCardHtml;
        
        // Auto-format plain-text content if no HTML markup tags are present
        if (bodyHtml && !/<[a-z][\s\S]*>/i.test(bodyHtml)) {
          const paragraphs = bodyHtml.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
          bodyHtml = paragraphs.map(p => {
            if (p.startsWith('အပိုင်း') || p.startsWith('အခန်း') || p.startsWith('Section') || p.startsWith('Chapter') || p.startsWith('#')) {
              const cleanTitle = p.replace(/^#+\s*/, '');
              return `<h2 class="text-xl sm:text-2xl font-serif-editorial text-charcoal font-semibold mt-8 mb-4">${cleanTitle}</h2>`;
            }
            return `<p class="mb-5 leading-relaxed text-charcoal text-base sm:text-lg font-sans-ui">${p}</p>`;
          }).join('\n');
        }

        const targetCompareLang = (siteLang !== 'mm' && article[`content_${siteLang}`]) ? siteLang : 'en';
        const targetCompareContent = article[`content_${targetCompareLang}`];
        if (this.bilingualCompare && article.content_mm && targetCompareContent) {
          const paneLabels = {
            en: '🇬🇧 English Version',
            zh: '🇨🇳 中文版本',
            th: '🇹🇭 ฉบับภาษาไทย',
            ja: '🇯🇵 日本語版'
          };
          const mmPane = `<div class="space-y-4"><div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cream border border-hairline text-[11px] font-bold font-sans-ui">🇲🇲 မြန်မာ (Original)</div><div>${article.content_mm}</div></div>`;
          const targetPane = `<div class="space-y-4"><div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cream border border-hairline text-[11px] font-bold font-sans-ui">${paneLabels[targetCompareLang] || paneLabels.en}</div><div>${targetCompareContent}</div></div>`;
          bodyHtml = (methHtml ? `<div class="callout-card callout-editorial mb-6"><p><strong>🔬 Research Methodology</strong></p>${methHtml}</div>` : '')
            + `<div class="article-bilingual-compare-grid">${mmPane}${targetPane}</div>`
            + (pubCardHtml || '');
        }

        contentContainer.innerHTML = bodyHtml;
        const previewTok = new URLSearchParams(window.location.search).get('preview');
        if (previewTok && article._isPreview) {
          contentContainer.querySelectorAll('[src*="/private-media/"], [href*="/private-media/"]').forEach(el => {
            const attr = el.hasAttribute('src') ? 'src' : 'href';
            const cur = el.getAttribute(attr);
            if (cur && !cur.includes('preview=')) el.setAttribute(attr, `${cur}?preview=${encodeURIComponent(previewTok)}`);
          });
        }
        this.applyFontSize();

        // Re-execute any script tags inserted via innerHTML so dynamic inline components activate
        const embeddedScripts = contentContainer.querySelectorAll('script');
        embeddedScripts.forEach(oldScript => {
          const newScript = document.createElement('script');
          Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
          newScript.textContent = oldScript.textContent;
          oldScript.parentNode.replaceChild(newScript, oldScript);
        });

        // Auto-wrap any data tables in an overflow-x scroll container to prevent mobile screen clipping
        contentContainer.querySelectorAll('table').forEach(table => {
          if (!table.parentElement.classList.contains('table-responsive-wrapper')) {
            const wrapper = document.createElement('div');
            wrapper.className = 'table-responsive-wrapper overflow-x-auto max-w-full my-6 rounded-xl border border-hairline';
            table.parentNode.insertBefore(wrapper, table);
            wrapper.appendChild(table);
          }
        });

        // 1. Enhance Headings (Anchors, badges, reading time)
        this.enhanceHeadings(contentContainer);

        const rawCitations = (Array.isArray(article.citations) && article.citations.length)
          ? article.citations
          : (Array.isArray(article.references) && article.references.length
              ? article.references
              : (typeof article.references === 'string' && article.references.trim()
                  ? article.references.split(/\n+/).map(s => s.trim()).filter(Boolean)
                  : []));

        // 2. Parse and Initialize Inline Citations + Footnotes/Endnotes
        this.initInlineCitations(contentContainer, rawCitations);
        this.initFootnotesAndEndnotes(contentContainer);

        // 3. Render Bibliography List with Actions
        this.renderCitationsList(rawCitations);

        // 4. Generate Table of Contents
        this.generateTOC(contentContainer);

        // 5. Initialize Active Scrollspy
        this.initScrollSpy(contentContainer);

        // 6. Initialize KaTeX math rendering if available
        this.initKatex(contentContainer);

        // 7. Check for initial URL anchor jump (#section-... or #cite-...)
        setTimeout(() => this.checkInitialAnchorJump(), 250);

        // 8. Initialize Scientific Interactive Widgets (Charts, Leaflet Map, Go-Bag Checklist)
        this.initInteractiveWidgets(contentContainer, article.id);
      }

      // Tags
      const tagsContainer = document.getElementById('article-tags');
      if (tagsContainer && Array.isArray(article.tags)) {
        tagsContainer.innerHTML = article.tags.map(tag => `
          <span class="inline-flex items-center px-3 py-1 text-xs border border-taupe-light bg-cream/50 rounded-full text-muted mr-2 mb-2 font-sans-ui hover:border-vermilion transition-colors">
            #${tag}
          </span>
        `).join('');
      }

      // Related Articles & Multi-Vector Recommendation Engine
      if (window.HtetRecommend && window.HtetRecommend.AffinityTracker) {
        try { window.HtetRecommend.AffinityTracker.recordView(article); } catch (e) {}
      }
      this.renderRelatedArticles(article.id);
      this.renderAdjacentArticles(article.id);
      this.initHeaderBookmarkButton();
      this.updateBookmarkButtonState();
      if (typeof this.updateProgress === 'function') {
        this.updateProgress();
      }
      window.HTET_CURRENT_ARTICLE = article;
      if (typeof this.applySavedHighlights === 'function') {
        this.applySavedHighlights();
      }
      window.dispatchEvent(new CustomEvent('htet:article-rendered', { detail: { article, lang } }));
    },

    // --------------------------------------------------------------------------
    // 4. Heading Enhancements (Anchors, Badges, Section Read-Time)
    // --------------------------------------------------------------------------
    updateMetaAndSchema(article, lang) {
      if (!article) return;
      const baseUrl = 'https://htet.uk/';
      const slug = article.id || article.slug || '';
      const cleanArticleUrl = `${baseUrl}article.html?id=${encodeURIComponent(slug)}`;
      const pageUrl = article.canonical_url || cleanArticleUrl;
      const title = article.seo_title || ((pickLang(article, 'title', lang) || 'Htet Official') + ' | Htet Official');
      const desc = (article.seo_description || pickLang(article, 'excerpt', lang) || '').trim();
      const rawImg = article.image || article.cover_image || 'assets/images/phoenix-from-ashes-cover.jpg';
      const imageUrl = rawImg.startsWith('http') ? rawImg : (baseUrl + rawImg.replace(/^\//, ''));

      document.title = title;

      const setMeta = (selector, attr, val) => {
        if (!val) return;
        const el = document.querySelector(selector);
        if (el) el.setAttribute(attr, val);
      };
      const upsertNamedMeta = (name, val) => {
        if (!val) return;
        let el = document.querySelector(`meta[name="${name}"]`);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute('name', name);
          document.head.appendChild(el);
        }
        el.setAttribute('content', val);
      };

      const pubDate = article.date || '2026-02-14';
      const orcid = article.orcid || '0009-0004-7908-2949';
      const bcpMap = { mm: 'my', en: 'en', zh: 'zh', th: 'th', ja: 'ja' };
      const availLangs = ['mm', 'en', 'zh', 'th', 'ja'].filter(c => article[`content_${c}`] || article[`title_${c}`]);
      if (!availLangs.length) availLangs.push('mm', 'en');

      setMeta('meta[name="description"]', 'content', desc);
      setMeta('link[rel="canonical"]', 'href', pageUrl);
      upsertNamedMeta('citation_title', title.replace(' | Htet Official', ''));
      upsertNamedMeta('citation_author', 'Htet Myat Ekri');
      upsertNamedMeta('citation_author_orcid', orcid);
      upsertNamedMeta('citation_publication_date', pubDate.replace(/-/g, '/'));
      upsertNamedMeta('citation_journal_title', article.publication_venue || 'Htet Official Digital Archive (htet.uk)');
      upsertNamedMeta('citation_language', bcpMap[lang] || 'my');
      upsertNamedMeta('citation_fulltext_html_url', pageUrl);
      if (article.doi) upsertNamedMeta('citation_doi', article.doi);
      const rawPdfUrl = article.pdf_file || article.pdf || '';
      if (rawPdfUrl && !rawPdfUrl.includes('/private-media/')) {
        upsertNamedMeta('citation_pdf_url', rawPdfUrl.startsWith('http') ? rawPdfUrl : (baseUrl + rawPdfUrl.replace(/^\//, '')));
      }
      document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(n => n.remove());
      const addHreflang = (hl, href) => {
        const l = document.createElement('link');
        l.rel = 'alternate';
        l.hreflang = hl;
        l.href = href;
        document.head.appendChild(l);
      };
      addHreflang('x-default', cleanArticleUrl);
      availLangs.forEach(c => addHreflang(bcpMap[c] || c, c === 'mm' ? cleanArticleUrl : `${cleanArticleUrl}&lang=${encodeURIComponent(c)}`));
      setMeta('meta[property="og:title"]', 'content', title);
      setMeta('meta[property="og:description"]', 'content', desc);
      setMeta('meta[property="og:url"]', 'content', pageUrl);
      setMeta('meta[property="og:image"]', 'content', imageUrl);
      setMeta('meta[property="og:image:secure_url"]', 'content', imageUrl);
      setMeta('meta[property="og:image:alt"]', 'content', title);
      setMeta('meta[name="twitter:title"]', 'content', title);
      setMeta('meta[name="twitter:description"]', 'content', desc);
      setMeta('meta[name="twitter:image"]', 'content', imageUrl);
      setMeta('meta[name="twitter:image:alt"]', 'content', title);

      const ldScript = document.getElementById('article-jsonld');
      if (ldScript) {
        const schema = {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'ScholarlyArticle',
              '@id': pageUrl + '#article',
              'headline': title.replace(' | Htet Official', ''),
              'description': desc,
              'datePublished': pubDate,
              'version': article.version || '1.0',
              'license': 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
              'isAccessibleForFree': true,
              'author': {
                '@type': 'Person',
                'name': 'Htet Myat Ekri',
                'alternateName': 'ထက်မြတ်ဧကရီ',
                'url': baseUrl + 'about.html',
                'sameAs': [`https://orcid.org/${orcid}`]
              },
              'publisher': {
                '@type': 'Person',
                'name': 'Htet Official',
                'url': baseUrl
              },
              'mainEntityOfPage': pageUrl,
              'image': imageUrl,
              'keywords': Array.isArray(article.tags) ? article.tags.join(', ') : '',
              'inLanguage': availLangs.map(c => bcpMap[c] || c)
            },
            {
              '@type': 'BreadcrumbList',
              'itemListElement': [
                { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': baseUrl },
                { '@type': 'ListItem', 'position': 2, 'name': 'Articles', 'item': baseUrl + 'articles.html' },
                { '@type': 'ListItem', 'position': 3, 'name': title.replace(' | Htet Official', ''), 'item': pageUrl }
              ]
            }
          ]
        };
        ldScript.textContent = JSON.stringify(schema, null, 2);
      }
    },

    enhanceHeadings(container) {
      const headings = container.querySelectorAll('h2, h3, h4');
      const lang = window.I18n ? window.I18n.getLang() : 'mm';
      const articleId = this.articleData ? this.articleData.id : '';
      const mainTitle = (this.articleData?.title_mm || this.articleData?.title_en || '').trim();

      let sectionCounter = 0;

      headings.forEach((heading, idx) => {
        // Skip already wrapped headings (prevents duplicate nesting)
        if (heading.parentElement && heading.parentElement.classList.contains('heading-inner-row')) {
          return;
        }

        // Skip title monograph banner heading if it matches the main title
        const hText = heading.textContent.trim();
        if (idx === 0 && (hText === mainTitle || (mainTitle && hText.includes(mainTitle.substring(0, 20))))) {
          return;
        }

        const tag = heading.tagName.toLowerCase();
        let sectionId = heading.id || `section-${idx + 1}`;
        heading.id = sectionId;

        // Calculate approximate reading time for this section
        const readTimeMinutes = this.calculateSectionReadTime(heading, tag);
        const readTimeText = (lang === 'mm')
          ? `~${readTimeMinutes} မိနစ် ဖတ်ရှုရန်`
          : `~${readTimeMinutes} min read`;

        // Section numbering
        let sectionBadgeText = '';
        if (tag === 'h2') {
          sectionCounter++;
          const numFormatted = String(sectionCounter).padStart(2, '0');
          sectionBadgeText = (lang === 'mm')
            ? `§ ${this.toBurmeseNumeral(sectionCounter)}`
            : `§ ${numFormatted}`;
        }

        // Build heading wrapper
        const wrapper = document.createElement('div');
        wrapper.className = 'heading-wrapper';
        wrapper.id = `${sectionId}-wrapper`;

        // Meta row
        const metaRow = document.createElement('div');
        metaRow.className = 'heading-meta-row';
        if (sectionBadgeText) {
          metaRow.innerHTML = `
            <span class="heading-section-badge"><i class="ri-git-commit-line text-xs"></i> ${sectionBadgeText}</span>
            <span class="heading-read-time"><i class="ri-time-line text-xs"></i> ${readTimeText}</span>
          `;
        } else {
          metaRow.innerHTML = `
            <span class="heading-read-time"><i class="ri-time-line text-xs"></i> ${readTimeText}</span>
          `;
        }

        // Inner row with anchor button
        const innerRow = document.createElement('div');
        innerRow.className = 'heading-inner-row';

        const anchorBtn = document.createElement('button');
        anchorBtn.type = 'button';
        anchorBtn.className = 'heading-anchor-btn';
        anchorBtn.setAttribute('title', (lang === 'mm') ? 'အပိုင်းလင့်ခ် ကူးယူရန်' : 'Copy section link');
        anchorBtn.setAttribute('aria-label', `Link to ${heading.textContent.trim()}`);
        anchorBtn.innerHTML = `<i class="ri-hashtag text-base"></i>`;

        anchorBtn.addEventListener('click', (e) => {
          e.preventDefault();
          const cleanUrl = `${window.location.origin}${window.location.pathname}?id=${articleId}#${sectionId}`;
          if (navigator.clipboard) {
            navigator.clipboard.writeText(cleanUrl).then(() => {
              anchorBtn.innerHTML = `<i class="ri-check-line text-base text-emerald-500"></i>`;
              this.showToast((lang === 'mm') ? 'အပိုင်းလင့်ခ်ကို ကူးယူပြီးပါပြီ ✓' : 'Section link copied to clipboard ✓');
              setTimeout(() => {
                anchorBtn.innerHTML = `<i class="ri-hashtag text-base"></i>`;
              }, 2000);
            });
          }
          history.pushState(null, null, `#${sectionId}`);
        });

        // Insert wrapper around heading
        heading.parentNode.insertBefore(wrapper, heading);
        wrapper.appendChild(metaRow);
        innerRow.appendChild(heading);
        innerRow.appendChild(anchorBtn);
        wrapper.appendChild(innerRow);
      });
    },

    calculateSectionReadTime(headingEl, currentTag) {
      let charCount = 0;
      let nextNode = headingEl.parentElement ? headingEl.parentElement.nextElementSibling : headingEl.nextElementSibling;

      while (nextNode) {
        if (nextNode.querySelector('h2') || (currentTag === 'h3' && nextNode.querySelector('h3'))) {
          break;
        }
        charCount += nextNode.textContent ? nextNode.textContent.length : 0;
        nextNode = nextNode.nextElementSibling;
      }

      // Myanmar text reading speed: ~350 characters/minute, English: ~1000 characters/minute
      const estMinutes = Math.max(1, Math.round(charCount / 400));
      return estMinutes;
    },

    toBurmeseNumeral(n) {
      const myanmarDigits = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];
      return String(n).split('').map(d => myanmarDigits[parseInt(d, 10)] || d).join('');
    },

    formatMethodologyHtml(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/<(?:p|ul|ol|div|h[1-6]|li)\b/i.test(s)) return s;
      const lines = s.split(/\n+/).map(l => l.trim()).filter(Boolean);
      const out = [];
      let inList = false;
      for (const line of lines) {
        const listM = line.match(/^(?:[-•*]|\d+\.)\s+(.+)$/);
        if (listM) {
          if (!inList) { out.push('<ul class="list-disc pl-5 space-y-1 text-sm">'); inList = true; }
          out.push(`<li>${this.escapeBasic(listM[1])}</li>`);
        } else {
          if (inList) { out.push('</ul>'); inList = false; }
          const kv = line.match(/^([^:]{2,40}):\s+(.+)$/);
          if (kv) out.push(`<p class="text-sm leading-relaxed mt-1.5"><strong>${this.escapeBasic(kv[1])}:</strong> ${this.escapeBasic(kv[2])}</p>`);
          else out.push(`<p class="text-sm leading-relaxed mt-1.5">${this.escapeBasic(line)}</p>`);
        }
      }
      if (inList) out.push('</ul>');
      return out.join('\n');
    },

    buildPublicationRecordCardHtml(article, lang) {
      if (!article) return '';
      const pm = article.publication_meta || {};
      const rows = [
        [lang === 'mm' ? 'စာရေးသူ (Author)' : 'Author', article.author || pm.author],
        [lang === 'mm' ? 'စာမူအမျိုးအစား' : 'Article Type', article.article_type || pm.articleType],
        [lang === 'mm' ? 'ဘာသာရပ်နယ်ပယ်' : 'Discipline', article.discipline || pm.discipline],
        [lang === 'mm' ? 'ဘာသာစကား' : 'Language', article.language_label || pm.languageLabel],
        [lang === 'mm' ? 'မူရင်းရက်စွဲ' : 'Manuscript Date', article.date],
        [lang === 'mm' ? 'အခြေအနေ' : 'Publication Status', pm.publicationStatus],
        [lang === 'mm' ? 'ထုတ်ဝေသည့်နေရာ' : 'Publication Venue', article.publication_venue || pm.publicationVenue],
        ['Version', article.pub_version || pm.pubVersion],
        ['Peer Review', article.peer_review_status || pm.peerReviewStatus],
        ['DOI / ISSN', article.doi_issn || pm.doiIssn],
        ['Funding', article.funding || pm.funding],
        [lang === 'mm' ? 'မှတ်တမ်း' : 'History', article.publication_history || pm.history]
      ].filter(([, val]) => String(val || '').trim().length > 0);
      if (!rows.length) return '';
      return `
        <section class="callout-card callout-amber mt-8 mb-4 not-prose" aria-label="Publication Metadata">
          <p class="font-bold text-sm text-charcoal mb-2.5 flex items-center gap-1.5">
            <i class="ri-book-open-line text-vermilion"></i>
            <span>${lang === 'mm' ? 'ထုတ်ဝေမှုနှင့် ပညာရပ်ဆိုင်ရာ မှတ်တမ်း (Publication History / Journal)' : 'Publication History &amp; Academic Record'}</span>
          </p>
          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
            ${rows.map(([k, v]) => `<div><dt class="text-[10px] uppercase tracking-wider text-muted font-semibold">${this.escapeBasic(k)}</dt><dd class="text-charcoal font-medium break-words">${this.escapeBasic(v)}</dd></div>`).join('')}
          </dl>
        </section>`;
    },

    escapeBasic(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // --------------------------------------------------------------------------
    // 5. Interactive Inline Citations Engine
    // --------------------------------------------------------------------------
    initInlineCitations(container, rawCitations) {
      if (!Array.isArray(rawCitations) || rawCitations.length === 0) {
        this.parsedCitations = [];
        return;
      }

      this.parsedCitations = this.parseAllCitations(rawCitations);

      // Hydrate Studio-inserted <a class="studio-inline-cite" data-cite-idx="N"> anchors cleanly
      container.querySelectorAll('a.studio-inline-cite[data-cite-idx]').forEach(anchor => {
        const num = parseInt(anchor.dataset.citeIdx || '0', 10);
        const citeData = this.parsedCitations[num - 1];
        if (!citeData) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inline-citation-badge';
        btn.dataset.citeIdx = String(num);
        btn.dataset.citeTarget = `cite-${num}`;
        btn.setAttribute('aria-label', `Citation [${num}]: ${citeData.author} ${citeData.year}`.trim());
        btn.innerHTML = `${this.escapeBasic(citeData.shortBadge)}<sup class="cite-num-sup">[${num}]</sup>`;
        anchor.replaceWith(btn);
      });

      const citeRegex = /\(([A-Za-z\s.,&'\-–]+?(?:\(\d{4}\))?),\s*(\d{4}(?:,\s*[A-Za-z]+)?)\)|\[(\d{1,3})\]/g;

      // Find eligible text nodes using TreeWalker
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            const tag = parent.tagName.toLowerCase();
            // Don't replace inside code, scripts, buttons, headings, footnotes, or already replaced badges
            if (['script', 'style', 'pre', 'code', 'button', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag) || parent.closest('.inline-citation-badge, .footnote-ref, .studio-footnotes')) {
              return NodeFilter.FILTER_REJECT;
            }
            if (node.nodeValue && citeRegex.test(node.nodeValue)) {
              citeRegex.lastIndex = 0; // reset
              return NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_SKIP;
          }
        }
      );

      const targetNodes = [];
      while (walker.nextNode()) {
        targetNodes.push(walker.currentNode);
      }

      // Process matched text nodes safely
      targetNodes.forEach(textNode => {
        this.replaceTextNodeWithCitations(textNode, citeRegex);
      });

      // Bind global event listeners for badges
      this.bindCitationBadgeEvents(container);
    },

    replaceTextNodeWithCitations(textNode, regex) {
      const text = textNode.nodeValue;
      regex.lastIndex = 0;

      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      let match;

      while ((match = regex.exec(text)) !== null) {
        const start = match.index;
        const end = regex.lastIndex;

        // Append text preceding the citation
        if (start > lastIndex) {
          fragment.appendChild(document.createTextNode(text.substring(lastIndex, start)));
        }

        let matchedIndex = -1;
        if (match[3]) {
          const num = parseInt(match[3], 10);
          if (num >= 1 && num <= this.parsedCitations.length) matchedIndex = num - 1;
        } else {
          const authorStr = match[1];
          const yearStr = match[2];
          matchedIndex = this.findBestCitationMatch(authorStr, yearStr);
        }

        if (matchedIndex !== -1) {
          const citeNum = matchedIndex + 1;
          const citeData = this.parsedCitations[matchedIndex];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'inline-citation-badge';
          btn.dataset.citeIdx = citeNum;
          btn.dataset.citeTarget = `cite-${citeNum}`;
          btn.setAttribute('aria-label', `Citation [${citeNum}]: ${citeData.author || ''} ${citeData.year || ''}`.trim());
          btn.innerHTML = match[3]
            ? `${this.escapeBasic(citeData.shortBadge)}<sup class="cite-num-sup">[${citeNum}]</sup>`
            : `${this.escapeBasic(match[0])}<sup class="cite-num-sup">[${citeNum}]</sup>`;
          fragment.appendChild(btn);
        } else {
          fragment.appendChild(document.createTextNode(match[0]));
        }

        lastIndex = end;
      }

      // Append remaining text
      if (lastIndex < text.length) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
      }

      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(fragment, textNode);
      }
    },

    findBestCitationMatch(authorStr, yearStr) {
      const cleanAuthor = authorStr.toLowerCase()
        .replace(/[&,\-.]/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\(\d{4}\)/g, '')
        .trim();
      const authorKeywords = cleanAuthor.split(' ').filter(w => w.length > 2);
      const yearFirst = (yearStr.match(/\d{4}/) || [''])[0];

      let bestIdx = -1;
      let highestScore = 0;

      this.parsedCitations.forEach((item, idx) => {
        const lowerC = item.raw.toLowerCase();
        let score = 0;
        if (yearFirst && lowerC.includes(yearFirst)) {
          score += 5;
        }
        authorKeywords.forEach(kw => {
          if (lowerC.includes(kw)) score += 3;
        });

        if (score > highestScore && score >= 5) {
          highestScore = score;
          bestIdx = idx;
        }
      });

      return bestIdx;
    },

    parseAllCitations(citations) {
      return citations.map((c, idx) => {
        const cleanRaw = String(c || '').replace(/^\[\d+\]\s*|^\d+\.\s*/, '').replace(/\s+/g, ' ').trim();
        const urlMatch = cleanRaw.match(/https?:\/\/[^\s"'<>]+/i);
        const url = urlMatch ? urlMatch[0].replace(/[.,)>]+$/, '') : '';
        const doiMatch = cleanRaw.match(/\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+\b/i);
        const doi = doiMatch ? doiMatch[0].replace(/[.,)]+$/, '') : '';

        const withoutUrl = cleanRaw.replace(/Retrieved from\s*/i, '').replace(/https?:\/\/[^\s"'<>]+/gi, '').trim();
        const yearMatch = withoutUrl.match(/\((\d{4}[a-z]?|n\.d\.)\)/i);
        const year = yearMatch ? yearMatch[1] : ((withoutUrl.match(/\b(19\d{2}|20\d{2})\b/) || [])[1] || '');

        let author = 'Reference';
        let afterAuthor = withoutUrl;
        if (yearMatch && yearMatch.index > 0) {
          author = withoutUrl.slice(0, yearMatch.index).replace(/[.,\s]+$/, '').trim() || 'Reference';
          afterAuthor = withoutUrl.slice(yearMatch.index + yearMatch[0].length).replace(/^[\s.:,]+/, '');
        } else {
          const dotSplit = withoutUrl.split(/\.\s+/);
          if (dotSplit.length >= 2 && dotSplit[0].length <= 60) {
            author = dotSplit[0].trim();
            afterAuthor = dotSplit.slice(1).join('. ').trim();
          }
        }

        let shortAuthor = author;
        if (/^[A-Za-z\u00C0-\u024F\s.,&'’-]+$/.test(author)) {
          const parts = author.split(/\s*,\s*&?\s*|\s+&\s+/).map(s => s.trim()).filter(Boolean);
          const surnames = parts.filter(p => !/^[A-Z]\.?(?:\s*[A-Z]\.?)*$/.test(p.trim())).map(p => p.replace(/[.,]+$/, ''));
          if (surnames.length === 1) shortAuthor = surnames[0];
          else if (surnames.length === 2) shortAuthor = `${surnames[0]} & ${surnames[1]}`;
          else if (surnames.length > 2) shortAuthor = `${surnames[0]} et al.`;
        } else if (author.length > 24) {
          shortAuthor = author.slice(0, 22).trim() + '…';
        }

        const cleanTail = afterAuthor.replace(/^["“]|["”]$/g, '').trim();
        const periodIdx = cleanTail.search(/\.\s+(?=[A-Z0-9\u1000-\u109F])/);
        const title = (periodIdx > 4 ? cleanTail.slice(0, periodIdx) : cleanTail).replace(/[.\s]+$/, '').trim() || cleanRaw;
        const venue = periodIdx > 4 ? cleanTail.slice(periodIdx + 1).replace(/[.\s]+$/, '').trim() : '';
        const shortBadge = (shortAuthor && shortAuthor !== 'Reference')
          ? (year ? `${shortAuthor}, ${year}` : shortAuthor)
          : `Ref ${idx + 1}`;

        return {
          idx: idx + 1,
          author,
          shortAuthor,
          shortBadge,
          year,
          title,
          venue,
          url: url || (doi ? `https://doi.org/${doi}` : ''),
          raw: cleanRaw
        };
      });
    },

    // --------------------------------------------------------------------------
    // 6. Floating Citation Popover Card Engine
    // --------------------------------------------------------------------------
    initPopoverElement() {
      let popover = document.getElementById('citation-floating-popover');
      if (!popover) {
        popover = document.createElement('div');
        popover.id = 'citation-floating-popover';
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-modal', 'false');
        document.body.appendChild(popover);
      }
      this.popoverEl = popover;

      // Keep popover alive if cursor moves onto it
      popover.addEventListener('mouseenter', () => {
        clearTimeout(this.hidePopoverTimeout);
      });
      popover.addEventListener('mouseleave', () => {
        this.hideCitationPopover();
      });
    },

    bindCitationBadgeEvents(container) {
      const badges = container.querySelectorAll('.inline-citation-badge');
      badges.forEach(badge => {
        const citeIdx = parseInt(badge.dataset.citeIdx, 10);
        const citeData = this.parsedCitations[citeIdx - 1];
        if (!citeData) return;

        badge.addEventListener('mouseenter', () => {
          clearTimeout(this.hidePopoverTimeout);
          this.showCitationPopover(badge, citeData);
        });

        badge.addEventListener('mouseleave', () => {
          this.hidePopoverTimeout = setTimeout(() => {
            this.hideCitationPopover();
          }, 260);
        });

        badge.addEventListener('focus', () => {
          this.showCitationPopover(badge, citeData);
        });

        badge.addEventListener('blur', () => {
          this.hidePopoverTimeout = setTimeout(() => {
            this.hideCitationPopover();
          }, 260);
        });

        badge.addEventListener('click', (e) => {
          e.preventDefault();
          this.showCitationPopover(badge, citeData);
        });
      });
    },

    showCitationPopover(badge, citeData) {
      const popover = this.popoverEl;
      if (!popover) return;

      this.activeBadge = badge;
      const lang = window.I18n ? window.I18n.getLang() : 'mm';

      popover.innerHTML = `
        <div class="citation-popover-header">
          <div class="citation-popover-badge">
            <i class="ri-book-mark-line"></i>
            <span>${(lang === 'mm') ? `ကျမ်းကိုး ရည်ညွှန်းချက် [${citeData.idx}]` : `Academic Citation [${citeData.idx}]`}</span>
          </div>
          <button type="button" class="text-faint hover:text-charcoal p-1 close-popover-btn" title="Close">
            <i class="ri-close-line text-sm"></i>
          </button>
        </div>
        <div class="citation-popover-title">${this.escapeBasic(citeData.title)}</div>
        <div class="citation-popover-author">
          <span class="font-medium text-charcoal">${this.escapeBasic(citeData.author)}</span>${citeData.year ? ` • <span class="text-vermilion font-medium">(${this.escapeBasic(citeData.year)})</span>` : ''}${citeData.venue ? ` · <span class="text-muted">${this.escapeBasic(citeData.venue)}</span>` : ''}
        </div>
        <div class="citation-popover-actions">
          ${citeData.url ? `
            <a href="${citeData.url}" target="_blank" rel="noopener noreferrer" class="citation-popover-btn btn-primary-cite">
              <i class="ri-external-link-line"></i> <span>${(lang === 'mm') ? 'မူရင်းဖွင့်ရန်' : 'Open Source'}</span>
            </a>
          ` : ''}
          <button type="button" class="citation-popover-btn copy-cite-action" data-cite-idx="${citeData.idx}">
            <i class="ri-file-copy-line"></i> <span>${(lang === 'mm') ? 'APA ကူးယူရန်' : 'Copy APA'}</span>
          </button>
          <button type="button" class="citation-popover-btn jump-cite-action" data-cite-idx="${citeData.idx}">
            <i class="ri-arrow-down-line"></i> <span>${(lang === 'mm') ? 'ကျမ်းကိုးစာရင်းသို့' : 'To Bibliography'}</span>
          </button>
        </div>
      `;

      // Position popover
      this.positionPopover(popover, badge);
      popover.classList.add('popover-visible');

      // Bind Popover action buttons
      const closeBtn = popover.querySelector('.close-popover-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => this.hideCitationPopover());
      }

      const copyBtn = popover.querySelector('.copy-cite-action');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(citeData.raw).then(() => {
              copyBtn.innerHTML = `<i class="ri-check-line text-emerald-500"></i> <span>${(lang === 'mm') ? 'ကူးယူပြီးပါပြီ ✓' : 'Copied ✓'}</span>`;
              this.showToast((lang === 'mm') ? 'ကျမ်းကိုးကို ကူးယူပြီးပါပြီ ✓' : 'Citation copied to clipboard ✓');
              setTimeout(() => {
                copyBtn.innerHTML = `<i class="ri-file-copy-line"></i> <span>${(lang === 'mm') ? 'APA ကူးယူရန်' : 'Copy APA'}</span>`;
              }, 2000);
            });
          }
        });
      }

      const jumpBtn = popover.querySelector('.jump-cite-action');
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => {
          this.jumpToCitation(citeData.idx, badge);
          this.hideCitationPopover();
        });
      }
    },

    positionPopover(popover, badge) {
      const rect = badge.getBoundingClientRect();
      const popoverWidth = Math.min(350, Math.max(280, window.innerWidth - 24));
      popover.style.width = `${popoverWidth}px`;

      const scrollY = window.pageYOffset || document.documentElement.scrollTop;
      const scrollX = window.pageXOffset || document.documentElement.scrollLeft;

      let left = rect.left + scrollX + (rect.width / 2) - (popoverWidth / 2);
      const minLeft = scrollX + 12;
      const maxLeft = scrollX + window.innerWidth - popoverWidth - 12;
      left = Math.max(minLeft, Math.min(maxLeft, left));

      const popoverHeight = popover.offsetHeight || 190;
      let top = rect.top + scrollY - popoverHeight - 12;
      let isFlipped = false;

      // Flip below if not enough room on top
      if (rect.top - popoverHeight - 12 < 15) {
        top = rect.bottom + scrollY + 12;
        isFlipped = true;
      }

      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;

      if (isFlipped) {
        popover.classList.add('popover-flipped');
      } else {
        popover.classList.remove('popover-flipped');
      }

      // Point arrow to center of trigger badge
      const triggerCenter = rect.left + scrollX + (rect.width / 2);
      const arrowLeft = Math.max(20, Math.min(popoverWidth - 20, triggerCenter - left));
      popover.style.setProperty('--arrow-left', `${arrowLeft}px`);
    },

    hideCitationPopover() {
      if (this.popoverEl) {
        this.popoverEl.classList.remove('popover-visible');
      }
    },

    initFootnotesAndEndnotes(container) {
      if (!container) return;
      const scrollAndPulse = (targetEl) => {
        if (!targetEl) return;
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.classList.add('citation-highlight-pulse');
        setTimeout(() => targetEl.classList.remove('citation-highlight-pulse'), 2800);
      };
      container.querySelectorAll('.footnote-ref a[href^="#"], .studio-footnotes a[href^="#"]').forEach(link => {
        if (link.dataset.fnBound) return;
        link.dataset.fnBound = '1';
        link.addEventListener('click', (e) => {
          const id = (link.getAttribute('href') || '').slice(1);
          if (!id) return;
          const target = document.getElementById(id);
          if (target) {
            e.preventDefault();
            scrollAndPulse(target);
          }
        });
      });
    },

    jumpToCitation(citeNum, originBadge) {
      this.activeBadge = originBadge;
      const target = document.getElementById(`cite-${citeNum}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('citation-highlight-pulse');
        setTimeout(() => {
          target.classList.remove('citation-highlight-pulse');
        }, 3600);
      }
    },

    // --------------------------------------------------------------------------
    // 7. Bibliography List Renderer & Return-to-Text Button
    // --------------------------------------------------------------------------
    renderCitationsList(rawCitations) {
      const citationsContainer = document.getElementById('article-citations');
      const citationsList = document.getElementById('citations-list');
      if (!citationsContainer || !citationsList) return;

      if (!Array.isArray(rawCitations) || rawCitations.length === 0) {
        citationsContainer.classList.add('hidden');
        return;
      }

      // Always recompute citations from the current article payload
      this.parsedCitations = this.parseAllCitations(rawCitations);

      citationsContainer.classList.remove('hidden');
      const lang = window.I18n ? window.I18n.getLang() : 'mm';

      citationsList.innerHTML = this.parsedCitations.map(item => {
        // Turn any URLs into clickable external links
        let formattedText = item.raw;
        if (item.url) {
          formattedText = formattedText.replace(
            item.url,
            `<a href="${item.url}" target="_blank" rel="noopener noreferrer" class="text-vermilion hover:underline inline-flex items-center gap-1 font-mono text-[11px] break-all max-w-full">${item.url} <i class="ri-external-link-line text-xs"></i></a>`
          );
        }

        return `
          <li id="cite-${item.idx}" class="mb-3.5 text-xs sm:text-sm text-muted font-sans-ui leading-relaxed p-3.5 rounded-xl border border-transparent hover:border-vermilion/30 bg-card/60 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-3 shadow-xs">
            <div class="flex-grow">
              <span class="font-bold text-vermilion mr-1.5 font-mono">[${item.idx}]</span>
              <span>${formattedText}</span>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0 pt-1 sm:pt-0">
              <button type="button" class="cite-copy-btn" data-cite-idx="${item.idx}" title="${(lang === 'mm') ? 'ကိုးကားချက် ကူးယူရန်' : 'Copy APA Citation'}">
                <i class="ri-file-copy-line"></i> <span>${(lang === 'mm') ? 'ကူးယူရန်' : 'Copy'}</span>
              </button>
              <button type="button" class="cite-return-btn" data-return-to="${item.idx}" title="${(lang === 'mm') ? 'မူလစာဖတ်နေရာသို့ ပြန်သွားရန်' : 'Return to reading position'}">
                <i class="ri-arrow-up-line"></i> <span>${(lang === 'mm') ? 'ပြန်သွားရန်' : 'Return'}</span>
              </button>
            </div>
          </li>
        `;
      }).join('');

      // Event handlers for copy and return buttons in bibliography
      citationsList.querySelectorAll('.cite-copy-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.citeIdx, 10);
          const item = this.parsedCitations[idx - 1];
          if (item && navigator.clipboard) {
            navigator.clipboard.writeText(item.raw).then(() => {
              btn.innerHTML = `<i class="ri-check-line text-emerald-500"></i> <span>${(lang === 'mm') ? 'ကူးယူပြီး ✓' : 'Copied ✓'}</span>`;
              this.showToast((lang === 'mm') ? 'ကျမ်းကိုးကို ကူးယူပြီးပါပြီ ✓' : 'Citation copied to clipboard ✓');
              setTimeout(() => {
                btn.innerHTML = `<i class="ri-file-copy-line"></i> <span>${(lang === 'mm') ? 'ကူးယူရန်' : 'Copy'}</span>`;
              }, 2000);
            });
          }
        });
      });

      citationsList.querySelectorAll('.cite-return-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.returnTo, 10);
          // Find matching badge in article body
          let targetBadge = this.activeBadge;
          if (!targetBadge || parseInt(targetBadge.dataset.citeIdx, 10) !== idx) {
            targetBadge = document.querySelector(`.inline-citation-badge[data-cite-idx="${idx}"]`);
          }

          if (targetBadge) {
            targetBadge.scrollIntoView({ behavior: 'smooth', block: 'center' });
            targetBadge.classList.add('citation-highlight-pulse');
            setTimeout(() => {
              targetBadge.classList.remove('citation-highlight-pulse');
            }, 3000);
          }
        });
      });
    },

    // --------------------------------------------------------------------------
    // 8. Dynamic Table of Contents & Active Scrollspy
    // --------------------------------------------------------------------------
    generateTOC(contentContainer) {
      const tocList = document.getElementById('table-of-contents-list');
      const tocWrapper = document.getElementById('table-of-contents');
      if (!tocList || !contentContainer) return;

      const rawHeadings = Array.from(contentContainer.querySelectorAll('h1, h2, h3, h4, h5, h6'));
      const mainTitle = (this.articleData?.title_mm || this.articleData?.title_en || '').trim();
      const headings = rawHeadings.filter((h, idx) => {
        if (h.closest('#article-citations') || h.closest('#related-articles-list') || h.closest('.studio-toc-block')) {
          return false;
        }
        const text = h.textContent.trim();
        if (!text) return false;
        // Skip duplicate title banner at top
        if (idx === 0 && (text === mainTitle || (mainTitle && text.includes(mainTitle.substring(0, 20))))) {
          return false;
        }
        return true;
      });

      if (headings.length < 1) {
        if (tocWrapper) tocWrapper.classList.add('hidden');
        return;
      }

      if (tocWrapper) tocWrapper.classList.remove('hidden');
      tocList.innerHTML = '';

      // Update section count badge if present
      const tocCountBadge = document.getElementById('toc-heading-count');
      if (tocCountBadge) {
        const lang = window.I18n ? window.I18n.getLang() : 'mm';
        tocCountBadge.textContent = lang === 'mm' ? `${headings.length} ပိုင်း` : `${headings.length} sections`;
      }

      // Wire up TOC Collapsible Toggle Button
      const tocToggleBtn = document.getElementById('toc-toggle-btn');
      const tocToggleText = document.getElementById('toc-toggle-text');
      const tocToggleIcon = document.getElementById('toc-toggle-icon');
      if (tocToggleBtn && !tocToggleBtn.dataset.bound) {
        tocToggleBtn.dataset.bound = 'true';
        tocToggleBtn.addEventListener('click', () => {
          const isCollapsed = tocList.classList.toggle('hidden');
          const lang = window.I18n ? window.I18n.getLang() : 'mm';
          if (tocToggleText) {
            tocToggleText.textContent = isCollapsed 
              ? (lang === 'mm' ? 'ပြသရန်' : 'Show') 
              : (lang === 'mm' ? 'ဝှက်ရန်' : 'Hide');
          }
          if (tocToggleIcon) {
            tocToggleIcon.className = isCollapsed ? 'ri-arrow-down-s-line text-sm' : 'ri-arrow-up-s-line text-sm';
          }
        });
      }

      const minLevel = Math.min(...headings.map(h => Number(h.tagName.slice(1))));
      const counters = [0, 0, 0, 0, 0, 0];

      headings.forEach((heading, idx) => {
        const level = Number(heading.tagName.slice(1));
        const rel = Math.max(0, Math.min(5, level - minLevel));
        counters[rel] += 1;
        for (let d = rel + 1; d < counters.length; d++) counters[d] = 0;
        const secNum = counters.slice(0, rel + 1).filter(n => n > 0).join('.');

        const id = heading.id || `section-${idx + 1}`;
        heading.id = id;

        const isSub = rel >= 1;
        const padClasses = ['pt-1.5 pb-0.5 first:pt-0 text-sm font-medium', 'text-xs font-normal pl-4 sm:pl-5 my-0.5', 'text-xs font-normal pl-6 sm:pl-8 my-0.5', 'text-xs font-normal pl-8 sm:pl-10 my-0.5'];
        const li = document.createElement('li');
        li.className = padClasses[Math.min(rel, padClasses.length - 1)];

        const iconClass = isSub 
          ? 'ri-corner-down-right-line text-[11px] text-muted/60' 
          : 'ri-arrow-right-s-line text-xs text-vermilion/70';

        const link = document.createElement('a');
        link.href = `#${id}`;
        link.setAttribute('data-target-id', id);
        link.className = `text-muted hover:text-vermilion transition-all block py-1 border-l-2 border-transparent pl-2.5 flex items-center space-x-1.5 ${isSub ? 'hover:translate-x-0.5' : ''}`;
        link.innerHTML = `
          <i class="${iconClass}"></i>
          <span class="text-[11px] font-mono text-vermilion/80 shrink-0">${secNum}.</span>
          <span class="truncate"></span>
        `;
        link.querySelector('span.truncate').textContent = heading.textContent.trim();
        li.appendChild(link);
        tocList.appendChild(li);
      });

      // Smooth scrolling for TOC links
      tocList.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const targetId = link.getAttribute('data-target-id');
          const targetHeading = document.getElementById(targetId);
          if (targetHeading) {
            const headerOffset = 100;
            const elementPosition = targetHeading.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

            window.scrollTo({
              top: offsetPosition,
              behavior: 'smooth'
            });

            history.pushState(null, null, `#${targetId}`);
          }
        });
      });
    },

    initScrollSpy(contentContainer) {
      const tocLinks = document.querySelectorAll('#table-of-contents-list a[data-target-id]');
      if (tocLinks.length === 0) return;

      const headings = contentContainer.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]');
      if (headings.length === 0) return;

      window.addEventListener('scroll', () => {
        const scrollPosition = window.scrollY + 140;
        let currentSectionId = '';

        headings.forEach(heading => {
          if (heading.offsetTop <= scrollPosition) {
            currentSectionId = heading.id;
          }
        });

        tocLinks.forEach(link => {
          if (link.getAttribute('data-target-id') === currentSectionId) {
            link.classList.add('toc-active');
          } else {
            link.classList.remove('toc-active');
          }
        });

        const stickyBar = document.getElementById('article-sticky-section-bar');
        const stickyLabel = document.getElementById('sticky-section-label');
        const stickyPct = document.getElementById('sticky-section-percent');
        if (stickyBar) {
          const show = window.scrollY > 360 && !document.body.classList.contains('zen-focus-active');
          stickyBar.classList.toggle('is-hidden', !show);
          const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / docH) * 100)));
          if (stickyPct) stickyPct.textContent = `${pct}%`;
          if (stickyLabel) {
            const activeH = currentSectionId ? document.getElementById(currentSectionId) : null;
            const titleFallback = (document.getElementById('article-title')?.textContent || '').trim();
            stickyLabel.textContent = (activeH ? activeH.textContent.replace(/#$/, '').trim() : titleFallback) || 'Reading';
          }
        }
      }, { passive: true });
    },

    // --------------------------------------------------------------------------
    // 9. KaTeX Math Notation Auto-Renderer
    // --------------------------------------------------------------------------
    initKatex(contentContainer) {
      if (window.renderMathInElement) {
        try {
          window.renderMathInElement(contentContainer, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '$', right: '$', display: false },
              { left: '\\(', right: '\\)', display: false },
              { left: '\\[', right: '\\]', display: true }
            ],
            throwOnError: false
          });
        } catch (err) {
          console.warn('KaTeX rendering notice:', err);
        }
      }
    },

    // --------------------------------------------------------------------------
    // 10. URL Hash Jump Handler on Initial Load
    // --------------------------------------------------------------------------
    checkInitialAnchorJump() {
      const hash = window.location.hash;
      if (!hash) return;

      const cleanHash = hash.substring(1);
      const target = document.getElementById(cleanHash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('citation-highlight-pulse');
        setTimeout(() => target.classList.remove('citation-highlight-pulse'), 3000);
      }
    },

    // --------------------------------------------------------------------------
    // 11. Related Articles Recommendation
    // --------------------------------------------------------------------------
    async renderRelatedArticles(currentId) {
      const container = document.getElementById('related-articles-list');
      if (!container) return;

      let all = [];
      if (window.HtetData) {
        try {
          all = await (window.HtetData.getArticlesIndex ? window.HtetData.getArticlesIndex() : window.HtetData.getArticles());
        } catch (e) {
          all = window.HTET_ARTICLES_BACKUP || window.articlesData || [];
        }
      }
      if (!all || all.length === 0) {
        all = window.HTET_ARTICLES_BACKUP || window.articlesData || [];
      }

      const current = all.find(a => a.id === currentId);
      if (!current) return;

      // Use High-Precision Multi-Vector Recommendation Engine if available
      if (window.HtetRecommend && typeof window.HtetRecommend.renderRelatedCards === 'function') {
        window.HtetRecommend.renderRelatedCards('related-articles-list', current, all);
        window.HtetRecommend.setupUpNextDrawer(current, all);
        if (window.HtetUI && typeof window.HtetUI.init3DTiltAndFloatingEffects === 'function') {
          window.HtetUI.init3DTiltAndFloatingEffects();
        }
        return;
      }

      const lang = window.I18n ? window.I18n.getLang() : 'mm';
      const currentCats = current ? (current.categories_en || (current.category_en ? [current.category_en] : [])) : [];
      const currentTags = current ? (current.tags || []) : [];

      const scored = all.filter(a => a.id !== currentId).map(other => {
        let score = 0;
        const otherCats = other.categories_en || (other.category_en ? [other.category_en] : []);
        const otherTags = other.tags || [];

        currentCats.forEach(c => {
          if (otherCats.some(oc => oc.toLowerCase() === c.toLowerCase())) score += 3;
        });
        currentTags.forEach(t => {
          if (otherTags.some(ot => ot.toLowerCase() === t.toLowerCase())) score += 1;
        });
        return { article: other, score };
      });

      scored.sort((a, b) => b.score - a.score);
      const related = scored.slice(0, 2).map(s => s.article);

      if (related.length === 0) {
        container.parentElement.classList.add('hidden');
        return;
      }

      container.innerHTML = related.map(item => {
        const cats = pickLangCats(item, lang);
        const author = pickLang(item, 'author', lang) || (lang === 'mm' ? 'ထက်မြတ်ဧကရီ' : 'Htet Myat Ekri');
        const relTitle = pickLang(item, 'title', lang) || '';
        const relExcerpt = pickLang(item, 'excerpt', lang) || '';
        const relReadTime = pickLang(item, 'read_time', lang) || (lang === 'mm' ? '၁၂ မိနစ် ဖတ်ရှုရန်' : '12 min read');

        return `
          <a href="article.html?id=${item.id}" class="related-article-card glass-3d-card card-3d-interactive group block p-6 rounded-2xl border border-taupe-light hover:border-vermilion transition-all shadow-sm">
            <div class="flex flex-wrap items-center gap-1.5 mb-2 text-xs">
              ${cats.map(c => `
                <span class="px-2 py-0.5 rounded-full bg-cream text-charcoal border border-hairline text-[10px] font-sans-ui flex items-center space-x-1">
                  <i class="ri-folder-2-line text-vermilion"></i>
                  <span>${c}</span>
                </span>
              `).join('')}
              <span class="text-faint">•</span>
              <span class="text-faint text-[10px] font-sans-ui">${relReadTime}</span>
            </div>

            <h4 class="font-serif-editorial text-xl text-charcoal group-hover:text-vermilion font-medium transition-colors mb-2">
              ${relTitle}
            </h4>
            <p class="text-xs text-muted leading-relaxed line-clamp-2 font-sans-ui mb-3">
              ${relExcerpt}
            </p>

            <div class="flex items-center justify-between text-xs text-vermilion font-sans-ui font-medium pt-2 border-t border-hairline">
              <span class="text-faint text-[10px] flex items-center space-x-1">
                <span class="hanko-stamp w-3.5 h-3.5 text-[7px] flex items-center justify-center font-bold">ထက်</span>
                <span>${author}</span>
              </span>
              <span class="flex items-center space-x-0.5 group-hover:translate-x-1 transition-transform">
                <span>${lang === 'mm' ? 'ဖတ်ရှုရန်' : 'Read'}</span>
                <i class="ri-arrow-right-line"></i>
              </span>
            </div>
          </a>
        `;
      }).join('');

      if (window.HtetUI && typeof window.HtetUI.init3DTiltAndFloatingEffects === 'function') {
        window.HtetUI.init3DTiltAndFloatingEffects();
      }
    },

    // --------------------------------------------------------------------------
    // 11.5. Adjacent Articles Navigation (Previous & Next Essays)
    // --------------------------------------------------------------------------
    async renderAdjacentArticles(currentId) {
      const container = document.getElementById('article-prev-next-nav');
      if (!container) return;

      let all = [];
      if (window.HtetData) {
        try {
          all = await (window.HtetData.getArticlesIndex ? window.HtetData.getArticlesIndex() : window.HtetData.getArticles());
        } catch (e) {
          all = window.HTET_ARTICLES_BACKUP || window.articlesData || [];
        }
      }
      if (!all || all.length === 0) {
        all = window.HTET_ARTICLES_BACKUP || window.articlesData || [];
      }

      const lowerCurrent = String(currentId).toLowerCase().trim();
      const currentIndex = all.findIndex(a => 
        (a.id && a.id.toLowerCase() === lowerCurrent) || 
        (a.slug && a.slug.toLowerCase() === lowerCurrent)
      );

      if (currentIndex === -1) {
        container.classList.add('hidden');
        return;
      }

      const prev = currentIndex > 0 ? all[currentIndex - 1] : null;
      const next = currentIndex < all.length - 1 ? all[currentIndex + 1] : null;

      if (!prev && !next) {
        container.classList.add('hidden');
        return;
      }

      container.classList.remove('hidden');
      const lang = window.I18n ? window.I18n.getLang() : 'mm';

      let html = '';
      if (prev) {
        const prevTitle = pickLang(prev, 'title', lang) || '';
        const prevReadTime = pickLang(prev, 'read_time', lang) || (lang === 'mm' ? '၁၂ မိနစ် ဖတ်ရှုရန်' : '12 min read');
        html += `
          <a href="article.html?id=${prev.slug || prev.id}" class="adjacent-article-card glass-3d-card card-3d-interactive group p-5 rounded-2xl border border-taupe-light hover:border-vermilion transition-all flex flex-col justify-between shadow-sm">
            <span class="text-[11px] font-sans-ui text-faint flex items-center space-x-1.5 mb-2">
              <i class="ri-arrow-left-line text-vermilion text-sm group-hover:-translate-x-0.5 transition-transform"></i>
              <span>${lang === 'mm' ? 'ရှေ့ဆောင်းပါး' : 'Previous Essay'}</span>
            </span>
            <h4 class="font-serif-editorial text-lg font-medium text-charcoal group-hover:text-vermilion transition-colors line-clamp-2 leading-snug">
              ${prevTitle}
            </h4>
            <span class="text-[11px] text-muted font-sans-ui mt-3 flex items-center space-x-1">
              <i class="ri-time-line text-vermilion text-xs"></i>
              <span>${prevReadTime}</span>
            </span>
          </a>
        `;
      } else {
        html += `<div class="hidden sm:block"></div>`;
      }

      if (next) {
        const nextTitle = pickLang(next, 'title', lang) || '';
        const nextReadTime = pickLang(next, 'read_time', lang) || (lang === 'mm' ? '၁၂ မိနစ် ဖတ်ရှုရန်' : '12 min read');
        html += `
          <a href="article.html?id=${next.slug || next.id}" class="adjacent-article-card glass-3d-card card-3d-interactive group p-5 rounded-2xl border border-taupe-light hover:border-vermilion transition-all flex flex-col justify-between items-end text-right shadow-sm">
            <span class="text-[11px] font-sans-ui text-faint flex items-center space-x-1.5 mb-2">
              <span>${lang === 'mm' ? 'နောက်ဆောင်းပါး' : 'Next Essay'}</span>
              <i class="ri-arrow-right-line text-vermilion text-sm group-hover:translate-x-0.5 transition-transform"></i>
            </span>
            <h4 class="font-serif-editorial text-lg font-medium text-charcoal group-hover:text-vermilion transition-colors line-clamp-2 leading-snug">
              ${nextTitle}
            </h4>
            <span class="text-[11px] text-muted font-sans-ui mt-3 flex items-center space-x-1">
              <i class="ri-time-line text-vermilion text-xs"></i>
              <span>${nextReadTime}</span>
            </span>
          </a>
        `;
      }

      container.innerHTML = html;

      if (window.HtetUI && typeof window.HtetUI.init3DTiltAndFloatingEffects === 'function') {
        window.HtetUI.init3DTiltAndFloatingEffects();
      }
    },

    // --------------------------------------------------------------------------
    // 11.6. Floating Reading Companion & Combined Icon Navigation Hub
    // --------------------------------------------------------------------------
    initFloatingCompanion() {
      const topBtn = document.getElementById('article-scroll-top-btn') || document.getElementById('back-to-top-progress-btn');
      if (topBtn) {
        topBtn.addEventListener('click', (e) => {
          if (e.target.closest('#article-scroll-bottom-btn') || e.target.closest('#article-scroll-menu-btn')) return;
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }

      const bottomBtn = document.getElementById('article-scroll-bottom-btn');
      if (bottomBtn) {
        bottomBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const maxScroll = Math.max(
            document.body.scrollHeight,
            document.documentElement.scrollHeight
          ) - window.innerHeight;
          window.scrollTo({ top: maxScroll, behavior: 'smooth' });
        });
      }

      const progressBadge = document.getElementById('article-scroll-progress-badge');
      if (progressBadge) {
        progressBadge.addEventListener('click', (e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }

      const floatingZenBtn = document.getElementById('floating-zen-btn');
      const articleZenBtn = document.getElementById('article-zen-focus-btn');
      if (floatingZenBtn && articleZenBtn) {
        floatingZenBtn.addEventListener('click', (e) => {
          e.preventDefault();
          articleZenBtn.click();
        });
      }

      // 3-dots Menu Button & Flyout Navigation Hub
      const menuBtn = document.getElementById('article-scroll-menu-btn');
      const flyout = document.getElementById('article-scroll-flyout');
      const companion = document.getElementById('floating-reading-companion');
      const hideBtn = document.getElementById('article-scroll-hide-btn');

      function getOrCreateArticleRestoreBtn() {
        let restoreBtn = document.getElementById('article-scroll-restore-btn');
        if (!restoreBtn) {
          restoreBtn = document.createElement('button');
          restoreBtn.id = 'article-scroll-restore-btn';
          restoreBtn.className = 'fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 w-9 h-9 rounded-full bg-card/90 dark:bg-stone-900/90 border border-hairline/80 shadow-lg flex items-center justify-center text-muted opacity-75 hover:opacity-100 hover:text-vermilion hover:scale-110 active:scale-95 transition-all text-sm cursor-pointer glass-3d-pill no-print';
          restoreBtn.title = 'ဖတ်ရှုမှု ကိရိယာများ ဖွင့်ရန် (Open Reading Hub)';
          restoreBtn.setAttribute('aria-label', 'Open Reading Hub');
          restoreBtn.innerHTML = '<i class="ri-compass-3-line text-sm"></i>';
          document.body.appendChild(restoreBtn);

          restoreBtn.addEventListener('click', () => {
            restoreBtn.classList.add('hidden');
            if (companion) {
              companion.classList.remove('all-in-one-dismissed');
              companion.style.display = 'flex';
            }
          });
        }
        return restoreBtn;
      }

      // Always keep the expanded Reading Companion Hub hidden by default everywhere; show only on click
      if (companion) {
        companion.classList.add('all-in-one-dismissed');
        companion.style.display = 'none';
        const restoreBtn = getOrCreateArticleRestoreBtn();
        restoreBtn.classList.remove('hidden');
      }

      if (hideBtn && companion) {
        hideBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          companion.classList.add('all-in-one-dismissed');
          companion.style.display = 'none';
          if (flyout) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
          const restoreBtn = getOrCreateArticleRestoreBtn();
          restoreBtn.classList.remove('hidden');
        });
      }

      if (menuBtn && flyout) {
        menuBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          flyout.classList.toggle('hidden');
          flyout.classList.toggle('is-open');
        });

        document.addEventListener('click', (e) => {
          if (companion && !companion.contains(e.target)) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
        });
      }

      // Flyout Zen Mode Action
      const flyoutZen = document.getElementById('article-flyout-zen-btn');
      if (flyoutZen) {
        flyoutZen.addEventListener('click', () => {
          if (flyout) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
          const articleZenBtn = document.getElementById('article-zen-focus-btn');
          if (articleZenBtn) articleZenBtn.click();
        });
      }

      // Flyout Language Toggle Action
      const flyoutLang = document.getElementById('article-flyout-lang-btn');
      if (flyoutLang) {
        flyoutLang.addEventListener('click', () => {
          if (flyout) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
          const langToggleBtn = document.getElementById('article-lang-toggle-btn');
          if (langToggleBtn) langToggleBtn.click();
        });
      }

      // Flyout Search Action
      const flyoutSearch = document.getElementById('article-flyout-search-btn');
      if (flyoutSearch) {
        flyoutSearch.addEventListener('click', () => {
          if (flyout) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
          const trigger = document.getElementById('spotlight-search-trigger');
          if (trigger) trigger.click();
        });
      }

      // Flyout Bookmark Action
      const flyoutBookmark = document.getElementById('article-flyout-bookmark-btn');
      if (flyoutBookmark) {
        flyoutBookmark.addEventListener('click', () => {
          if (this.articleData && window.HtetUI && window.HtetUI.BookmarkSystem) {
            window.HtetUI.BookmarkSystem.toggle(this.articleData.id);
            this.updateBookmarkButtonState();
          }
        });
      }

      // Flyout Reading List Drawer Action
      const flyoutReadingList = document.getElementById('article-flyout-readinglist-btn');
      if (flyoutReadingList) {
        flyoutReadingList.addEventListener('click', () => {
          if (flyout) {
            flyout.classList.add('hidden');
            flyout.classList.remove('is-open');
          }
          const trigger = document.getElementById('reading-list-trigger');
          if (trigger) trigger.click();
        });
      }

      // Flyout Theme Switcher Action
      const flyoutTheme = document.getElementById('article-flyout-theme-btn');
      if (flyoutTheme) {
        flyoutTheme.addEventListener('click', () => {
          if (window.Theme && window.Theme.openThemeModal) {
            window.Theme.openThemeModal();
          } else if (window.Theme && window.Theme.cycleTheme) {
            window.Theme.cycleTheme();
          }
        });
      }

      // Flyout Share Action
      const flyoutShare = document.getElementById('article-flyout-share-btn');
      if (flyoutShare) {
        flyoutShare.addEventListener('click', () => {
          if (window.HtetShare) {
            window.HtetShare.shareNative();
          } else if (navigator.share && this.articleData) {
            const cleanUrl = 'https://htetofficial.github.io/article.html?id=' + encodeURIComponent(this.articleData.id || this.articleData.slug);
            navigator.share({
              title: this.articleData.title_mm || this.articleData.title_en,
              url: cleanUrl
            }).catch(() => {});
          } else {
            const cleanUrl = 'https://htetofficial.github.io/article.html?id=' + encodeURIComponent(this.articleData ? (this.articleData.id || this.articleData.slug) : '');
            navigator.clipboard.writeText(cleanUrl);
            if (window.HtetUI && window.HtetUI.showToast) {
              window.HtetUI.showToast('စာမူ လင့်ခ်ကို ကူးယူပြီးပါပြီ။');
            }
          }
        });
      }
    },

    // --------------------------------------------------------------------------
    // 11.7. Article Header Bookmark Button System
    // --------------------------------------------------------------------------
    initHeaderBookmarkButton() {
      const btn = document.getElementById('article-header-bookmark-btn');
      if (!btn || !this.articleData) return;

      this.updateBookmarkButtonState();

      if (!btn.dataset.bound) {
        btn.dataset.bound = 'true';
        btn.addEventListener('click', () => {
          if (window.HtetUI && window.HtetUI.BookmarkSystem) {
            window.HtetUI.BookmarkSystem.toggle(this.articleData.id);
            this.updateBookmarkButtonState();
          }
        });
      }
    },

    updateBookmarkButtonState() {
      if (!this.articleData) return;
      const isSaved = window.HtetUI && window.HtetUI.BookmarkSystem 
        ? window.HtetUI.BookmarkSystem.isBookmarked(this.articleData.id) 
        : false;

      // Header button
      const btn = document.getElementById('article-header-bookmark-btn');
      const lang = window.I18n ? window.I18n.getLang() : 'mm';

      if (btn) {
        if (isSaved) {
          btn.innerHTML = `<i class="ri-bookmark-fill text-vermilion"></i> <span id="article-header-bookmark-text" class="text-xs text-vermilion font-semibold">${lang === 'mm' ? 'သိမ်းဆည်းပြီး' : 'Saved'}</span>`;
          btn.classList.add('border-vermilion/50', 'bg-vermilion/10');
        } else {
          btn.innerHTML = `<i class="ri-bookmark-line text-vermilion"></i> <span id="article-header-bookmark-text" class="text-xs">${lang === 'mm' ? 'မှတ်ထားရန်' : 'Bookmark'}</span>`;
          btn.classList.remove('border-vermilion/50', 'bg-vermilion/10');
        }
      }

      // Flyout button label and icon
      const flyoutText = document.getElementById('article-flyout-bookmark-text');
      if (flyoutText) {
        flyoutText.textContent = isSaved 
          ? (lang === 'mm' ? 'သိမ်းဆည်းပြီး ✓' : 'Bookmarked ✓') 
          : (lang === 'mm' ? 'ဤစာမူ သိမ်းရန်' : 'Bookmark Essay');
      }
      const flyoutIcon = document.getElementById('article-flyout-bookmark-icon');
      if (flyoutIcon) {
        flyoutIcon.className = isSaved 
          ? 'ri-bookmark-fill text-vermilion text-sm' 
          : 'ri-bookmark-line text-vermilion text-sm';
      }
    },

    // --------------------------------------------------------------------------
    // 12. Toast Feedback System
    // --------------------------------------------------------------------------
    showToast(message) {
      let toast = document.getElementById('reader-floating-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'reader-floating-toast';
        toast.className = 'fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-charcoal text-ivory text-xs font-sans-ui shadow-2xl flex items-center space-x-2 transition-all transform translate-y-12 opacity-0 pointer-events-none';
        document.body.appendChild(toast);
      }

      toast.innerHTML = `<i class="ri-check-line text-emerald-400 text-sm"></i> <span>${message}</span>`;
      toast.classList.remove('translate-y-12', 'opacity-0');
      toast.classList.add('translate-y-0', 'opacity-100');

      setTimeout(() => {
        toast.classList.remove('translate-y-0', 'opacity-100');
        toast.classList.add('translate-y-12', 'opacity-0');
      }, 2600);
    },

    // --------------------------------------------------------------------------
    // 13. Keyboard Shortcuts & 404
    // --------------------------------------------------------------------------
    initKeyboardShortcuts() {
      window.addEventListener('keydown', (e) => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

        if (e.key === 'Escape') {
          this.hideCitationPopover();
        } else if (e.key === 't' || e.key === 'T') {
          if (window.Theme) window.Theme.cycleTheme();
        } else if (e.key === 'l' || e.key === 'L') {
          if (window.I18n) {
            const current = window.I18n.getLang();
            window.I18n.setLang(current === 'mm' ? 'en' : 'mm');
          }
        } else if (e.key === '+' || e.key === '=') {
          if (this.fontSize < 26) {
            this.fontSize += 1.5;
            this.saveFontSize();
          }
        } else if (e.key === '-' || e.key === '_') {
          if (this.fontSize > 15) {
            this.fontSize -= 1.5;
            this.saveFontSize();
          }
        }
      });
    },

    // --------------------------------------------------------------------------
    // 10. Article Download & Export Engine
    // --------------------------------------------------------------------------
    initDownloadMenu() {
      const trigger = document.getElementById('article-download-trigger');
      const dropdown = document.getElementById('article-download-dropdown');
      const mobileBtn = document.getElementById('mobile-download-btn');
      const btnPdf = document.getElementById('download-action-pdf');
      const btnMd = document.getElementById('download-action-md');
      const btnTxt = document.getElementById('download-action-txt');
      const btnBib = document.getElementById('download-action-bib');
      const btnRis = document.getElementById('download-action-ris');
      const btnEpub = document.getElementById('download-action-epub');
      const dossierBib = document.getElementById('dossier-bib-btn');
      const dossierRis = document.getElementById('dossier-ris-btn');
      const dossierEpub = document.getElementById('dossier-epub-btn');
      const lowDataBtn = document.getElementById('article-lowdata-btn');

      if (trigger && dropdown) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          dropdown.classList.toggle('hidden');
        });

        document.addEventListener('click', () => {
          dropdown.classList.add('hidden');
        });
      }

      if (mobileBtn) {
        mobileBtn.addEventListener('click', (e) => {
          e.preventDefault();
          this.triggerDownload('pdf');
        });
      }

      if (btnPdf) {
        btnPdf.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('pdf');
        });
      }

      if (btnMd) {
        btnMd.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('md');
        });
      }

      if (btnTxt) {
        btnTxt.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('txt');
        });
      }

      if (btnBib) {
        btnBib.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('bib');
        });
      }
      if (btnRis) {
        btnRis.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('ris');
        });
      }
      if (btnEpub) {
        btnEpub.addEventListener('click', (e) => {
          e.preventDefault();
          if (dropdown) dropdown.classList.add('hidden');
          this.triggerDownload('epub');
        });
      }
      if (dossierBib) {
        dossierBib.addEventListener('click', (e) => {
          e.preventDefault();
          this.triggerDownload('bib');
        });
      }
      if (dossierRis) {
        dossierRis.addEventListener('click', (e) => {
          e.preventDefault();
          this.triggerDownload('ris');
        });
      }
      if (dossierEpub) {
        dossierEpub.addEventListener('click', (e) => {
          e.preventDefault();
          this.triggerDownload('epub');
        });
      }
      if (lowDataBtn && !lowDataBtn.dataset.bound) {
        lowDataBtn.dataset.bound = '1';
        lowDataBtn.addEventListener('click', () => {
          if (!window.HtetData?.isLowDataMode) return;
          const next = !window.HtetData.isLowDataMode();
          window.HtetData.setLowDataMode(next);
          lowDataBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
          lowDataBtn.classList.toggle('border-emerald-500', next);
          lowDataBtn.classList.toggle('text-emerald-700', next);
          if (window.HtetUI) {
            window.HtetUI.showToast(next ? 'Low-Data / Text-Only Mode ဖွင့်လိုက်ပါပြီ' : 'Low-Data Mode ပိတ်လိုက်ပါပြီ');
          }
        });
      }
    },

    triggerDownload(type) {
      if (!this.articleData) return;
      const article = this.articleData;
      const lang = window.I18n ? window.I18n.getLang() : 'mm';
      const title = pickLang(article, 'title', lang);
      const content = pickLang(article, 'content', lang);

      if (type === 'pdf') {
        if (article.pdf_file) {
          const link = document.createElement('a');
          link.href = article.pdf_file;
          link.download = article.pdf_file.split('/').pop();
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          if (window.HtetUI) window.HtetUI.showToast(lang === 'mm' ? 'မူရင်း PDF စာတမ်း ဒေါင်းလုဒ် ရယူပြီးပါပြီ' : 'Official PDF downloaded');
        } else {
          window.print();
        }
      } else if (type === 'md') {
        const filename = `${article.id}.md`;
        const link = document.createElement('a');
        link.href = `downloads/${filename}`;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (window.HtetUI) window.HtetUI.showToast('Markdown (.md) စာတမ်း ဒေါင်းလုဒ် ရယူပြီးပါပြီ');
      } else if (type === 'txt') {
        const textContent = content.replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
        const header = `${title}\n${'='.repeat(Math.min(title.length, 60))}\nစာရေးသူ: ထက်မြတ်ဧကရီ (Htet Myat Ekri)\nရက်စွဲ: ${article.date}\nကဏ္ဍ: ${article.category_mm}\n\n`;
        const blob = new Blob([header + textContent], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${article.id}.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        if (window.HtetUI) window.HtetUI.showToast('Plain Text (.txt) စာတမ်း ဒေါင်းလုဒ် ရယူပြီးပါပြီ');
      } else if (type === 'bib') {
        const safeId = article.id.replace(/-/g, '_');
        const bib = `@article{htet_${safeId},
  author  = {Htet Myat Ekri},
  title   = {{${article.title_en || article.title_mm}}},
  journal = {${article.publication_venue || 'Htet Official Autonomous Monograph Series'}},
  year    = {${String(article.date || '2026').split('-')[0]}},
  ${article.doi ? `doi     = {${article.doi}},\n  ` : ''}url     = {https://htet.uk/article.html?id=${encodeURIComponent(article.id)}}
}`;
        const blob = new Blob([bib], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${article.id}.bib`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        if (window.HtetUI) window.HtetUI.showToast('BibTeX (.bib) ကိုးကားချက် ဒေါင်းလုဒ် ရယူပြီးပါပြီ');
      } else if (type === 'ris') {
        const bcp = { mm: 'my', en: 'en', zh: 'zh', th: 'th', ja: 'ja' }[lang] || 'en';
        const abs = (pickLang(article, 'excerpt', lang) || '').replace(/<[^>]*>/g, '').replace(/[\r\n]+/g, ' ').trim();
        const year = String(article.date || '2026').slice(0, 4);
        const lines = [
          `TY  - ${article.isResearch ? 'JOUR' : 'ELEC'}`,
          `TI  - ${title || article.title_en || article.title_mm}`,
          `AU  - Ekri, Htet Myat`,
          `PY  - ${year}`,
          article.date ? `DA  - ${String(article.date).slice(0, 10).replace(/-/g, '/')}` : '',
          `JO  - ${article.publication_venue || 'Htet Official Digital Archive (htet.uk)'}`,
          `LA  - ${bcp}`,
          abs ? `AB  - ${abs}` : '',
          ...(Array.isArray(article.tags) ? article.tags.slice(0, 8).map(t => `KW  - ${t}`) : []),
          article.doi ? `DO  - ${article.doi}` : '',
          `UR  - https://htet.uk/article.html?id=${encodeURIComponent(article.id)}`,
          `N1  - ORCID: https://orcid.org/${article.orcid || '0009-0004-7908-2949'} | License: ${article.license || 'CC BY-NC-SA 4.0'}`,
          `ER  - `
        ].filter(Boolean).join('\n') + '\n';
        const blob = new Blob([lines], { type: 'application/x-research-info-systems;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${article.id}.ris`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        if (window.HtetUI) window.HtetUI.showToast('RIS (.ris — Zotero/Mendeley) ကိုးကားချက် ဒေါင်းလုဒ် ရယူပြီးပါပြီ');
      } else if (type === 'epub') {
        const effLang = this.overrideLang || lang || 'mm';
        if (window.HtetEpub && typeof window.HtetEpub.downloadArticleEpub === 'function') {
          window.HtetEpub.downloadArticleEpub(article, effLang);
          if (window.HtetUI) {
            window.HtetUI.showToast(lang === 'mm' ? '📚 EPUB E-Book (.epub) ဖိုင် ဒေါင်းလုဒ် ရယူပြီးပါပြီ' : '📚 EPUB E-Book (.epub) downloaded');
          }
        }
      }
    },


    // --------------------------------------------------------------------------
    // 9. Scientific & Disaster Interactive Widgets Engine
    // --------------------------------------------------------------------------
    initInteractiveWidgets(container, articleId) {
      if (!container) return;
      const lang = window.I18n ? window.I18n.getLang() : 'mm';

      if (articleId === 'early-puberty-scientific-feminist-analysis') {
        this.initEarlyPubertyCharts(container, lang);
      } else if (articleId === 'myanmar-earthquake-special-article-2025') {
        this.initEarthquakeWidgets(container, lang);
      } else if (articleId === 'cisgender-privilege-easy-mode') {
        this.initCisgenderGallery(container, lang);
      }
    },

    initEarlyPubertyCharts(container, lang) {
      const isMM = lang === 'mm';

      // 1. Secular Trend Chart (Line Chart)
      const trendCanvas = document.getElementById('puberty-secular-trend-chart');
      if (trendCanvas && typeof Chart !== 'undefined') {
        if (this.activeCharts['puberty-trend']) {
          this.activeCharts['puberty-trend'].destroy();
        }

        const labels = isMM
          ? ['၁၈၄၀ (စက်မှုခေတ်ဦး)', '၁၈၈၀', '၁၉၂၀', '၁၉၅၀ (စစ်ပြီးခေတ်)', '၁၉၈၀', '၂၀၀၀ (ပလတ်စတစ်)', '၂၀၂၅ (လက်ရှိ)', 'Precocious (စောစီးမှု)']
          : ['1840 (Early Ind.)', '1880', '1920', '1950 (Post-war)', '1980', '2000 (Plastics Era)', '2025 (Present)', 'Precocious Onset'];
        const values = [17.0, 16.0, 14.8, 13.6, 12.8, 12.5, 12.2, 8.5];

        this.activeCharts['puberty-trend'] = new Chart(trendCanvas, {
          type: 'line',
          data: {
            labels: labels,
            datasets: [{
              label: isMM ? 'ရာသီစတင်ပေါ်ပေါက်သည့် ပျမ်းမျှအသက် (နှစ်)' : 'Average Age at Menarche (Years)',
              data: values,
              borderColor: '#e11d48',
              backgroundColor: 'rgba(225, 29, 72, 0.1)',
              borderWidth: 3,
              fill: true,
              tension: 0.35,
              pointBackgroundColor: '#e11d48',
              pointBorderColor: '#ffffff',
              pointBorderWidth: 2,
              pointRadius: 6,
              pointHoverRadius: 9
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                display: true,
                position: 'top',
                labels: { font: { family: 'Pyidaungsu, sans-serif', size: 12 } }
              },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                titleFont: { family: 'Pyidaungsu, sans-serif' },
                bodyFont: { family: 'Pyidaungsu, sans-serif' },
                callbacks: {
                  label: function(ctx) {
                    return (isMM ? 'ပျမ်းမျှအသက်: ' : 'Average Age: ') + ctx.parsed.y + (isMM ? ' နှစ်' : ' years');
                  }
                }
              }
            },
            scales: {
              y: {
                min: 7,
                max: 18,
                title: {
                  display: true,
                  text: isMM ? 'အသက် (နှစ်)' : 'Age (Years)',
                  font: { family: 'Pyidaungsu, sans-serif', size: 12 }
                },
                grid: { color: 'rgba(0,0,0,0.05)' }
              },
              x: {
                title: {
                  display: true,
                  text: isMM ? 'သမိုင်းခေတ်ကာလများ (Historical Timeline)' : 'Historical Timeline',
                  font: { family: 'Pyidaungsu, sans-serif', size: 12 }
                },
                grid: { display: false }
              }
            }
          }
        });
      }

      // 2. EDCs Sources Chart (Doughnut Chart)
      const edcCanvas = document.getElementById('puberty-edc-sources-chart');
      if (edcCanvas && typeof Chart !== 'undefined') {
        if (this.activeCharts['puberty-edc']) {
          this.activeCharts['puberty-edc'].destroy();
        }

        const edcLabels = isMM
          ? ['BPA/BPS (ပလတ်စတစ်ဗူးနှင့် အစွပ်များ)', 'Phthalates/Parabens (အလှကုန်/ရေမွှေး)', 'PFAS (အမြန်စာထုပ်ပိုးနှင့် ရေ)', 'Pesticides (ပိုးသတ်ဆေးကြွင်း)']
          : ['BPA/BPS (Plastics/Resin Liners)', 'Phthalates/Parabens (Cosmetics/Fragrance)', 'PFAS (Fast Food Packaging & Water)', 'Pesticides (Agricultural Runoff)'];

        this.activeCharts['puberty-edc'] = new Chart(edcCanvas, {
          type: 'doughnut',
          data: {
            labels: edcLabels,
            datasets: [{
              data: [35, 25, 20, 20],
              backgroundColor: ['#e11d48', '#f43f5e', '#fb7185', '#fda4af'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: {
                  boxWidth: 12,
                  font: { family: 'Pyidaungsu, sans-serif', size: 11 },
                  padding: 12
                }
              },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                titleFont: { family: 'Pyidaungsu, sans-serif' },
                bodyFont: { family: 'Pyidaungsu, sans-serif' },
                callbacks: {
                  label: function(ctx) {
                    return ctx.label + ': ' + ctx.parsed + '%';
                  }
                }
              }
            }
          }
        });
      }
    },

    initEarthquakeWidgets(container, lang) {
      const isMM = lang === 'mm';

      // 1. Leaflet Interactive Seismic Map
      const mapContainer = document.getElementById('earthquake-leaflet-map');
      if (mapContainer && typeof L !== 'undefined') {
        if (this.earthquakeMap) {
          try { this.earthquakeMap.remove(); } catch(e) {}
          this.earthquakeMap = null;
        }

        const map = L.map('earthquake-leaflet-map', {
          center: [21.98, 95.95],
          zoom: 7,
          scrollWheelZoom: false
        });
        this.earthquakeMap = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Seismology: USGS & Htet Research',
          maxZoom: 18
        }).addTo(map);

        // Sagaing Fault Polyline
        const sagaingFaultCoords = [
          [25.8, 96.3], [24.8, 96.15], [23.5, 96.0], [22.4, 95.96],
          [21.98, 95.95], [21.5, 96.02], [20.5, 96.12], [19.75, 96.2],
          [18.5, 96.35], [17.3, 96.48], [15.8, 96.8]
        ];
        L.polyline(sagaingFaultCoords, {
          color: '#dc2626',
          weight: 4,
          dashArray: '8, 6',
          opacity: 0.9
        }).addTo(map).bindPopup(isMM
          ? '<b>စစ်ကိုင်းပြတ်ရွေ့ကြောကြီး (Active Sagaing Fault)</b><br>အရှည် ၁,၂၀၀ ကီလိုမီတာရှိသော အဓိက လှုပ်ရှားပြတ်ရွေ့ကြောကြီး။'
          : '<b>Active Sagaing Fault</b><br>1,200 km continental transform strike-slip fault.');

        // Isoseismal Zones
        L.circle([21.98, 95.95], { radius: 45000, color: '#dc2626', fillColor: '#ef4444', fillOpacity: 0.25, weight: 2 }).addTo(map)
          .bindPopup(isMM ? '<b>MMI IX (အလွန်ပြင်းထန် - ပျက်စီးမှုကြီးမား)</b><br>စစ်ကိုင်း၊ အင်းဝ၊ အမရပူရ၊ မန္တလေးမြို့' : '<b>MMI IX (Violent Shaking)</b><br>Sagaing, Inwa, Amarapura, Mandalay');
        L.circle([21.98, 95.95], { radius: 100000, color: '#ea580c', fillColor: '#f97316', fillOpacity: 0.15, weight: 1.5 }).addTo(map)
          .bindPopup(isMM ? '<b>MMI VIII (အလွန်အားပြင်း)</b><br>ကျောက်ဆည်၊ မြင်းခြံ၊ ရွှေဘို' : '<b>MMI VIII (Severe Shaking)</b><br>Kyaukse, Myingyan, Shwebo');
        L.circle([21.98, 95.95], { radius: 220000, color: '#d97706', fillColor: '#fbbf24', fillOpacity: 0.1, weight: 1 }).addTo(map)
          .bindPopup(isMM ? '<b>MMI VII (အားပြင်းလှုပ်ခတ်)</b><br>မိတ္ထီလာ၊ ပျဉ်းမနား၊ နေပြည်တော်' : '<b>MMI VII (Very Strong)</b><br>Meiktila, Pyinmana, Naypyitaw');
        L.circle([21.98, 95.95], { radius: 500000, color: '#eab308', fillColor: '#fef08a', fillOpacity: 0.05, weight: 1 }).addTo(map)
          .bindPopup(isMM ? '<b>MMI V (အသင့်အတင့်)</b><br>ရန်ကုန်၊ တောင်ကြီး၊ မော်လမြိုင်' : '<b>MMI V (Moderate)</b><br>Yangon, Taunggyi, Mawlamyine');

        // Epicenter Marker
        const epicenterMarker = L.circleMarker([21.98, 95.95], {
          radius: 12,
          color: '#7f1d1d',
          fillColor: '#dc2626',
          fillOpacity: 0.95,
          weight: 3
        }).addTo(map);
        epicenterMarker.bindPopup(isMM
          ? '<b>၂၀၂၅ မတ် ၂၈ ငလျင်ဗဟိုချက် (Epicenter)</b><br><b>ပမာဏ:</b> Mw 7.7<br><b>အနက်:</b> ၁၀ ကီလိုမီတာ<br><b>တည်နေရာ:</b> စစ်ကိုင်းမြို့၏ အနောက်မြောက်ဘက် ၁၆ ကီလိုမီတာ<br><b>အချိန်:</b> ၁၂:၅၀:၅၄ MMT (06:20:54 UTC)'
          : '<b>March 28, 2025 Epicenter</b><br><b>Magnitude:</b> Mw 7.7<br><b>Depth:</b> 10 km<br><b>Location:</b> 16 km NNW of Sagaing<br><b>Origin Time:</b> 12:50:54 MMT (06:20:54 UTC)').openPopup();

        // Landmark Markers
        const avaBridge = L.marker([21.875, 95.985]).addTo(map);
        avaBridge.bindPopup(isMM
          ? '<b>သမိုင်းဝင် အင်းဝတံတားကြီး (စစ်ကိုင်းတံတား)</b><br>၁၉၃၄ တည်ဆောက်ခဲ့သော ဗြိတိသျှခေတ် သံပေါင်တံတားကြီး ဧရာဝတီမြစ်ထဲသို့ လုံးဝပြိုကျပျက်စီးခဲ့သည့် နေရာ။'
          : '<b>Historic Ava Bridge (Inwa Bridge)</b><br>1934 British steel truss landmark collapsed completely into Irrawaddy River.');

        const mandalayPalace = L.marker([21.99, 96.085]).addTo(map);
        mandalayPalace.bindPopup(isMM
          ? '<b>မန္တလေး နန်းမြို့ရိုးနှင့် အဆောက်အအုံများ</b><br>ရှေးဟောင်းနန်းမြို့ရိုး အပိုင်းအစများ ပြိုကျပျက်စီးခြင်း။'
          : '<b>Mandalay Royal Palace Walls</b><br>Historic masonry fissures and wall segment collapse.');

        const naypyitaw = L.marker([19.75, 96.1]).addTo(map);
        naypyitaw.bindPopup(isMM
          ? '<b>နေပြည်တော် ဝန်ကြီးဌာနများဇုန်</b><br>အဝေးပြေးလမ်းမကြီးများ အက်ကွဲဟက်တက်ကွဲခြင်းနှင့် အဆောက်အအုံမျက်နှာကြက်များ ပြိုကျခြင်း။'
          : '<b>Naypyitaw Capital Zone</b><br>Buckled highways and ministry ceiling collapses.');

        const bangkok = L.marker([13.75, 100.5]).addTo(map);
        bangkok.bindPopup(isMM
          ? '<b>ဘန်ကောက်မြို့ (ထိုင်းနိုင်ငံ)</b><br>ကောင်းကင်ဘုံတိုက်မြင့်များ ပြင်းထန်စွာ လှုပ်ခါပြီး စစ်တုစတ်ဆောက်လုပ်ရေး အဆောက်အအုံ ပြိုကျခဲ့သည်။'
          : '<b>Bangkok (Thailand)</b><br>High-rise swaying; Chatuchak building collapse.');

        setTimeout(() => { map.invalidateSize(); }, 400);
      }

      // 2. Wave Speed Chart
      const waveCanvas = document.getElementById('earthquake-wave-speed-chart');
      if (waveCanvas && typeof Chart !== 'undefined') {
        if (this.activeCharts['earthquake-wave']) {
          this.activeCharts['earthquake-wave'].destroy();
        }

        const waveLabels = isMM
          ? ['P-Wave (ဖိသိပ်လှိုင်း)', 'S-Wave (ကန့်လန့်ဖြတ်လှိုင်း)', 'Love Wave (မျက်နှာပြင်လှိုင်း)', 'Rayleigh Wave (လိပ်ခဲတည်းခဲလှိုင်း)']
          : ['P-Wave (Compressional)', 'S-Wave (Shear)', 'Love Wave (Surface)', 'Rayleigh Wave (Surface)'];

        this.activeCharts['earthquake-wave'] = new Chart(waveCanvas, {
          type: 'bar',
          data: {
            labels: waveLabels,
            datasets: [{
              label: isMM ? 'အလျင် (km/s)' : 'Velocity (km/s)',
              data: [6.5, 3.8, 3.4, 3.0],
              backgroundColor: ['#3b82f6', '#f59e0b', '#ef4444', '#b91c1c'],
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: function(ctx) {
                    return (isMM ? 'အလျင်: ' : 'Speed: ') + ctx.parsed.y + ' km/s';
                  }
                }
              }
            },
            scales: {
              y: {
                beginAtZero: true,
                max: 8,
                title: { display: true, text: isMM ? 'ကီလိုမီတာ / စက္ကန့် (km/s)' : 'Kilometers per Second (km/s)' }
              }
            }
          }
        });
      }

      // 3. PAGER Loss Chart
      const pagerCanvas = document.getElementById('earthquake-pager-loss-chart');
      if (pagerCanvas && typeof Chart !== 'undefined') {
        if (this.activeCharts['earthquake-pager']) {
          this.activeCharts['earthquake-pager'].destroy();
        }

        const pagerLabels = isMM
          ? ['Green (<$1M)', 'Yellow ($1M-$10M)', 'Orange ($10M-$100M)', 'Red (> $100M / 30% GDP)']
          : ['Green (<$1M)', 'Yellow ($1M-$10M)', 'Orange ($10M-$100M)', 'Red (> $100M / 30% GDP)'];

        this.activeCharts['earthquake-pager'] = new Chart(pagerCanvas, {
          type: 'bar',
          data: {
            labels: pagerLabels,
            datasets: [{
              label: isMM ? 'ဆုံးရှုံးနိုင်ခြေ ရာခိုင်နှုန်း (%)' : 'Probability (%)',
              data: [5, 15, 35, 45],
              backgroundColor: ['#22c55e', '#eab308', '#f97316', '#dc2626'],
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: function(ctx) {
                    return (isMM ? 'ဖြစ်နိုင်ခြေ: ' : 'Probability: ') + ctx.parsed.y + '%';
                  }
                }
              }
            },
            scales: {
              y: {
                beginAtZero: true,
                max: 60,
                title: { display: true, text: isMM ? 'ဖြစ်နိုင်ခြေ ရာခိုင်နှုန်း (%)' : 'Probability (%)' }
              }
            }
          }
        });
      }

      // 4. Interactive Emergency Go Bag Checklist
      const gobagContainer = document.getElementById('earthquake-gobag-interactive');
      if (gobagContainer) {
        const STORAGE_KEY = 'htet_earthquake_gobag_state';
        const checkboxes = gobagContainer.querySelectorAll('input[type="checkbox"]');
        const progressBar = document.getElementById('gobag-progress-bar');
        const progressText = document.getElementById('gobag-progress-text');
        const progressPercent = document.getElementById('gobag-progress-percent');
        const resetBtn = document.getElementById('gobag-reset-btn');
        const selectAllBtn = document.getElementById('gobag-select-all-btn');

        let saved = {};
        try {
          saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        } catch(e) { saved = {}; }

        checkboxes.forEach((cb, idx) => {
          const id = cb.getAttribute('data-item-id') || `item-${idx}`;
          if (saved[id] === true) {
            cb.checked = true;
          }
          cb.addEventListener('change', () => {
            saved[id] = cb.checked;
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch(e) {}
            updateProgress();
          });
        });

        function updateProgress() {
          let checkedCount = 0;
          checkboxes.forEach(cb => { if (cb.checked) checkedCount++; });
          const total = checkboxes.length || 14;
          const percent = Math.round((checkedCount / total) * 100);

          if (progressBar) progressBar.style.width = `${percent}%`;
          if (progressPercent) progressPercent.textContent = `${percent}%`;
          if (progressText) {
            progressText.textContent = isMM
              ? `ပစ္စည်း ${total} မျိုးအနက် ${checkedCount} မျိုး ပြင်ဆင်ပြီးစီးပါပြီ`
              : `${checkedCount} of ${total} essential items packed`;
          }
        }

        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            checkboxes.forEach(cb => { cb.checked = false; });
            saved = {};
            try { localStorage.removeItem(STORAGE_KEY); } catch(e) {}
            updateProgress();
          });
        }

        if (selectAllBtn) {
          selectAllBtn.addEventListener('click', () => {
            checkboxes.forEach((cb, idx) => {
              cb.checked = true;
              const id = cb.getAttribute('data-item-id') || `item-${idx}`;
              saved[id] = true;
            });
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch(e) {}
            updateProgress();
          });
        }

        updateProgress();
      }

      // 5. Image Modal Zoom (for ShakeMaps)
      const zoomImgs = container.querySelectorAll('.zoomable-shakemap');
      zoomImgs.forEach(img => {
        img.addEventListener('click', () => {
          const modal = document.createElement('div');
          modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer';
          modal.innerHTML = `
            <div class="relative max-w-5xl max-h-[90vh] overflow-auto rounded-2xl bg-black border border-white/20 p-2">
              <img src="${img.src}" alt="ShakeMap Zoom" class="w-full h-auto rounded-lg">
              <button class="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600 transition-colors">
                <i class="ri-close-line text-lg"></i>
              </button>
            </div>
          `;
          modal.addEventListener('click', () => {
            if (document.body.contains(modal)) {
              document.body.removeChild(modal);
            }
          });
          document.body.appendChild(modal);
        });
      });
    },

    // --------------------------------------------------------------------------
    // 10. Cisgender Privilege 18-Slide Presentation Gallery & Interactive Checklist
    // --------------------------------------------------------------------------
    initCisgenderGallery(container, lang) {
      if (!container) return;
      const isMM = (lang === 'mm');

      const slides = [
        "slide-01-cover.jpg",
        "slide-02-intro.jpg",
        "slide-03-hello.jpg",
        "slide-04-part1-title.jpg",
        "slide-05-part1-restroom.jpg",
        "slide-06-part2-title.jpg",
        "slide-07-part2-nrc.jpg",
        "slide-08-part3-title.jpg",
        "slide-09-part3-syndrome.jpg",
        "slide-10-part4-title.jpg",
        "slide-11-part4-dating.jpg",
        "slide-12-part5-title.jpg",
        "slide-13-part5-wittig.jpg",
        "slide-14-part5-intersectionality.jpg",
        "slide-15-part6-title.jpg",
        "slide-16-part6-media.jpg",
        "slide-17-checklist.jpg",
        "slide-18-conclusion.jpg"
      ];

      let currentSlide = 1;

      const toDigits = (n) => {
        if (!isMM) return String(n);
        const map = { '0':'၀','1':'၁','2':'၂','3':'၃','4':'၄','5':'၅','6':'၆','7':'၇','8':'၈','9':'၉' };
        return String(n).replace(/\d/g, d => map[d] || d);
      };

      const setSlide = (num) => {
        if (num === 'prev') num = currentSlide - 1;
        else if (num === 'next') num = currentSlide + 1;
        else num = parseInt(num, 10);

        if (isNaN(num)) num = 1;
        if (num < 1) num = slides.length;
        if (num > slides.length) num = 1;
        currentSlide = num;

        const img = document.getElementById('active-slide-img');
        const counter = document.getElementById('slide-counter');

        if (img) {
          img.style.opacity = '0.35';
          img.src = 'assets/images/cisgender-privilege/' + slides[currentSlide - 1];
          img.alt = `Cisgender Privilege Slide ${currentSlide}`;
          setTimeout(() => { img.style.opacity = '1'; }, 70);
        }

        if (counter) {
          counter.textContent = isMM
            ? `ဆလိုက် ${toDigits(currentSlide)} / ${toDigits(slides.length)}`
            : `Slide ${currentSlide} of ${slides.length}`;
        }

        // Update active thumb styling
        const thumbs = container.querySelectorAll('.slide-thumb');
        thumbs.forEach((btn, idx) => {
          if (idx === currentSlide - 1) {
            btn.classList.add('border-pink-600', 'ring-2', 'ring-pink-400');
            btn.classList.remove('border-transparent');
            btn.setAttribute('aria-current', 'true');
            try {
              btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            } catch (e) {}
          } else {
            btn.classList.remove('border-pink-600', 'ring-2', 'ring-pink-400');
            btn.classList.add('border-transparent');
            btn.removeAttribute('aria-current');
          }
        });
      };

      // Expose globally on window & Reader instance
      window.setSlide = setSlide;
      this.setSlide = setSlide;

      // Previous & Next navigation buttons
      const prevBtn = document.getElementById('prev-slide-btn');
      const nextBtn = document.getElementById('next-slide-btn');

      if (prevBtn) {
        prevBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          setSlide(currentSlide - 1);
        };
      }

      if (nextBtn) {
        nextBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          setSlide(currentSlide + 1);
        };
      }

      // Thumbnails click handling
      const thumbs = container.querySelectorAll('.slide-thumb');
      thumbs.forEach((thumb, idx) => {
        thumb.setAttribute('data-slide-index', idx + 1);
        thumb.onclick = (e) => {
          e.preventDefault();
          setSlide(idx + 1);
        };
      });

      // Active slide image click -> Lightbox Modal Zoom
      const activeImg = document.getElementById('active-slide-img');
      if (activeImg) {
        activeImg.style.cursor = 'zoom-in';
        activeImg.title = isMM ? 'မျက်နှာပြင်ပြည့် ရှင်းလင်းစွာ ကြည့်ရှုရန် နှိပ်ပါ' : 'Click to view full screen slide';
        activeImg.onclick = () => {
          const modal = document.createElement('div');
          modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 cursor-pointer backdrop-blur-xs';
          modal.innerHTML = `
            <div class="relative max-w-6xl max-h-[95vh] flex flex-col items-center">
              <img src="assets/images/cisgender-privilege/${slides[currentSlide - 1]}" alt="Slide ${currentSlide} Full View" class="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl">
              <div class="mt-3 flex items-center gap-3">
                <span class="px-4 py-1.5 rounded-full bg-stone-900/90 text-white text-xs font-mono border border-white/20">
                  ${isMM ? `ဆလိုက် ${toDigits(currentSlide)} / ${toDigits(slides.length)} (ပိတ်ရန် နေရာလွတ်ကို နှိပ်ပါ)` : `Slide ${currentSlide} of ${slides.length} (Click anywhere to close)`}
                </span>
              </div>
              <button class="absolute -top-3 -right-3 sm:top-2 sm:right-2 w-9 h-9 rounded-full bg-pink-600 hover:bg-pink-700 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105" aria-label="Close">
                <i class="ri-close-line text-xl"></i>
              </button>
            </div>
          `;
          modal.onclick = () => {
            if (document.body.contains(modal)) document.body.removeChild(modal);
          };
          document.body.appendChild(modal);
        };

        // Touch Swipe gestures on mobile
        let touchStartX = 0;
        let touchEndX = 0;
        activeImg.addEventListener('touchstart', (e) => {
          touchStartX = e.changedTouches[0].screenX;
        }, { passive: true });
        activeImg.addEventListener('touchend', (e) => {
          touchEndX = e.changedTouches[0].screenX;
          const diff = touchEndX - touchStartX;
          if (diff > 45) {
            setSlide(currentSlide - 1);
          } else if (diff < -45) {
            setSlide(currentSlide + 1);
          }
        }, { passive: true });
      }

      // Keyboard left/right arrow navigation
      const keyNav = (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        if (!document.getElementById('slide-gallery')) return;
        if (e.key === 'ArrowLeft') {
          setSlide(currentSlide - 1);
        } else if (e.key === 'ArrowRight') {
          setSlide(currentSlide + 1);
        }
      };
      window.removeEventListener('keydown', keyNav);
      window.addEventListener('keydown', keyNav);

      // Initialize slide 1
      setSlide(1);

      // Interactive Checklist Scoring
      const updatePrivScore = () => {
        const checks = container.querySelectorAll('.priv-check');
        let count = 0;
        checks.forEach(c => { if (c.checked) count++; });
        const box = document.getElementById('priv-score-box');
        if (box) {
          const feedback = isMM
            ? (count >= 4
                ? 'သင်သည် ဘဝကို "Easy Mode" ဖြင့် ဖြတ်သန်းခွင့်ရနေသော ကံကောင်းသူတစ်ဦး ဖြစ်ပါသည်!'
                : count >= 2
                ? 'အလယ်အလတ် Privilege ရှိပြီး အချို့သော အတားအဆီးများကို နားလည်နိုင်သူ ဖြစ်ပါသည်။'
                : 'ဖိနှိပ်မှုနှင့် အတားအဆီးများကို ကောင်းစွာ ရင်ဆိုင်ဖြတ်သန်းနေရသူ ဖြစ်ပါသည်။')
            : (count >= 4
                ? 'You are navigating life on "Easy Mode" with high gender privilege!'
                : count >= 2
                ? 'Moderate privilege with awareness of structural social barriers.'
                : 'Facing substantial daily barriers and social friction.');

          box.innerHTML = `
            <div>
              <span class="font-bold">${isMM ? `ရမှတ်: ${toDigits(count)} / ${toDigits(checks.length)} ချက် ပြည့်စုံသည်` : `Score: ${count} of ${checks.length} items checked`}</span>
              <div class="text-xs text-pink-700 dark:text-pink-300 mt-0.5">${feedback}</div>
            </div>
            <i class="ri-sparkling-fill text-2xl text-pink-600"></i>
          `;
        }
      };

      window.updatePrivScore = updatePrivScore;
      this.updatePrivScore = updatePrivScore;

      container.querySelectorAll('.priv-check').forEach(cb => {
        cb.onchange = () => updatePrivScore();
      });
      updatePrivScore();
    },

    // --------------------------------------------------------------------------
    // 9. Zen Focus Mode (အာရုံစူးစိုက် ဖတ်ရှုခြင်းစနစ်)
    // --------------------------------------------------------------------------
    initZenFocusMode() {
      const focusBtn = document.getElementById('article-zen-focus-btn');
      if (!focusBtn) return;

      focusBtn.addEventListener('click', () => {
        const isFocus = document.body.classList.toggle('zen-focus-active');
        const lang = window.I18n ? window.I18n.getLang() : 'mm';
        
        let focusBanner = document.getElementById('zen-focus-indicator-banner');
        if (isFocus) {
          if (!focusBanner) {
            focusBanner = document.createElement('div');
            focusBanner.id = 'zen-focus-indicator-banner';
            focusBanner.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-charcoal text-white dark:bg-ivory dark:text-charcoal font-sans-ui text-xs font-semibold shadow-2xl flex items-center space-x-2 transition-all cursor-pointer';
            focusBanner.innerHTML = `
              <i class="ri-focus-2-line text-vermilion"></i>
              <span>${lang === 'mm' ? 'အာရုံစူးစိုက် ဖတ်ရှုခြင်းစနစ် ဖွင့်ထားပါသည် (ထွက်ရန် နှိပ်ပါ သို့မဟုတ် Esc)' : 'Zen Focus Mode Active (Click or Esc to exit)'}</span>
              <i class="ri-close-line text-sm opacity-70"></i>
            `;
            focusBanner.addEventListener('click', () => {
              document.body.classList.remove('zen-focus-active');
              if (focusBanner) focusBanner.remove();
            });
            document.body.appendChild(focusBanner);
          }
        } else {
          if (focusBanner) focusBanner.remove();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && document.body.classList.contains('zen-focus-active')) {
          document.body.classList.remove('zen-focus-active');
          const focusBanner = document.getElementById('zen-focus-indicator-banner');
          if (focusBanner) focusBanner.remove();
        }
      });
    },

    initProReaderFeatures() {
      const compareBtn = document.getElementById('article-bilingual-compare-btn');
      compareBtn?.addEventListener('click', () => {
        this.bilingualCompare = !this.bilingualCompare;
        this.renderArticle();
        if (window.HtetUI?.showToast) {
          window.HtetUI.showToast(this.bilingualCompare ? '⇄ နှစ်ဘာသာ ယှဉ်တွဲဖတ်ရှုစနစ် ဖွင့်ထားပါသည်' : 'Single Language View သို့ ပြန်ပြောင်းထားပါသည်');
        }
      });

      const notesKey = () => `htet_reader_notes_v1_${(this.articleData?.id || 'default').replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const loadNotes = () => {
        try { return JSON.parse(localStorage.getItem(notesKey()) || '[]') || []; } catch { return []; }
      };
      const saveNotes = (arr) => {
        try { localStorage.setItem(notesKey(), JSON.stringify(arr)); } catch {}
        this.updateNotesBadges(arr.length);
        try { window.HtetReaderAccount?.scheduleCloudSync?.(); } catch {}
      };
      this.updateNotesBadges = (count) => {
        const b1 = document.getElementById('article-notes-badge');
        const b2 = document.getElementById('sticky-notes-count');
        if (b1) b1.textContent = String(count);
        if (b2) b2.textContent = String(count);
      };
      const renderNotesList = () => {
        const list = document.getElementById('article-notes-list');
        if (!list) return;
        const notes = loadNotes();
        this.updateNotesBadges(notes.length);
        if (!notes.length) {
          list.innerHTML = '<p class="p-4 rounded-xl bg-cream/60 border border-hairline text-muted italic text-center">မှတ်စု / Highlight မရှိသေးပါ။ စာသား Select ဆွဲ၍ဖြစ်စေ "+ Add Study Note" နှိပ်၍ဖြစ်စေ သိမ်းဆည်းနိုင်ပါသည်။</p>';
          return;
        }
        list.innerHTML = notes.map((n, idx) => `
          <div class="p-3 rounded-xl bg-cream/70 border border-hairline space-y-1.5">
            ${n.quote ? `<blockquote class="text-xs italic border-l-2 border-amber-500 pl-2.5 text-charcoal">"${n.quote.replace(/</g, '&lt;')}"</blockquote>` : ''}
            ${n.note ? `<p class="text-xs text-muted m-0">${n.note.replace(/</g, '&lt;')}</p>` : ''}
            <div class="flex items-center justify-between text-[10px] text-faint pt-1">
              <span>${new Date(n.createdAt || Date.now()).toLocaleDateString()}</span>
              <button type="button" data-del-note-idx="${idx}" class="text-rose-600 hover:underline font-semibold cursor-pointer">Delete</button>
            </div>
          </div>`).join('');
        list.querySelectorAll('[data-del-note-idx]').forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-del-note-idx'));
            const cur = loadNotes();
            cur.splice(idx, 1);
            saveNotes(cur);
            renderNotesList();
          });
        });
      };
      this.applySavedHighlights = () => {
        const notes = loadNotes();
        this.updateNotesBadges(notes.length);
        const body = document.getElementById('article-content-body');
        if (!body || !notes.length) return;
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement?.closest('script, style, .article-reader-highlight, .inline-citation-badge')) continue;
          if (node.nodeValue && node.nodeValue.trim().length > 4) textNodes.push(node);
        }
        notes.forEach(n => {
          if (!n.quote || n.quote.length < 6) return;
          for (const tn of textNodes) {
            const idx = tn.nodeValue.indexOf(n.quote.slice(0, 60));
            if (idx !== -1 && tn.parentNode) {
              const snippetLen = Math.min(n.quote.length, tn.nodeValue.length - idx);
              const before = document.createTextNode(tn.nodeValue.slice(0, idx));
              const mark = document.createElement('mark');
              mark.className = 'article-reader-highlight';
              mark.title = n.note || 'Saved Reader Highlight';
              mark.textContent = tn.nodeValue.slice(idx, idx + snippetLen);
              const after = document.createTextNode(tn.nodeValue.slice(idx + snippetLen));
              const frag = document.createDocumentFragment();
              frag.appendChild(before); frag.appendChild(mark); frag.appendChild(after);
              tn.parentNode.replaceChild(frag, tn);
              break;
            }
          }
        });
      };

      const dlg = document.getElementById('article-notes-dialog');
      const openNotes = () => {
        renderNotesList();
        if (dlg && typeof dlg.showModal === 'function') dlg.showModal();
      };
      document.getElementById('article-notes-trigger-btn')?.addEventListener('click', openNotes);
      document.getElementById('sticky-notes-btn')?.addEventListener('click', openNotes);
      document.getElementById('btn-close-notes-dialog')?.addEventListener('click', () => dlg?.close());
      document.getElementById('btn-add-general-note')?.addEventListener('click', () => {
        const text = window.prompt('သုတေသန / စာဖတ်သူ မှတ်စု ထည့်ပါ:');
        if (!text || !text.trim()) return;
        const cur = loadNotes();
        cur.unshift({ quote: '', note: text.trim(), createdAt: Date.now() });
        saveNotes(cur);
        renderNotesList();
      });
      document.getElementById('btn-clear-article-notes')?.addEventListener('click', () => {
        if (!window.confirm('ဤဆောင်းပါးအတွက် မှတ်စုအားလုံး ဖျက်မည်လား?')) return;
        saveNotes([]);
        renderNotesList();
      });
      document.getElementById('btn-export-notes-md')?.addEventListener('click', () => {
        const notes = loadNotes();
        if (!notes.length) return;
        const title = document.getElementById('article-title')?.textContent?.trim() || 'Htet Official Article';
        const md = [`# Notes — ${title}`, `Source: ${window.location.href}`, '']
          .concat(notes.map((n, i) => `## Note ${i + 1}\n${n.quote ? `> ${n.quote}\n\n` : ''}${n.note || ''}\n`))
          .join('\n');
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `notes-${(this.articleData?.id || 'article').slice(0, 40)}.md`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      });

      const hlBubble = document.getElementById('reader-highlight-bubble');
      const bodyEl = document.getElementById('article-content-body');
      let lastPickedText = '';
      document.addEventListener('mouseup', () => {
        if (!hlBubble || !bodyEl) return;
        setTimeout(() => {
          const sel = window.getSelection();
          const txt = sel ? sel.toString().trim() : '';
          if (!sel || sel.isCollapsed || txt.length < 4 || !sel.rangeCount || !bodyEl.contains(sel.getRangeAt(0).commonAncestorContainer)) {
            hlBubble.classList.add('hidden');
            return;
          }
          lastPickedText = txt.slice(0, 420);
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          hlBubble.classList.remove('hidden');
          const bw = hlBubble.offsetWidth || 210;
          hlBubble.style.left = `${Math.max(12, Math.min(window.innerWidth - bw - 12, Math.round(rect.left + rect.width / 2 - bw / 2)))}px`;
          hlBubble.style.top = `${Math.max(58, Math.round(rect.top - 44))}px`;
        }, 15);
      });
      document.getElementById('btn-reader-save-highlight')?.addEventListener('click', () => {
        if (!lastPickedText) return;
        const note = window.prompt('မှတ်စု (Note) ထပ်ထည့်လိုပါက ရေးပါ (မထည့်လိုပါက OK နှိပ်ပါ):') || '';
        const cur = loadNotes();
        cur.unshift({ quote: lastPickedText, note: note.trim(), createdAt: Date.now() });
        saveNotes(cur);
        hlBubble?.classList.add('hidden');
        this.renderArticle();
        if (window.HtetUI?.showToast) window.HtetUI.showToast('🖍 Highlight & Note သိမ်းဆည်းပြီးပါပြီ ✓');
      });
      document.getElementById('btn-reader-copy-quote')?.addEventListener('click', async () => {
        if (!lastPickedText) return;
        const title = document.getElementById('article-title')?.textContent?.trim() || 'Htet Official';
        const out = `"${lastPickedText}"\n— ${title} (${window.location.href})`;
        try { await navigator.clipboard.writeText(out); } catch {}
        hlBubble?.classList.add('hidden');
        if (window.HtetUI?.showToast) window.HtetUI.showToast('📋 Quote + Citation Copied ✓');
      });
    },

    // --------------------------------------------------------------------------
    // 10. Original Language / Translation Toggle Engine
    // --------------------------------------------------------------------------
    initLangToggle() {
      const toggleBtn = document.getElementById('article-lang-toggle-btn');
      if (!toggleBtn) return;

      toggleBtn.addEventListener('click', () => {
        const siteLang = window.I18n ? window.I18n.getLang() : 'mm';
        if (siteLang !== 'mm') {
          // In foreign language: toggle between forced 'mm' (original) and default (foreign)
          this.overrideLang = (this.overrideLang === 'mm') ? null : 'mm';
        } else {
          // In Burmese: toggle between 'en' (translation) and default ('mm')
          this.overrideLang = (this.overrideLang === 'en') ? null : 'en';
        }

        this.renderArticle();

        if (window.HtetUI && typeof window.HtetUI.showToast === 'function') {
          const effectiveLang = this.overrideLang || siteLang;
          if (effectiveLang === 'mm') {
            window.HtetUI.showToast('မူရင်းမြန်မာဘာသာ စာမူသို့ ပြောင်းလဲပြသထားပါသည် ✓');
          } else {
            window.HtetUI.showToast('ဘာသာပြန်ဆိုချက်သို့ ပြောင်းလဲပြသထားပါသည် ✓');
          }
        }
      });
    },

    renderNotFound() {
      const container = document.getElementById('article-content-body');
      if (container) {
        container.innerHTML = `
          <div class="py-16 text-center">
            <span class="hanko-stamp text-xl px-4 py-2 mb-4 inline-block">မတွေ့ပါ</span>
            <h2 class="text-2xl font-serif-editorial mt-4">ဆောင်းပါး ရှာမတွေ့ပါ / Article Not Found</h2>
            <p class="text-muted mt-2">တောင်းဆိုထားသော စာမူကို မတွေ့ရှိပါ။ မူလစာမျက်နှာသို့ ပြန်လည်သွားရောက်နိုင်ပါသည်။</p>
            <a href="articles.html" class="inline-block mt-6 px-6 py-2 border border-vermilion text-vermilion rounded-lg hover:bg-vermilion hover:text-white transition-colors">
              ဆောင်းပါးများအားလုံး ပြန်ကြည့်ရန်
            </a>
          </div>
        `;
      }
    }
  };

  window.Reader = Reader;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Reader.init());
  } else {
    Reader.init();
  }
})();
