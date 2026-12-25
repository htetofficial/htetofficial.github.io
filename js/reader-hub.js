/**
 * Htet Official — Reader Services Hub Controller (library.html)
 * Connects all 8 Reader Services + Cloud-Synced Reader User Account:
 *   Personal Library, Highlights & Notes, Reading Paths, Audio Library,
 *   EPUB Export, Knowledge Map, Reading History & Newsletter Digest.
 */
(function() {
  'use strict';

  const READING_PATHS = [
    {
      id: 'political-philosophy',
      title_mm: 'နိုင်ငံရေးဒဿနိကဗေဒနှင့် ဖက်ဒရယ်ဒီမိုကရေစီ အခြေခံ',
      title_en: 'Political Philosophy & Federal Democracy',
      desc_mm: 'အာဏာရှင်စနစ်တော်လှန်ရေးမှသည် စောင့်ရှောက်မှုအခြေပြု ဖက်ဒရယ်ဒီမိုကရေစီဆီသို့',
      desc_en: 'From anti-authoritarian struggle to care-centered feminist federal democracy.',
      color: '#b83a2e',
      steps: [
        'commufemocratism-manifesto',
        'revolutionary-government-philosophy',
        'feminist-federal-democracy-ethics-of-care',
        'myanmar-on-the-tightrope',
        'classrooms-of-spring-revolution'
      ]
    },
    {
      id: 'trans-bodily-autonomy',
      title_mm: 'Transgender လွတ်မြောက်ရေးနှင့် ကိုယ်ပိုင်အချုပ်အခြာအာဏာ',
      title_en: 'Trans Liberation & Bodily Autonomy',
      desc_mm: 'ဂျဲန်ဒါတည်ဆောက်ပုံ၊ Cisgender Privilege နှင့် ခန္ဓာကိုယ်ကိုယ်ပိုင်ပိုင်ဆိုင်ခွင့်',
      desc_en: 'Examining gender nonconformity, cisgender privilege, and bodily sovereignty.',
      color: '#7c3aed',
      steps: [
        'who-defines-womanhood',
        'cisgender-privilege-easy-mode',
        'bodily-autonomy-workplace-ethics',
        'from-the-margins-of-womanhood-trans-confession',
        'jk-rowling-transgender-rights-uksc-2025'
      ]
    },
    {
      id: 'feminist-media-care',
      title_mm: 'ဖီမင်နစ် မီဒီယာဝေဖန်ရေးနှင့် လူမှုတရားမျှတမှု',
      title_en: 'Feminist Media Criticism & Justice',
      desc_mm: 'တိတ်ဆိတ်ခြင်းများ၊ ဝတ်စားဆင်ယင်မှု နိုင်ငံရေးနှင့် မီဒီယာကိုယ်စားပြုမှု',
      desc_en: 'Silence, bystander complicity, clothing politics, and queer cultural critique.',
      color: '#db2777',
      steps: [
        'silences-that-breed-violence',
        'clothing-is-not-consent',
        'clothing-culture-conflict',
        'femininity-is-not-weakness',
        'when-stars-fall-are-prostitutes-laughing'
      ]
    },
    {
      id: 'historical-archives',
      title_mm: 'သမိုင်းမော်ကွန်းနှင့် လူ့အခွင့်အရေး ဘာသာပြန်စာတမ်းများ',
      title_en: 'Historical Archives & Human Rights Translations',
      desc_mm: 'နိုဘယ်လ်မိန့်ခွန်းများနှင့် တော်လှန်ရေးအတွေးအခေါ် သမိုင်းမှတ်တမ်းများ',
      desc_en: 'Annotated Burmese translations of landmark freedom and democracy speeches.',
      color: '#0d9488',
      steps: [
        'aung-san-suu-kyi-freedom-from-fear-1990-mm',
        'aung-san-suu-kyi-1991-nobel-acceptance-study',
        'malala-mandela-lecture-2023-gender-apartheid-study',
        'malala-yousafzai-nobel-lecture-2014-study',
        'revolutionary-helen-keller'
      ]
    },
    {
      id: 'science-youth-wellbeing',
      title_mm: 'သိပ္ပံ၊ ဦးနှောက်နှင့် လူငယ်ဘဝ ဖွံ့ဖြိုးရေး',
      title_en: 'Neuroscience, Youth & Future Skills',
      desc_mm: 'အိပ်စက်ခြင်းသိပ္ပံ၊ ဦးနှောက်ဖွဲ့စည်းပုံနှင့် ဒစ်ဂျစ်တယ်ခေတ် ကျွမ်းကျင်မှုများ',
      desc_en: 'Evidence-based essays on neurobiology, sleep, puberty, and youth resilience.',
      color: '#2563eb',
      steps: [
        'mosaic-brain-gender-neuroscience',
        'early-puberty-scientific-feminist-analysis',
        'toxic-positivity-hidden-dangers',
        'essential-future-skills-for-youth-digital-era',
        'three-generation-gap-parents'
      ]
    }
  ];

  const CONCEPT_CLUSTERS = [
    { id: 'Feminism & Care', label: 'Feminism & Care', color: '#b83a2e', matcher: /feminis|care|patriarchy|woman|ဖီမင်|ဖိုဝါဒ|အမျိုးသမီး/i },
    { id: 'Federal Democracy', label: 'Federal Democracy', color: '#d97706', matcher: /federal|democra|revolution|authoritarian|commufem|ဖက်ဒရယ်|ဒီမိုကရေစီ|တော်လှန်|အာဏာရှင်/i },
    { id: 'Trans & Queer', label: 'Trans & Queer Liberation', color: '#7c3aed', matcher: /trans|queer|cisgender|lgbt|gender|womanhood|ဂျဲန်ဒါ|လိင်စိတ်/i },
    { id: 'Bodily Autonomy', label: 'Bodily Autonomy', color: '#db2777', matcher: /bodily|consent|clothing|autonomy|silence|violence|ခန္ဓာကိုယ်|ဝတ်စား|အကြမ်းဖက်/i },
    { id: 'Historical Archives', label: 'Historical Archives', color: '#0d9488', matcher: /nobel|suu kyi|mandela|malala|aung san|pridi|keller|archive|သမိုင်း|နိုဘယ်/i },
    { id: 'Neuroscience & Youth', label: 'Science & Youth', color: '#2563eb', matcher: /brain|puberty|sleep|toxic positivity|youth|future|generation|ဦးနှောက်|သိပ္ပံ|လူငယ်/i }
  ];

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function langCode() {
    return window.I18n ? window.I18n.getLang() : 'mm';
  }

  function pickTitle(item) {
    const l = langCode();
    return item[`title_${l}`] || item.title_mm || item.title_en || item.title || item.id;
  }

  function pickExcerpt(item) {
    const l = langCode();
    return (item[`excerpt_${l}`] || item.excerpt_mm || item.excerpt_en || item.description_mm || item.description_en || '').replace(/<[^>]*>/g, '');
  }

  async function initReaderHub() {
    const account = window.HtetReaderAccount;
    if (!account) return;

    await account.loadSession();

    const [articles, books, pubs, audioManifest] = await Promise.all([
      window.HtetData?.getArticlesIndex ? window.HtetData.getArticlesIndex() : Promise.resolve([]),
      window.HtetData?.getBooks ? window.HtetData.getBooks().catch(() => []) : Promise.resolve([]),
      window.HtetData?.getPublications ? window.HtetData.getPublications().catch(() => []) : Promise.resolve([]),
      fetch('data/audio-manifest.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}))
    ]);

    const articleById = new Map((articles || []).map(a => [a.id, a]));
    const bookCatalog = [
      ...(Array.isArray(books) ? books : []).map(b => ({ ...b, id: b.id || b.slug || `book-${b.title_en || b.title}`, _kind: 'Book' })),
      ...(Array.isArray(pubs) ? pubs : []).map(p => ({ ...p, id: p.id || p.slug, _kind: p.type || 'Monograph' }))
    ].filter(x => x && x.id);
    const bookById = new Map(bookCatalog.map(b => [b.id, b]));
    const tracksMap = audioManifest?.tracks || {};

    // Helpers
    const refreshAccountBanner = () => {
      const st = account.getState();
      const prefs = account.getLocalPrefs();
      const greetEl = document.getElementById('hub-user-greeting');
      const pillEl = document.getElementById('hub-sync-pill');
      const subEl = document.getElementById('hub-user-sub');
      const loginLabel = document.getElementById('hub-login-btn-label');

      const displayName = st.profile?.displayName || prefs.displayName || st.profile?.first_name;
      if (greetEl && displayName) {
        greetEl.textContent = `${displayName} — Reader Space`;
      }
      if (pillEl) {
        if (st.authenticated) {
          pillEl.textContent = `Telegram Synced (@${st.profile?.username || st.profile?.tg_id})`;
          pillEl.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
        } else {
          pillEl.textContent = 'Local Browser Library';
        }
      }
      if (loginLabel && st.authenticated) {
        loginLabel.textContent = 'Account Settings ✓';
      }
      if (subEl && prefs.bio) {
        subEl.textContent = prefs.bio;
      }

      document.getElementById('stat-saved-articles').textContent = String(account.getSavedArticleIds().length);
      document.getElementById('stat-saved-books').textContent = String(account.getSavedBookIds().length);
      document.getElementById('stat-highlights-count').textContent = String(account.getAllNotesFlat().length);
      document.getElementById('stat-history-count').textContent = String(account.getReadingHistory().length);
      document.getElementById('stat-audio-count').textContent = String(Object.keys(tracksMap).length);

      const prog = account.getPathProgress();
      const histIds = new Set(account.getReadingHistory().map(h => h.id));
      let totalSteps = 0;
      let doneSteps = 0;
      READING_PATHS.forEach(p => {
        const manual = new Set(prog[p.id] || []);
        p.steps.forEach(id => {
          totalSteps++;
          if (manual.has(id) || histIds.has(id)) doneSteps++;
        });
      });
      document.getElementById('stat-paths-pct').textContent = totalSteps ? `${Math.round((doneSteps / totalSteps) * 100)}%` : '0%';
    };

    const renderLibraryTab = () => {
      const savedArtIds = account.getSavedArticleIds();
      const artGrid = document.getElementById('hub-saved-articles-grid');
      if (artGrid) {
        const items = savedArtIds.map(id => articleById.get(id)).filter(Boolean);
        if (!items.length) {
          artGrid.innerHTML = `<div class="col-span-full p-6 rounded-2xl bg-cream/60 border border-hairline text-center text-xs text-muted">သိမ်းဆည်းထားသော ဆောင်းပါး မရှိသေးပါ။ <a href="articles.html" class="text-vermilion font-bold underline">Browse Articles →</a></div>`;
        } else {
          artGrid.innerHTML = items.map(a => `
            <div class="p-4 rounded-2xl bg-cream/70 dark:bg-stone-800/60 border border-hairline flex flex-col justify-between gap-3">
              <div>
                <div class="text-[10px] font-mono text-vermilion uppercase mb-1">${esc(a.category_en || a.category || 'Essay')} · ${esc(a.date || '')}</div>
                <a href="article.html?id=${encodeURIComponent(a.id)}" class="font-serif-editorial text-lg font-bold text-charcoal hover:text-vermilion line-clamp-2 block">${esc(pickTitle(a))}</a>
                <p class="text-[11px] text-muted mt-1 line-clamp-2">${esc(pickExcerpt(a))}</p>
              </div>
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-hairline text-[11px] font-sans-ui">
                <div class="flex items-center gap-1.5">
                  <a href="article.html?id=${encodeURIComponent(a.id)}" class="px-2.5 py-1 rounded-lg bg-vermilion text-white font-semibold">Read</a>
                  <button type="button" data-epub-art="${esc(a.id)}" class="px-2.5 py-1 rounded-lg bg-card border border-hairline font-mono font-semibold cursor-pointer hover:border-vermilion">EPUB</button>
                </div>
                <button type="button" data-remove-art="${esc(a.id)}" class="text-rose-600 hover:underline font-semibold cursor-pointer">Remove</button>
              </div>
            </div>`).join('');
        }
        artGrid.querySelectorAll('[data-remove-art]').forEach(btn => {
          btn.addEventListener('click', () => {
            account.toggleSavedArticle(btn.dataset.removeArt);
            refreshAll();
          });
        });
        artGrid.querySelectorAll('[data-epub-art]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const full = await window.HtetData?.getArticleById(btn.dataset.epubArt);
            if (full && window.HtetEpub) {
              window.HtetEpub.downloadArticleEpub(full, langCode());
              window.HtetUI?.showToast?.('📚 EPUB E-Book downloaded ✓');
            }
          });
        });
      }

      const savedBookIds = account.getSavedBookIds();
      const booksGrid = document.getElementById('hub-saved-books-grid');
      if (booksGrid) {
        const items = savedBookIds.map(id => bookById.get(id)).filter(Boolean);
        if (!items.length) {
          booksGrid.innerHTML = `<div class="col-span-full p-5 rounded-2xl bg-cream/60 border border-hairline text-center text-xs text-muted">သိမ်းဆည်းထားသော စာအုပ်/မိုနိုဂရပ်ဖ် မရှိသေးပါ။ အောက်ရှိ စာအုပ်စာရင်းမှ ခလုတ်နှိပ်၍ ထည့်သွင်းနိုင်ပါသည်။</div>`;
        } else {
          booksGrid.innerHTML = items.map(b => `
            <div class="p-4 rounded-2xl bg-cream/70 dark:bg-stone-800/60 border border-hairline flex flex-col justify-between gap-2.5">
              <div>
                <div class="text-[10px] font-mono text-amber-700 dark:text-amber-300 uppercase mb-1">${esc(b._kind)} ${b.pages ? `· ${esc(b.pages)}p` : ''}</div>
                <div class="font-serif-editorial text-lg font-bold text-charcoal">${esc(pickTitle(b))}</div>
                <p class="text-[11px] text-muted mt-1 line-clamp-2">${esc(pickExcerpt(b))}</p>
              </div>
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-hairline text-[11px]">
                ${(b.pdf || b.pdf_file) ? `<a href="${esc(b.pdf || b.pdf_file)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-vermilion text-white font-semibold">Open PDF ↗</a>` : '<a href="publications.html" class="text-vermilion font-semibold">View Publication</a>'}
                <button type="button" data-toggle-book="${esc(b.id)}" class="text-rose-600 hover:underline font-semibold cursor-pointer">Remove</button>
              </div>
            </div>`).join('');
        }
      }

      const catalogEl = document.getElementById('hub-all-books-catalog');
      if (catalogEl) {
        const savedSet = new Set(savedBookIds);
        catalogEl.innerHTML = bookCatalog.slice(0, 30).map(b => {
          const isSaved = savedSet.has(b.id);
          return `
            <div class="p-3 rounded-xl bg-ivory dark:bg-stone-900 border border-hairline flex items-start justify-between gap-2 text-xs">
              <div class="min-w-0">
                <div class="font-semibold text-charcoal line-clamp-1">${esc(pickTitle(b))}</div>
                <div class="text-[10px] text-muted">${esc(b._kind)} ${b.year || b.date || ''}</div>
              </div>
              <button type="button" data-toggle-book="${esc(b.id)}" class="px-2.5 py-1 rounded-lg border font-bold shrink-0 cursor-pointer ${isSaved ? 'bg-vermilion text-white border-vermilion' : 'bg-cream text-charcoal border-hairline'}">${isSaved ? '✓ Saved' : '+ Save'}</button>
            </div>`;
        }).join('');
      }

      document.querySelectorAll('[data-toggle-book]').forEach(btn => {
        btn.addEventListener('click', () => {
          account.toggleSavedBook(btn.dataset.toggleBook);
          refreshAll();
        });
      });
    };

    const renderNotesTab = () => {
      const listEl = document.getElementById('hub-notes-list');
      if (!listEl) return;
      const q = (document.getElementById('hub-notes-search')?.value || '').toLowerCase().trim();
      let notes = account.getAllNotesFlat();
      if (q) {
        notes = notes.filter(n =>
          `${n.quote || ''} ${n.note || ''} ${n.articleId}`.toLowerCase().includes(q)
        );
      }
      if (!notes.length) {
        listEl.innerHTML = `<div class="p-6 rounded-2xl bg-cream/60 border border-hairline text-center text-xs text-muted">မှတ်စု / Highlight မတွေ့သေးပါ။ မည်သည့်ဆောင်းပါးတွင်မဆို စာသား Select ဆွဲ၍ Highlight လုပ်နိုင်သလို "+ Add Study Note" ဖြင့်လည်း ထည့်နိုင်ပါသည်။</div>`;
        return;
      }
      listEl.innerHTML = notes.map(n => {
        const art = articleById.get(n.articleId);
        return `
          <div class="p-4 rounded-2xl bg-cream/70 dark:bg-stone-800/60 border border-hairline space-y-2 text-xs">
            <div class="flex items-center justify-between gap-2">
              <a href="article.html?id=${encodeURIComponent(n.articleId)}" class="font-bold text-vermilion hover:underline">${esc(art ? pickTitle(art) : n.articleId)}</a>
              <span class="text-[10px] text-faint font-mono">${new Date(n.createdAt || Date.now()).toLocaleDateString()}</span>
            </div>
            ${n.quote ? `<blockquote class="border-l-2 border-amber-500 pl-3 italic text-charcoal">"${esc(n.quote)}"</blockquote>` : ''}
            ${n.note ? `<p class="text-muted m-0">${esc(n.note)}</p>` : ''}
            <div class="flex justify-end">
              <button type="button" data-del-flat="${esc(n.articleId)}:${n.idx}" class="text-rose-600 hover:underline font-semibold text-[11px] cursor-pointer">Delete Note</button>
            </div>
          </div>`;
      }).join('');

      listEl.querySelectorAll('[data-del-flat]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [artId, idxStr] = btn.dataset.delFlat.split(':');
          account.deleteSingleNote(artId, Number(idxStr));
          refreshAll();
        });
      });
    };

    const renderPathsTab = () => {
      const grid = document.getElementById('hub-paths-grid');
      if (!grid) return;
      const prog = account.getPathProgress();
      const histIds = new Set(account.getReadingHistory().map(h => h.id));
      const l = langCode();

      grid.innerHTML = READING_PATHS.map(p => {
        const manual = new Set(prog[p.id] || []);
        const doneCount = p.steps.filter(id => manual.has(id) || histIds.has(id)).length;
        const pct = Math.round((doneCount / p.steps.length) * 100);
        return `
          <div class="rounded-2xl border border-hairline bg-cream/65 dark:bg-stone-800/60 p-4 sm:p-5 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h3 class="font-serif-editorial text-xl font-bold text-charcoal">${esc(l === 'mm' ? p.title_mm : p.title_en)}</h3>
                <p class="text-xs text-muted mt-0.5">${esc(l === 'mm' ? p.desc_mm : p.desc_en)}</p>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold text-white shrink-0" style="background:${p.color}">${doneCount}/${p.steps.length} (${pct}%)</span>
            </div>
            <div class="w-full h-2 rounded-full bg-ivory dark:bg-stone-900 overflow-hidden">
              <div class="h-full rounded-full transition-all" style="width:${pct}%; background:${p.color}"></div>
            </div>
            <ol class="space-y-2 pt-1">
              ${p.steps.map((stepId, idx) => {
                const art = articleById.get(stepId);
                const done = manual.has(stepId) || histIds.has(stepId);
                return `
                  <li class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-ivory dark:bg-stone-900 border border-hairline text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                      <button type="button" data-path-step="${p.id}:${esc(stepId)}" class="w-5 h-5 rounded-full flex items-center justify-center border font-bold shrink-0 cursor-pointer ${done ? 'bg-emerald-600 text-white border-emerald-600' : 'border-hairline text-muted'}">${done ? '✓' : idx + 1}</button>
                      <a href="article.html?id=${encodeURIComponent(stepId)}" class="font-medium text-charcoal hover:text-vermilion truncate">${esc(art ? pickTitle(art) : stepId)}</a>
                    </div>
                    <a href="article.html?id=${encodeURIComponent(stepId)}" class="text-[11px] text-vermilion font-semibold shrink-0">Read →</a>
                  </li>`;
              }).join('')}
            </ol>
          </div>`;
      }).join('');

      grid.querySelectorAll('[data-path-step]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [pid, sid] = btn.dataset.pathStep.split(':');
          account.togglePathStep(pid, sid);
          refreshAll();
        });
      });
    };

    const renderAudioTab = () => {
      const grid = document.getElementById('hub-audio-grid');
      const player = document.getElementById('hub-audio-element');
      const nowTitle = document.getElementById('hub-audio-now-title');
      if (!grid) return;

      const entries = Object.entries(tracksMap);
      let currentIdx = -1;
      const playAt = (i) => {
        if (i < 0 || i >= entries.length) return;
        currentIdx = i;
        const [artId, info] = entries[i];
        const art = articleById.get(artId);
        if (player && info?.url) {
          player.src = info.url;
          player.playbackRate = Number(document.getElementById('hub-audio-speed')?.value || 1);
          player.play().catch(() => {});
        }
        if (nowTitle) nowTitle.textContent = art ? pickTitle(art) : artId;
      };

      document.getElementById('hub-audio-speed')?.addEventListener('change', (e) => {
        if (player) player.playbackRate = Number(e.target.value || 1);
      });
      document.getElementById('hub-audio-next-btn')?.addEventListener('click', () => {
        playAt((currentIdx + 1) % Math.max(1, entries.length));
      });
      player?.addEventListener('ended', () => {
        if (currentIdx + 1 < entries.length) playAt(currentIdx + 1);
      });

      grid.innerHTML = entries.map(([artId, info], idx) => {
        const art = articleById.get(artId);
        const mins = Math.max(1, Math.round(Number(info.duration_sec || 60) / 60));
        return `
          <div class="p-4 rounded-2xl bg-cream/70 dark:bg-stone-800/60 border border-hairline flex flex-col justify-between gap-2.5 text-xs">
            <div>
              <div class="flex items-center justify-between text-[10px] font-mono text-rose-600 font-bold mb-1">
                <span>🎙 ${esc(info.voice || 'Shoon')}</span>
                <span>${mins} min · ${esc(info.size || 'MP3')}</span>
              </div>
              <a href="article.html?id=${encodeURIComponent(artId)}" class="font-serif-editorial text-lg font-bold text-charcoal hover:text-vermilion line-clamp-2 block">${esc(art ? pickTitle(art) : artId)}</a>
            </div>
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-hairline">
              <button type="button" data-play-idx="${idx}" class="px-3 py-1.5 rounded-xl bg-vermilion text-white font-bold cursor-pointer flex items-center gap-1"><i class="ri-play-fill"></i> Listen Now</button>
              <a href="${esc(info.url)}" download class="px-2.5 py-1.5 rounded-xl bg-card border border-hairline font-mono text-[11px] hover:border-vermilion">⬇ MP3</a>
            </div>
          </div>`;
      }).join('');

      grid.querySelectorAll('[data-play-idx]').forEach(btn => {
        btn.addEventListener('click', () => playAt(Number(btn.dataset.playIdx)));
      });
    };

    const renderHistoryTab = () => {
      const listEl = document.getElementById('hub-history-list');
      if (!listEl) return;
      const hist = account.getReadingHistory();
      if (!hist.length) {
        listEl.innerHTML = `<div class="p-6 rounded-2xl bg-cream/60 border border-hairline text-center text-xs text-muted">ဖတ်ရှုမှုမှတ်တမ်း မရှိသေးပါ။ ဆောင်းပါးတစ်ပုဒ် ဖွင့်ဖတ်လိုက်သည်နှင့် ဤနေရာတွင် အလိုအလျောက် မှတ်တမ်းတင်ပေးပါမည်။</div>`;
        return;
      }
      listEl.innerHTML = hist.map(h => {
        const art = articleById.get(h.id);
        const depth = Math.min(100, Math.max(0, Number(h.depth || 0)));
        return `
          <div class="p-3.5 rounded-2xl bg-cream/65 dark:bg-stone-800/60 border border-hairline flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="min-w-0 flex-1">
              <a href="article.html?id=${encodeURIComponent(h.id)}" class="font-serif-editorial text-lg font-bold text-charcoal hover:text-vermilion truncate block">${esc(art ? pickTitle(art) : h.id)}</a>
              <div class="flex items-center gap-3 text-[11px] text-muted mt-1 font-mono">
                <span>${new Date(h.ts).toLocaleString()}</span>
                <span class="${h.completed ? 'text-emerald-600 font-bold' : 'text-amber-600'}">${h.completed ? '✓ Completed' : `${depth}% read`}</span>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <a href="article.html?id=${encodeURIComponent(h.id)}" class="px-3 py-1.5 rounded-xl bg-vermilion text-white font-semibold">${h.completed ? 'Re-read' : 'Resume →'}</a>
            </div>
          </div>`;
      }).join('');
    };

    const renderKnowledgeMap = () => {
      const canvas = document.getElementById('hub-knowledge-canvas');
      const pills = document.getElementById('hub-map-concept-pills');
      const inspector = document.getElementById('hub-map-inspector');
      if (!canvas || !inspector) return;

      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      const clusterNodes = CONCEPT_CLUSTERS.map((c, idx) => {
        const angle = (idx / CONCEPT_CLUSTERS.length) * Math.PI * 2 - Math.PI / 2;
        const matched = articles.filter(a => {
          const hay = `${a.title_en || ''} ${a.title_mm || ''} ${a.category_en || ''} ${(a.tags || []).join(' ')} ${a.discipline || ''}`;
          return c.matcher.test(hay);
        });
        return {
          ...c,
          x: cx + Math.cos(angle) * 155,
          y: cy + Math.sin(angle) * 135,
          r: 34,
          articles: matched
        };
      });

      let selectedId = clusterNodes[0]?.id;

      const inspectCluster = (node) => {
        selectedId = node.id;
        draw();
        inspector.innerHTML = `
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-hairline">
            <span class="font-serif-editorial text-lg font-bold text-charcoal">${esc(node.label)}</span>
            <span class="px-2 py-0.5 rounded-full text-white text-[10px] font-mono font-bold" style="background:${node.color}">${node.articles.length} essays</span>
          </div>
          <div class="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            ${node.articles.slice(0, 12).map(a => `
              <a href="article.html?id=${encodeURIComponent(a.id)}" class="block p-2.5 rounded-xl bg-ivory dark:bg-stone-900 border border-hairline hover:border-vermilion transition-colors">
                <div class="font-semibold text-charcoal line-clamp-1">${esc(pickTitle(a))}</div>
                <div class="text-[10px] text-muted mt-0.5">${esc(a.date || '')} · ${esc((a.tags || []).slice(0, 3).join(', '))}</div>
              </a>`).join('')}
          </div>`;
      };

      const draw = () => {
        ctx.clearRect(0, 0, w, h);
        // Subtle radial edges between center + clusters + small essay satellites
        for (const node of clusterNodes) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(node.x, node.y);
          ctx.strokeStyle = node.id === selectedId ? node.color : 'rgba(140,125,112,0.35)';
          ctx.lineWidth = node.id === selectedId ? 3 : 1.5;
          ctx.stroke();

          // Draw up to 5 satellite essay dots per cluster
          const baseAng = Math.atan2(node.y - cy, node.x - cx);
          const sats = node.articles.slice(0, 5);
          sats.forEach((s, si) => {
            const sa = baseAng + (si - (sats.length - 1) / 2) * 0.38;
            const sx = node.x + Math.cos(sa) * 66;
            const sy = node.y + Math.sin(sa) * 58;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(sx, sy);
            ctx.strokeStyle = 'rgba(150,140,130,0.28)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = node.color;
            ctx.globalAlpha = 0.72;
            ctx.fill();
            ctx.globalAlpha = 1;
          });
        }

        // Cross-links between adjacent thematic hubs
        for (let i = 0; i < clusterNodes.length; i++) {
          const a = clusterNodes[i];
          const b = clusterNodes[(i + 1) % clusterNodes.length];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = 'rgba(160,150,140,0.18)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Center Author Node
        ctx.beginPath();
        ctx.arc(cx, cy, 42, 0, Math.PI * 2);
        ctx.fillStyle = '#9b2b20';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('HTET (ထက်)', cx, cy);

        // Cluster Hub Circles
        for (const node of clusterNodes) {
          const isSel = node.id === selectedId;
          ctx.beginPath();
          ctx.arc(node.x, node.y, isSel ? node.r + 4 : node.r, 0, Math.PI * 2);
          ctx.fillStyle = node.color;
          ctx.fill();
          if (isSel) {
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(String(node.articles.length), node.x, node.y - 6);
          ctx.font = '10px sans-serif';
          ctx.fillText(node.id.split(' ')[0], node.x, node.y + 8);
        }
      };

      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = w / Math.max(1, rect.width);
        const scaleY = h / Math.max(1, rect.height);
        const mx = (e.clientX - rect.left) * scaleX;
        const my = (e.clientY - rect.top) * scaleY;
        const hit = clusterNodes.find(n => Math.hypot(mx - n.x, my - n.y) <= n.r + 10);
        if (hit) inspectCluster(hit);
      });

      if (pills) {
        pills.innerHTML = clusterNodes.map(n => `
          <button type="button" data-map-cluster="${esc(n.id)}" class="px-3 py-1 rounded-full border border-hairline bg-cream/75 hover:border-vermilion font-semibold cursor-pointer" style="color:${n.color}">● ${esc(n.label)} (${n.articles.length})</button>`).join('');
        pills.querySelectorAll('[data-map-cluster]').forEach(btn => {
          btn.addEventListener('click', () => {
            const hit = clusterNodes.find(n => n.id === btn.dataset.mapCluster);
            if (hit) inspectCluster(hit);
          });
        });
      }

      document.getElementById('hub-map-reset-btn')?.addEventListener('click', () => {
        inspectCluster(clusterNodes[0]);
      });

      inspectCluster(clusterNodes[0]);
    };

    const renderNewsletterTab = () => {
      const previewList = document.getElementById('hub-digest-preview-list');
      if (previewList) {
        previewList.innerHTML = articles.slice(0, 5).map((a, i) => `
          <a href="article.html?id=${encodeURIComponent(a.id)}" class="block p-3 rounded-2xl bg-cream/70 dark:bg-stone-800/60 border border-hairline hover:border-vermilion">
            <div class="flex items-center justify-between text-[10px] font-mono text-muted">
              <span>Issue #${i + 1} · ${esc(a.category_en || 'Essay')}</span>
              <span>${esc(a.date || '')}</span>
            </div>
            <div class="font-serif-editorial text-base font-bold text-charcoal mt-0.5">${esc(pickTitle(a))}</div>
          </a>`).join('');
      }
    };

    const refreshAll = () => {
      refreshAccountBanner();
      renderLibraryTab();
      renderNotesTab();
      renderPathsTab();
      renderAudioTab();
      renderHistoryTab();
      renderNewsletterTab();
    };

    // Wire Tabs
    const switchTab = (tabName) => {
      document.querySelectorAll('.hub-tab-btn').forEach(btn => {
        const active = btn.dataset.hubTab === tabName;
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        btn.className = active
          ? 'hub-tab-btn px-3.5 py-2 rounded-full bg-vermilion text-white font-semibold shrink-0 cursor-pointer flex items-center gap-1.5'
          : 'hub-tab-btn px-3.5 py-2 rounded-full bg-cream dark:bg-stone-800 border border-hairline text-charcoal font-medium shrink-0 cursor-pointer flex items-center gap-1.5';
      });
      document.querySelectorAll('.hub-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById(`panel-${tabName}`)?.classList.remove('hidden');
      if (tabName === 'map') renderKnowledgeMap();
    };

    document.querySelectorAll('.hub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.hubTab;
        if (history.replaceState) history.replaceState(null, '', `#${t}`);
        switchTab(t);
      });
    });

    // Wire Account Studio Buttons
    document.getElementById('hub-login-btn')?.addEventListener('click', () => {
      document.getElementById('htet-header-tg-profile-btn')?.click();
    });
    document.getElementById('hub-edit-profile-btn')?.addEventListener('click', () => {
      const ed = document.getElementById('hub-profile-editor');
      if (!ed) return;
      const prefs = account.getLocalPrefs();
      document.getElementById('hub-prof-name').value = prefs.displayName || account.getState().profile?.displayName || '';
      document.getElementById('hub-prof-email').value = prefs.email || account.getState().profile?.email || '';
      document.getElementById('hub-prof-bio').value = prefs.bio || account.getState().profile?.bio || '';
      ed.classList.toggle('hidden');
    });
    document.getElementById('hub-save-prof-btn')?.addEventListener('click', async () => {
      const displayName = document.getElementById('hub-prof-name')?.value.trim() || '';
      const email = document.getElementById('hub-prof-email')?.value.trim() || '';
      const bio = document.getElementById('hub-prof-bio')?.value.trim() || '';
      account.setLocalPrefs({ displayName, email, bio, digestEnabled: Boolean(email) });
      if (account.getState().authenticated) {
        await account.syncToCloud({ displayName, email, bio, digestEnabled: Boolean(email) }).catch(() => {});
      } else if (email) {
        await account.subscribeNewsletter({ email, name: displayName, lang: langCode() }).catch(() => {});
      }
      document.getElementById('hub-profile-editor')?.classList.add('hidden');
      refreshAll();
      window.HtetUI?.showToast?.('Reader Profile saved & synced ✓');
    });
    document.getElementById('hub-export-json-btn')?.addEventListener('click', () => {
      account.exportAccountJson();
      window.HtetUI?.showToast?.('📦 Reader Account backup JSON downloaded');
    });

    // Notes Controls
    document.getElementById('hub-notes-search')?.addEventListener('input', renderNotesTab);
    document.getElementById('hub-add-note-btn')?.addEventListener('click', () => {
      const noteText = window.prompt('သုတေသန မှတ်စု ထည့်ပါ (Quick Study Note):');
      if (!noteText || !noteText.trim()) return;
      const defaultArtId = account.getReadingHistory()[0]?.id || articles[0]?.id || 'general';
      const cur = account.getAllNotesMap()[defaultArtId] || [];
      cur.unshift({ quote: '', note: noteText.trim(), createdAt: Date.now() });
      account.saveArticleNotes(defaultArtId, cur);
      refreshAll();
    });
    document.getElementById('hub-export-notes-md-btn')?.addEventListener('click', () => {
      const notes = account.getAllNotesFlat();
      if (!notes.length) return window.HtetUI?.showToast?.('မှတ်စု မရှိသေးပါ');
      const md = ['# Htet Official — All Reader Highlights & Notes', `Exported: ${new Date().toISOString()}`, '']
        .concat(notes.map(n => `## ${articleById.get(n.articleId) ? pickTitle(articleById.get(n.articleId)) : n.articleId}\n${n.quote ? `> ${n.quote}\n\n` : ''}${n.note || ''}\n`))
        .join('\n');
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `htet-all-highlights-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    });

    // Clear History
    document.getElementById('hub-clear-history-btn')?.addEventListener('click', () => {
      if (!window.confirm('ဖတ်ရှုမှုမှတ်တမ်းအားလုံး ရှင်းလင်းမည်လား?')) return;
      account.clearReadingHistory();
      refreshAll();
    });

    // Newsletter Submit & Unsubscribe
    const newsForm = document.getElementById('hub-newsletter-form');
    const newsStatus = document.getElementById('hub-news-status');
    newsForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('hub-news-email')?.value.trim() || '';
      const name = document.getElementById('hub-news-name')?.value.trim() || '';
      const frequency = document.getElementById('hub-news-freq')?.value || 'monthly';
      const topics = Array.from(document.querySelectorAll('.hub-news-topic:checked')).map(c => c.value);
      try {
        await account.subscribeNewsletter({ email, name, lang: langCode(), topics, frequency, action: 'subscribe' });
        if (newsStatus) {
          newsStatus.textContent = '✓ Newsletter တွင် စာရင်းသွင်းပြီးပါပြီ (Subscribed successfully)';
          newsStatus.className = 'text-xs font-semibold text-emerald-700 dark:text-emerald-300';
        }
      } catch (err) {
        if (newsStatus) {
          newsStatus.textContent = `⚠ ${err.message}`;
          newsStatus.className = 'text-xs font-semibold text-rose-600';
        }
      }
    });
    document.getElementById('hub-news-unsub-btn')?.addEventListener('click', async () => {
      const email = document.getElementById('hub-news-email')?.value.trim() || '';
      if (!email) return;
      try {
        await account.subscribeNewsletter({ email, action: 'unsubscribe' });
        if (newsStatus) {
          newsStatus.textContent = 'Unsubscribed cleanly.';
          newsStatus.className = 'text-xs font-semibold text-muted';
        }
      } catch (err) {
        if (newsStatus) newsStatus.textContent = `⚠ ${err.message}`;
      }
    });

    refreshAll();
    const initialTab = (window.location.hash || '').replace(/^#/, '');
    if (['library', 'highlights', 'paths', 'audio', 'history', 'map', 'newsletter'].includes(initialTab)) {
      switchTab(initialTab);
    }

    window.addEventListener('htet:reader-profile', (ev) => {
      if (ev.detail) {
        account.mergeFromCloudProfile(ev.detail);
        refreshAll();
      }
    });
    window.addEventListener('langchange', refreshAll);
  }

  document.addEventListener('DOMContentLoaded', initReaderHub);
})();
