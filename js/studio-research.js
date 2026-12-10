/**
 * Htet Official Studio — Research Citations (APA/MLA/Chicago/Harvard/BibTeX),
 * Word-Level Version Diff, TOC Extraction & Link Harvesting.
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatAuthors(c) {
    if (c.author) return String(c.author).trim();
    if (Array.isArray(c.authors) && c.authors.length) {
      return c.authors.map(a => {
        const g = (a.given || '').trim();
        const f = (a.family || '').trim();
        return g ? `${f}, ${g[0]}.` : f;
      }).join(', ');
    }
    return 'Unknown Author';
  }

  function formatCitation(c, style = 'apa') {
    const auth = formatAuthors(c);
    const year = String(c.year || 'n.d.').trim();
    const title = String(c.title || 'Untitled').trim();
    const venue = String(c.venue || c.journal || c.publisher || '').trim();
    const link = String(c.url || (c.doi ? `https://doi.org/${c.doi}` : '')).trim();
    const st = String(style || 'apa').toLowerCase();

    if (st === 'mla') {
      return `${auth}. "${title}."${venue ? ` ${venue},` : ''} ${year}.${link ? ` ${link}.` : ''}`.replace(/\s+/g, ' ').trim();
    }
    if (st === 'chicago') {
      return `${auth}. ${year}. "${title}."${venue ? ` ${venue}.` : ''}${link ? ` ${link}.` : ''}`.replace(/\s+/g, ' ').trim();
    }
    if (st === 'harvard') {
      return `${auth} (${year}) '${title}',${venue ? ` ${venue}.` : ''}${link ? ` Available at: ${link}.` : ''}`.replace(/\s+/g, ' ').trim();
    }
    if (st === 'bibtex') {
      const key = `${auth.split(/[,\s]+/)[0].toLowerCase().replace(/[^a-z0-9]/g, '') || 'ref'}${year}`;
      return `@article{${key}, author={${auth}}, title={${title}}, journal={${venue || 'Archive'}}, year={${year}}${c.doi ? `, doi={${c.doi}}` : ''}${link ? `, url={${link}}` : ''}}`;
    }
    // APA 7th default
    return `${auth} (${year}). ${title}.${venue ? ` ${venue}.` : ''}${link ? ` ${link}` : ''}`.replace(/\s+/g, ' ').trim();
  }

  function parseBibtex(raw) {
    const out = [];
    const entries = String(raw || '').split(/@(?=\w+\s*\{)/g).filter(s => s.trim());
    for (const entry of entries) {
      const getField = (name) => {
        const m = entry.match(new RegExp(`${name}\\s*=\\s*[{\"]([\\s\\S]*?)[}\"](?=\\s*,|\\s*\\})`, 'i'));
        return m ? m[1].replace(/\s+/g, ' ').trim() : '';
      };
      const title = getField('title');
      if (!title) continue;
      out.push({
        author: getField('author') || 'Author',
        year: getField('year') || 'n.d.',
        title,
        venue: getField('journal') || getField('publisher') || getField('booktitle') || '',
        doi: getField('doi'),
        url: getField('url')
      });
    }
    return out;
  }

  function exportBibtexFromLines(lines) {
    return (lines || []).filter(Boolean).map((line, idx) => {
      const m = line.match(/^(.+?)\s*\((\d{4}|n\.d\.)\)\.\s*(.+)$/i);
      const author = m ? m[1].trim() : 'Author';
      const year = m ? m[2].trim() : '2026';
      const rest = m ? m[3].trim() : line;
      const key = `htetref${idx + 1}_${year}`;
      return `@misc{${key},\n  author = {${author}},\n  year = {${year}},\n  title = {${rest.replace(/[{}]/g, '')}}\n}`;
    }).join('\n\n');
  }

  function stripHtml(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(html || '');
    return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function wordDiffHtml(oldText, newText) {
    const a = stripHtml(oldText).split(/\s+/).filter(Boolean).slice(0, 450);
    const b = stripHtml(newText).split(/\s+/).filter(Boolean).slice(0, 450);
    const n = a.length, m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const parts = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { parts.push(esc(a[i])); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { parts.push(`<span class="studio-diff-del">${esc(a[i++])}</span>`); }
      else { parts.push(`<span class="studio-diff-add">${esc(b[j++])}</span>`); }
    }
    while (i < n) parts.push(`<span class="studio-diff-del">${esc(a[i++])}</span>`);
    while (j < m) parts.push(`<span class="studio-diff-add">${esc(b[j++])}</span>`);
    return parts.join(' ');
  }

  function slugifyHeading(text, idx) {
    const ascii = String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]+/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 48);
    return ascii ? `sec-${idx + 1}-${ascii}` : `sec-${idx + 1}`;
  }

  function extractOutline(html, maxDepth = 6) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    const raw = headings.map((h, idx) => ({
      level: Number(h.tagName.slice(1)),
      text: (h.textContent || '').replace(/\s+/g, ' ').trim(),
      id: h.id || '',
      index: idx
    })).filter(h => h.text && h.level <= maxDepth);

    if (!raw.length) return [];
    const minLevel = Math.min(...raw.map(h => h.level));
    const counters = [0, 0, 0, 0, 0, 0];
    let prevRel = 0;

    return raw.map((h, idx) => {
      const rel = Math.max(0, Math.min(5, h.level - minLevel));
      counters[rel] += 1;
      for (let d = rel + 1; d < counters.length; d++) counters[d] = 0;
      const number = counters.slice(0, rel + 1).filter(n => n > 0).join('.');
      const skippedLevel = idx > 0 && rel > prevRel + 1;
      prevRel = rel;
      return {
        level: h.level,
        relDepth: rel,
        number,
        text: h.text,
        id: h.id || slugifyHeading(h.text, idx),
        index: h.index,
        skippedLevel
      };
    });
  }

  function extractDocumentStats(html) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    return {
      paragraphs: doc.querySelectorAll('p').length,
      tables: doc.querySelectorAll('table').length,
      images: doc.querySelectorAll('img').length,
      lists: doc.querySelectorAll('ul, ol').length,
      links: doc.querySelectorAll('a[href]').length,
      footnotes: doc.querySelectorAll('.footnote-ref, .studio-footnotes li').length
    };
  }

  function extractLinks(html) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    const urls = new Set();
    doc.querySelectorAll('a[href], img[src], audio[src], video[src]').forEach(el => {
      const val = (el.getAttribute('href') || el.getAttribute('src') || '').trim();
      if (val && !val.startsWith('#') && !val.startsWith('data:') && !val.startsWith('mailto:')) {
        urls.add(val);
      }
    });
    return Array.from(urls);
  }

  function parseReferenceItem(rawLine, idx = 0) {
    const cleanRaw = String(rawLine || '').replace(/^\[\d+\]\s*|^\d+\.\s*/, '').replace(/\s+/g, ' ').trim();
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

    // Build concise short author label: "Butler, J." -> "Butler", "tvN" -> "tvN", "A & B" -> "A & B"
    let shortAuthor = author;
    if (/^[A-Za-z\u00C0-\u024F\s.,&'’-]+$/.test(author)) {
      const parts = author.split(/\s*,\s*&?\s*|\s+&\s+/).map(s => s.trim()).filter(Boolean);
      const isInitials = (s) => /^[A-Z]\.?(?:\s*[A-Z]\.?)*$/.test(s.trim());
      const surnames = parts.filter(p => !isInitials(p)).map(p => p.replace(/[.,]+$/, ''));
      if (surnames.length === 1) shortAuthor = surnames[0];
      else if (surnames.length === 2) shortAuthor = `${surnames[0]} & ${surnames[1]}`;
      else if (surnames.length > 2) shortAuthor = `${surnames[0]} et al.`;
    } else if (author.length > 24) {
      shortAuthor = author.slice(0, 22).trim() + '…';
    }

    // Split title vs publisher/journal carefully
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
  }

  function findBestCitationMatch(parsedRefs, authorStr, yearStr) {
    const cleanA = String(authorStr || '').toLowerCase().replace(/[&,\-.]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = cleanA.split(' ').filter(w => w.length > 2);
    const y4 = (String(yearStr || '').match(/\d{4}/) || [''])[0];
    let best = -1, bestScore = 0;
    parsedRefs.forEach((p, idx) => {
      const hay = p.raw.toLowerCase();
      let score = 0;
      if (y4 && hay.includes(y4)) score += 5;
      words.forEach(w => { if (hay.includes(w)) score += 3; });
      if (score > bestScore && score >= 5) { bestScore = score; best = idx; }
    });
    return best;
  }

  function autoLinkCitationsInHtml(html, references = []) {
    const refs = (Array.isArray(references) ? references : []).map((r, i) => parseReferenceItem(r, i));
    if (!refs.length) return { html: String(html || ''), linkedCount: 0 };

    const doc = new DOMParser().parseFromString(`<div id="cite-root">${html || ''}</div>`, 'text/html');
    const root = doc.getElementById('cite-root');
    if (!root) return { html: String(html || ''), linkedCount: 0 };

    // 1. Refresh already linked inline citation pills
    let linkedCount = 0;
    root.querySelectorAll('a.studio-inline-cite[data-cite-idx]').forEach(a => {
      const n = parseInt(a.getAttribute('data-cite-idx') || '0', 10);
      if (n >= 1 && n <= refs.length) {
        const p = refs[n - 1];
        a.setAttribute('href', `#cite-${n}`);
        a.setAttribute('title', `${p.author}${p.year ? ` (${p.year})` : ''} — ${p.title}`);
        a.innerHTML = `<span class="cite-author-chip">${esc(p.shortBadge)}</span><sup class="cite-num-sup">[${n}]</sup>`;
        linkedCount++;
      }
    });

    // 2. Link plain-text [14] or (Butler, 1990) occurrences
    const citeRegex = /\(([A-Za-z\s.,&'\-–]+?),\s*(\d{4}[a-z]?)\)|\[(\d{1,3})\]/g;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName.toLowerCase();
        if (['script', 'style', 'pre', 'code', 'a', 'button', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)
          || parent.closest('.studio-inline-cite, .inline-citation-badge, .footnote-ref, .studio-footnotes')) {
          return NodeFilter.FILTER_REJECT;
        }
        citeRegex.lastIndex = 0;
        return node.nodeValue && citeRegex.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(textNode => {
      const txt = textNode.nodeValue;
      citeRegex.lastIndex = 0;
      const frag = doc.createDocumentFragment();
      let last = 0, m, changed = false;
      while ((m = citeRegex.exec(txt)) !== null) {
        if (m.index > last) frag.appendChild(doc.createTextNode(txt.slice(last, m.index)));
        let refIdx = -1;
        if (m[3]) {
          const num = parseInt(m[3], 10);
          if (num >= 1 && num <= refs.length) refIdx = num - 1;
        } else {
          refIdx = findBestCitationMatch(refs, m[1], m[2]);
        }
        if (refIdx !== -1) {
          const n = refIdx + 1;
          const p = refs[refIdx];
          const a = doc.createElement('a');
          a.className = 'studio-inline-cite';
          a.setAttribute('href', `#cite-${n}`);
          a.setAttribute('data-cite-idx', String(n));
          a.setAttribute('title', `${p.author}${p.year ? ` (${p.year})` : ''} — ${p.title}`);
          a.innerHTML = `<span class="cite-author-chip">${esc(p.shortBadge)}</span><sup class="cite-num-sup">[${n}]</sup>`;
          frag.appendChild(a);
          linkedCount++;
          changed = true;
        } else {
          frag.appendChild(doc.createTextNode(m[0]));
        }
        last = citeRegex.lastIndex;
      }
      if (!changed) return;
      if (last < txt.length) frag.appendChild(doc.createTextNode(txt.slice(last)));
      textNode.parentNode?.replaceChild(frag, textNode);
    });

    return { html: root.innerHTML, linkedCount };
  }

  const CATEGORY_TRANSLATIONS = [
    { en: 'film & media studies', mm: 'ရုပ်ရှင်နှင့် မီဒီယာလေ့လာရေး', key: 'gender' },
    { en: 'gender studies', mm: 'ကျား၊မ တန်းတူရေးနှင့် ဖီမင်နစ်အမြင်', key: 'gender' },
    { en: 'gender & sexuality', mm: 'ကျား၊မ တန်းတူရေးနှင့် ဖီမင်နစ်အမြင်', key: 'gender' },
    { en: 'feminist media studies', mm: 'ဖီမင်နစ် မီဒီယာလေ့လာရေး', key: 'gender' },
    { en: 'lgbtq+ and queer studies', mm: 'LGBTQ+ နှင့် Queer လေ့လာရေး', key: 'gender' },
    { en: 'cultural studies', mm: 'ယဉ်ကျေးမှုလေ့လာရေး', key: 'research' },
    { en: 'korean drama reviews', mm: 'ကိုရီးယားဒရာမာ ဝေဖန်သုံးသပ်ချက်', key: 'gender' },
    { en: 'politics & rights', mm: 'နိုင်ငံရေးနှင့် လူ့အခွင့်အရေး', key: 'human-rights' },
    { en: 'political philosophy', mm: 'နိုင်ငံရေးဒဿနိကဗေဒ', key: 'philosophy' },
    { en: 'health, neuroscience & science', mm: 'ကျန်းမာရေး၊ အာရုံကြောနှင့် သိပ္ပံ', key: 'research' },
    { en: 'literature, poetry & essays', mm: 'စာပေ၊ ကဗျာနှင့် အက်ဆေး', key: 'poetry' }
  ];

  function parseHumanDateToIso(raw) {
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const ms = Date.parse(s);
    if (!Number.isFinite(ms)) return '';
    const d = new Date(ms);
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function extractManuscriptFromBody(htmlMm = '', htmlEn = '') {
    const doc = new DOMParser().parseFromString(`<div id="ext-root">${htmlMm || htmlEn || ''}</div>`, 'text/html');
    const root = doc.getElementById('ext-root');
    if (!root) return { extractedFields: {}, removeIndices: [] };

    let blocks = Array.from(root.children);
    if (blocks.length === 1 && blocks[0].tagName === 'DIV') {
      blocks = Array.from(blocks[0].children);
    }
    const res = {
      titleMm: '',
      titleEn: '',
      author: '',
      articleType: '',
      discipline: '',
      languageLabel: '',
      manuscriptDateIso: '',
      publicationStatus: '',
      publicationVenue: '',
      pubVersion: '',
      peerReviewStatus: '',
      doiIssn: '',
      funding: '',
      publicationHistory: '',
      abstractMm: '',
      abstractEn: '',
      methodologyMm: '',
      methodologyEn: '',
      categoryPrimary: '',
      categoryMm: '',
      categoryEn: '',
      categoryKey: '',
      secondaryCategories: [],
      tags: [],
      references: [],
      extractedBlockCount: 0
    };

    const removeSet = new Set();
    let section = 'body';
    const methHtmlParts = [];
    const methPlainLines = [];

    const methSectionHeadingRe = /^(?:Research Methodology|Methodology|Research Design|Research Methods|Analytical Methods|Research Questions|Theoretical Framework|Conceptual Framework|Data Sources|Research Limitations|Scope and Limitations|သုတေသနလေ့လာမှုနည်းလမ်း|သုတေသန\s*နည်းလမ်း|သုတေသန\s*နည်းစနစ်|အသုံးပြုထားသော\s*လေ့လာမှုနည်းလမ်းများ|လေ့လာမှုနည်းလမ်းများ|သီအိုရီဆိုင်ရာ\s*အခြေခံများ|အချက်အလက်ရင်းမြစ်များ|လေ့လာမှု၏\s*အကန့်အသတ်များ|သုတေသနမေးခွန်းများ)(?:\s*\([^)]+\))?\s*[:：]?$/i;
    const methSubHeadingRe = /(?:Research Design|Research Questions|Research Methods|Analytical Methods|Theoretical Framework|Conceptual Framework|Data Sources|Limitations|Ethical|Scope|သုတေသနမေးခွန်း|သုတေသနလေ့လာမှု|လေ့လာမှုနည်းလမ်း|သီအိုရီဆိုင်ရာ|အချက်အလက်ရင်းမြစ်|အကန့်အသတ်|ကျင့်ဝတ်)/i;
    const kvRe = /^(Article Title|Title\s*\(MM\)|English Title|Title\s*\(EN\)|Author|Article Type|Discipline|Language|Manuscript Date|Date|Publication Status|Publication Venue|Version|Peer Review Status|DOI\s*\/?\s*ISSN|Funding|Publication History|Secondary Categories|Primary Category)\s*[:：]\s*(.*)$/i;
    const isTopHeading = (el, txt) => /^h[123]$/i.test(el.tagName) || (el.tagName === 'P' && txt.length < 95 && el.querySelector('strong,b') && (el.textContent.trim() === el.querySelector('strong,b')?.textContent?.trim()));
    const isKnownStandaloneCategory = (el, txt) => {
      if (!txt || txt.length > 68 || /[။.!?]/.test(txt)) return false;
      if (!/^(?:P|H[1-6]|DIV|SPAN)$/i.test(el.tagName)) return false;
      const low = txt.toLowerCase();
      return CATEGORY_TRANSLATIONS.some(c => c.en === low || c.mm === txt);
    };

    blocks.forEach((el, idx) => {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt) return;

      // Detect section transitions (supports both headings and orphan blocks left from prior import!)
      const isHeadingTag = /^h[1-6]$/i.test(el.tagName);
      const headingLike = isTopHeading(el, txt) || methSectionHeadingRe.test(txt) || (/^p$/i.test(el.tagName) && /^(Publication History\s*\/?\s*Journal|Category|Categories|Tags|Keywords|References|Bibliography|Works Cited|ကိုးကားချက်များ|ကျမ်းကိုးစာရင်း)\s*[:：]?$/i.test(txt));

      // Also catch orphan methodology start if the Research Methodology heading was previously stripped
      const isOrphanMethodStart = section === 'body' && (
        methSectionHeadingRe.test(txt)
        || /^(?:Research Design\s*:|Research Questions\b|သုတေသနလေ့လာမှုနည်းလမ်း|သုတေသနမေးခွန်းများ|အသုံးပြုထားသော\s*လေ့လာမှုနည်းလမ်းများ|သီအိုရီဆိုင်ရာ\s*အခြေခံများ|အချက်အလက်ရင်းမြစ်များ|လေ့လာမှု၏\s*အကန့်အသတ်များ)/i.test(txt)
        || /^(?:Narrative Analysis|Character Analysis|Thematic Analysis|Feminist Media Analysis|Queer Reading|Comparative Analysis|Limited Audience Reception Analysis|Discourse Analysis|Content Analysis)\s*[—–\-:]/i.test(txt)
        || /^ဤဆောင်းပါးသည်\s*(?:အရေအတွက်အခြေပြု|အရည်အသွေးအခြေပြု|စနစ်တကျ\s*အပိုင်းအားလုံးကို).*(?:လေ့လာမှု|သုတေသန)/i.test(txt)
      );

      // Catch orphan Category line right above "Secondary Categories:" OR standalone exact known Category block (e.g., "Film & Media Studies")
      const nextTxt = blocks[idx + 1] ? (blocks[idx + 1].textContent || '').replace(/\s+/g, ' ').trim() : '';
      if ((section === 'body' || section === 'methodology' || section === 'pubinfo') && (
        (/^Secondary Categories\s*[:：]/i.test(nextTxt) && txt.length < 70)
        || (isKnownStandaloneCategory(el, txt) && (section !== 'body' || idx >= Math.max(0, blocks.length - 25) || idx >= Math.floor(blocks.length * 0.65)))
      )) {
        res.categoryPrimary = txt;
        removeSet.add(idx);
        section = 'category';
        return;
      }

      if (headingLike || isOrphanMethodStart) {
        if (methSectionHeadingRe.test(txt) || /^(?:Research Methodology|Methodology|သုတေသနလေ့လာမှုနည်းလမ်း|သုတေသန\s*နည်းစနစ်|Research Design\s*:|သုတေသနမေးခွန်းများ|Research Questions|အသုံးပြုထားသော\s*လေ့လာမှုနည်းလမ်းများ|လေ့လာမှုနည်းလမ်းများ|သီအိုရီဆိုင်ရာ\s*အခြေခံများ|အချက်အလက်ရင်းမြစ်များ|လေ့လာမှု၏\s*အကန့်အသတ်များ)/i.test(txt) || isOrphanMethodStart) {
          section = 'methodology';
          removeSet.add(idx);
          // Preserve subsection headings and substantive lines inside methodology (skip only bare top banner)
          if (!/^(?:Research Methodology|Methodology|သုတေသန\s*နည်းစနစ်)\s*[:：]?$/i.test(txt)) {
            methPlainLines.push(txt);
            methHtmlParts.push(el.outerHTML);
          }
          return;
        }
        if (/^(?:Publication History\s*\/?\s*Journal|Publication Information|Journal Metadata)\b/i.test(txt)) {
          section = 'pubinfo';
          removeSet.add(idx);
          return;
        }
        if (/^(?:Category|Categories|ကဏ္ဍ)\s*$/i.test(txt)) {
          section = 'category';
          removeSet.add(idx);
          return;
        }
        if (/^(?:Tags|Article Tags)\s*$/i.test(txt)) {
          section = 'tags';
          removeSet.add(idx);
          return;
        }
        if (/^(?:References|Bibliography|Works Cited|ကိုးကားချက်များ|ကျမ်းကိုးစာရင်း)\s*[:：]?$/i.test(txt)) {
          section = 'references';
          removeSet.add(idx);
          return;
        }
        // Only exit methodology if a genuine numbered chapter/essay section appears (not methodology subsections!)
        if (isHeadingTag && !(section === 'methodology' && methSubHeadingRe.test(txt))) {
          section = 'body';
        }
      }

      // Parse explicit Key: Value metadata regardless of whether under pubinfo or inline
      const kv = txt.match(kvRe);
      if (kv) {
        const key = kv[1].toLowerCase().replace(/\s+/g, ' ');
        const val = kv[2].trim();
        removeSet.add(idx);
        if (key === 'article title' || key === 'title (mm)') { if (val) res.titleMm = val; return; }
        if (key === 'english title' || key === 'title (en)') { if (val) res.titleEn = val; return; }
        if (key === 'author') { if (val) res.author = val; return; }
        if (key === 'article type') { if (val) res.articleType = val; return; }
        if (key === 'discipline') { if (val) res.discipline = val; return; }
        if (key === 'language') { if (val) res.languageLabel = val; return; }
        if (key === 'manuscript date' || (section === 'pubinfo' && key === 'date')) {
          const iso = parseHumanDateToIso(val);
          if (iso) res.manuscriptDateIso = iso;
          return;
        }
        if (key === 'publication status') { if (val) res.publicationStatus = val; return; }
        if (key === 'publication venue') { if (val) res.publicationVenue = val; return; }
        if (key === 'version') { if (val) res.pubVersion = val; return; }
        if (key === 'peer review status') { if (val) res.peerReviewStatus = val; return; }
        if (key.startsWith('doi')) { if (val) res.doiIssn = val; return; }
        if (key === 'funding') { if (val) res.funding = val; return; }
        if (key === 'publication history') { if (val) res.publicationHistory = val; return; }
        if (key === 'primary category') { if (val) res.categoryPrimary = val; return; }
        if (key === 'secondary categories') {
          if (val) res.secondaryCategories = val.split(/[,၊]+/).map(s => s.trim()).filter(Boolean);
          return;
        }
      }

      if (section === 'methodology') {
        removeSet.add(idx);
        methHtmlParts.push(el.outerHTML);
        if (/^(UL|OL)$/i.test(el.tagName)) {
          Array.from(el.querySelectorAll('li')).forEach((li, liIdx) => {
            const t = (li.textContent || '').replace(/\s+/g, ' ').trim();
            if (t) methPlainLines.push(`${el.tagName === 'OL' ? `${liIdx + 1}.` : '•'} ${t}`);
          });
        } else {
          methPlainLines.push(txt);
        }
        return;
      }

      if (section === 'pubinfo') {
        removeSet.add(idx);
        if (txt && !kv) {
          res.publicationHistory = res.publicationHistory ? `${res.publicationHistory}\n${txt}` : txt;
        }
        return;
      }

      if (section === 'category') {
        removeSet.add(idx);
        if (!res.categoryPrimary) res.categoryPrimary = txt;
        else res.secondaryCategories.push(...txt.split(/[,၊]+/).map(s => s.trim()).filter(Boolean));
        return;
      }

      if (section === 'tags') {
        removeSet.add(idx);
        res.tags.push(...txt.split(/[,၊]+/).map(s => s.trim()).filter(Boolean));
        return;
      }

      if (section === 'references') {
        removeSet.add(idx);
        if (/^(OL|UL)$/i.test(el.tagName)) {
          Array.from(el.querySelectorAll('li')).forEach(li => {
            const t = (li.textContent || '').replace(/\s+/g, ' ').trim();
            if (t.length > 4) res.references.push(t.replace(/^\[\d+\]\s*|^\d+\.\s*/, ''));
          });
        } else if (txt.length > 4) {
          res.references.push(txt.replace(/^\[\d+\]\s*|^\d+\.\s*/, ''));
        }
      }
    });

    if (methPlainLines.length) {
      const joined = methPlainLines.join('\n');
      const hasMm = /[\u1000-\u109F]/.test(joined);
      if (hasMm) res.methodologyMm = joined;
      else res.methodologyEn = joined;
      res.methodologyHtml = methHtmlParts.join('\n');
    }

    if (res.categoryPrimary) {
      const low = res.categoryPrimary.toLowerCase();
      const hit = CATEGORY_TRANSLATIONS.find(c => c.en === low || c.mm === res.categoryPrimary);
      if (hit) {
        res.categoryMm = hit.mm;
        res.categoryEn = hit.en.replace(/\b\w/g, m => m.toUpperCase()).replace('& Media', '& Media');
        res.categoryKey = hit.key;
      } else if (/[\u1000-\u109F]/.test(res.categoryPrimary)) {
        res.categoryMm = res.categoryPrimary;
      } else {
        res.categoryEn = res.categoryPrimary;
        if (/gender|queer|feminis|film|media|drama/i.test(low)) res.categoryKey = 'gender';
        else if (/human|rights|politic/i.test(low)) res.categoryKey = 'human-rights';
        else if (/philosoph/i.test(low)) res.categoryKey = 'philosophy';
        else if (/poet|literat/i.test(low)) res.categoryKey = 'poetry';
        else res.categoryKey = 'research';
      }
    }

    // Build clean body HTML without redundant extracted sections
    const remainingNodes = blocks.filter((_, idx) => !removeSet.has(idx)).map(el => el.outerHTML);
    res.cleanedHtml = remainingNodes.join('\n');
    res.extractedBlockCount = removeSet.size;
    return res;
  }

  global.HtetStudioResearch = {
    formatCitation,
    parseBibtex,
    exportBibtexFromLines,
    parseReferenceItem,
    autoLinkCitationsInHtml,
    extractManuscriptFromBody,
    wordDiffHtml,
    extractOutline,
    extractDocumentStats,
    extractLinks,
    stripHtml
  };
})(window);
