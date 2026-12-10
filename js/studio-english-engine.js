/**
 * Htet Studio — Instant Offline English, Academic Style, UK/US Consistency,
 * Myanmar-English Parity, Semantic Matching & AI Supervisor Audit Engine.
 * Runs 100% deterministically in-browser (0ms) with optional upgrade from Mac Bridge
 * (Harper WASM, LanguageTool HTTP, Vale CLI, and BGE-M3 Ollama embeddings).
 */
(function (global) {
  'use strict';

  // Verified British (en-GB) <-> American (en-US) academic/editorial pairs
  const UK_US_PAIRS = [
    ['analyse', 'analyze'], ['analysed', 'analyzed'], ['analyses', 'analyzes'], ['analysing', 'analyzing'],
    ['apologise', 'apologize'], ['behaviour', 'behavior'], ['behaviours', 'behaviors'], ['behavioural', 'behavioral'],
    ['catalogue', 'catalog'], ['catalogues', 'catalogs'], ['categorise', 'categorize'], ['categorised', 'categorized'],
    ['centre', 'center'], ['centres', 'centers'], ['centred', 'centered'], ['characterise', 'characterize'],
    ['colour', 'color'], ['colours', 'colors'], ['coloured', 'colored'], ['colonise', 'colonize'],
    ['colonisation', 'colonization'], ['conceptualise', 'conceptualize'], ['criticise', 'criticize'], ['criticised', 'criticized'],
    ['defence', 'defense'], ['dialogue', 'dialog'], ['emphasise', 'emphasize'], ['emphasised', 'emphasized'],
    ['endeavour', 'endeavor'], ['enrol', 'enroll'], ['enrolment', 'enrollment'],
    ['favour', 'favor'], ['favours', 'favors'], ['favourable', 'favorable'], ['favourite', 'favorite'],
    ['flavour', 'flavor'], ['fulfil', 'fulfill'], ['fulfilled', 'fulfilled'],
    ['generalise', 'generalize'], ['generalisation', 'generalization'], ['globalisation', 'globalization'],
    ['grey', 'gray'], ['harbour', 'harbor'], ['honour', 'honor'], ['honoured', 'honored'], ['humour', 'humor'],
    ['idealise', 'idealize'], ['institutionalise', 'institutionalize'], ['judgement', 'judgment'],
    ['labour', 'labor'], ['labours', 'labors'], ['labelled', 'labeled'], ['labelling', 'labeling'],
    ['learnt', 'learned'], ['legalise', 'legalize'], ['licence', 'license'], ['litre', 'liter'],
    ['marginalise', 'marginalize'], ['marginalised', 'marginalized'], ['marginalisation', 'marginalization'],
    ['marvellous', 'marvelous'], ['metre', 'meter'], ['minimalise', 'minimalize'],
    ['mobilise', 'mobilize'], ['modernise', 'modernize'], ['modernisation', 'modernization'],
    ['modelling', 'modeling'], ['neighbour', 'neighbor'], ['neighbourhood', 'neighborhood'],
    ['normalise', 'normalize'], ['normalised', 'normalized'], ['normalisation', 'normalization'],
    ['offence', 'offense'], ['organisation', 'organization'], ['organisations', 'organizations'],
    ['organisational', 'organizational'], ['organise', 'organize'], ['organised', 'organized'],
    ['practise', 'practice'], ['pretence', 'pretense'], ['prioritise', 'prioritize'], ['prioritised', 'prioritized'],
    ['privatise', 'privatize'], ['programme', 'program'], ['programmes', 'programs'],
    ['rationalise', 'rationalize'], ['realise', 'realize'], ['realised', 'realized'], ['realisation', 'realization'],
    ['recognise', 'recognize'], ['recognised', 'recognized'], ['recognition', 'recognition'],
    ['rumour', 'rumor'], ['sceptic', 'skeptic'], ['sceptical', 'skeptical'], ['scepticism', 'skepticism'],
    ['skilful', 'skillful'], ['socialise', 'socialize'], ['specialise', 'specialize'], ['standardise', 'standardize'],
    ['summarised', 'summarized'], ['symbolise', 'symbolize'], ['systematise', 'systematize'],
    ['theatre', 'theater'], ['theorise', 'theorize'], ['theorised', 'theorized'],
    ['towards', 'toward'], ['travelled', 'traveled'], ['travelling', 'traveling'],
    ['urbanisation', 'urbanization'], ['utilise', 'utilize'], ['utilised', 'utilized'], ['utilisation', 'utilization'],
    ['valour', 'valor'], ['vigour', 'vigor'], ['visualise', 'visualize'], ['visualisation', 'visualization'],
    ['whilst', 'while'], ['amongst', 'among'], ['acknowledgement', 'acknowledgment'], ['ageing', 'aging'],
    ['cancelled', 'canceled'], ['cancelling', 'canceling'], ['counsellor', 'counselor']
  ];

  const UK_TO_US = new Map();
  const US_TO_UK = new Map();
  UK_US_PAIRS.forEach(([uk, us]) => {
    if (uk !== us) {
      UK_TO_US.set(uk, us);
      US_TO_UK.set(us, uk);
    }
  });

  const WORDY_ACADEMIC_RULES = [
    { re: /\bin order to\b/gi, suggest: 'to', note: 'Conciseness' },
    { re: /\bdue to the fact that\b/gi, suggest: 'because', note: 'Conciseness' },
    { re: /\bat this point in time\b/gi, suggest: 'currently / now', note: 'Conciseness' },
    { re: /\ba large number of\b/gi, suggest: 'many', note: 'Conciseness' },
    { re: /\bfor the purpose of\b/gi, suggest: 'for / to', note: 'Conciseness' },
    { re: /\bin the event that\b/gi, suggest: 'if', note: 'Conciseness' },
    { re: /\bwith regard to\b/gi, suggest: 'regarding', note: 'Conciseness' },
    { re: /\bit is important to note that\b/gi, suggest: '(omit filler & state directly)', note: 'Academic style' },
    { re: /\bneeds to be analyzed\b/gi, suggest: 'warrants analysis', note: 'Academic register' }
  ];

  const INFORMAL_CONTRACTIONS = /\b(don't|doesn't|didn't|can't|couldn't|won't|wouldn't|shouldn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|i'm|you're|we're|they're|it's|that's|there's)\b/gi;
  const WEAK_INTENSIFIERS = /\b(very|really|basically|literally|actually|totally|extremely|pretty much|kind of|sort of|a lot of)\b/gi;
  const HEDGING_MARKERS = /\b(suggests?|indicates?|argues?|demonstrates?|appears?|seems?|implies?|contends?|posits?|potentially|arguably|relatively|largely)\b/gi;
  const TRANSITION_MARKERS = /\b(however|nevertheless|nonetheless|consequently|furthermore|moreover|therefore|conversely|meanwhile|similarly|accordingly|in contrast|on the other hand|for instance)\b/gi;
  const PASSIVE_AUX_RE = /\b(is|are|was|were|be|been|being)\s+([a-z]+ed|shown|seen|given|taken|made|found|built|written|known|chosen|drawn|held|kept|left|led|lost|met|paid|put|read|said|sold|sent|set|spent|stood|taught|told|thought|understood|won)\b/gi;

  function htmlToPlainText(html) {
    if (!html) return '';
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
      return (doc.body.textContent || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function matchCase(source, target) {
    if (source.toUpperCase() === source) return target.toUpperCase();
    if (source[0] && source[0] === source[0].toUpperCase()) {
      return target.charAt(0).toUpperCase() + target.slice(1);
    }
    return target;
  }

  function countSyllables(word) {
    const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (w.length <= 3) return 1;
    const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const m = cleaned.match(/[aeiouy]{1,2}/g);
    return m ? Math.max(1, m.length) : 1;
  }

  function analyzeUkUsConsistency(text) {
    const ukHits = [];
    const usHits = [];
    const seenUk = new Map();
    const seenUs = new Map();
    const words = String(text || '').match(/\b[A-Za-z]{4,}\b/g) || [];

    for (const w of words) {
      const low = w.toLowerCase();
      if (UK_TO_US.has(low)) {
        seenUk.set(low, (seenUk.get(low) || 0) + 1);
      } else if (US_TO_UK.has(low)) {
        seenUs.set(low, (seenUs.get(low) || 0) + 1);
      }
    }

    for (const [k, count] of seenUk.entries()) ukHits.push({ word: k, counterpart: UK_TO_US.get(k), count });
    for (const [k, count] of seenUs.entries()) usHits.push({ word: k, counterpart: US_TO_UK.get(k), count });

    const ukTotal = ukHits.reduce((s, x) => s + x.count, 0);
    const usTotal = usHits.reduce((s, x) => s + x.count, 0);
    const dominant = ukTotal === 0 && usTotal === 0
      ? 'neutral'
      : ukTotal > usTotal ? 'en-GB' : usTotal > ukTotal ? 'en-US' : 'mixed';

    return {
      ukTotal,
      usTotal,
      ukHits,
      usHits,
      dominant,
      isMixed: ukTotal > 0 && usTotal > 0
    };
  }

  function convertHtmlUkUs(html, targetDialect = 'en-GB') {
    const map = targetDialect === 'en-GB' ? US_TO_UK : UK_TO_US;
    if (!html || typeof DOMParser === 'undefined') return { html: String(html || ''), changes: 0 };

    const doc = new DOMParser().parseFromString(`<div id="ukus-root">${html}</div>`, 'text/html');
    const root = doc.getElementById('ukus-root');
    if (!root) return { html: String(html || ''), changes: 0 };

    let changes = 0;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (['SCRIPT', 'STYLE', 'PRE', 'CODE', 'A'].includes(p.tagName) || p.closest('.studio-inline-cite')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const next = n.nodeValue.replace(/\b([A-Za-z]{4,})\b/g, (full) => {
        const rep = map.get(full.toLowerCase());
        if (!rep) return full;
        changes++;
        return matchCase(full, rep);
      });
      if (next !== n.nodeValue) n.nodeValue = next;
    }

    return { html: root.innerHTML, changes };
  }

  function lintEnglishProse(text) {
    const clean = String(text || '').trim();
    const ukUs = analyzeUkUsConsistency(clean);
    if (!clean) {
      return {
        empty: true,
        metrics: { words: 0, sentences: 0, avgSentenceLen: 0, fleschKincaid: 0, ttrPercent: 0, passiveCount: 0, hedgeCount: 0, transitionCount: 0 },
        issues: [],
        ukUs
      };
    }

    const sentences = clean.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/).filter(Boolean);
    const words = clean.match(/[A-Za-z0-9'’-]+/g) || [];
    const alphaWords = clean.match(/\b[A-Za-z]+\b/g) || [];
    const uniqueWords = new Set(alphaWords.map(w => w.toLowerCase()));
    const syllables = alphaWords.reduce((sum, w) => sum + countSyllables(w), 0);

    const wCount = Math.max(1, alphaWords.length);
    const sCount = Math.max(1, sentences.length);
    const avgLen = +(wCount / sCount).toFixed(1);
    const fkGrade = +Math.max(1, Math.min(24, (0.39 * (wCount / sCount) + 11.8 * (syllables / wCount) - 15.59))).toFixed(1);
    const ttr = +((uniqueWords.size / wCount) * 100).toFixed(1);

    const issues = [];
    const addIssue = (category, severity, message, sample = '') => {
      if (issues.length < 35) issues.push({ category, severity, message, sample });
    };

    // 1. Repeated adjacent words ("the the")
    const dupRe = /\b([A-Za-z]{2,})\s+\1\b/gi;
    let m;
    while ((m = dupRe.exec(clean)) !== null) {
      addIssue('Grammar', 'high', `Repeated word "${m[1]} ${m[1]}"`, m[0]);
    }

    // 2. Punctuation spacing & unclosed brackets
    if (/ +[,.;:!?]/.test(clean)) {
      addIssue('Punctuation', 'medium', 'Space found before punctuation mark (e.g., "word ,")');
    }
    const openParen = (clean.match(/\(/g) || []).length;
    const closeParen = (clean.match(/\)/g) || []).length;
    if (openParen !== closeParen) {
      addIssue('Punctuation', 'medium', `Unbalanced parentheses (${openParen} "(" vs ${closeParen} ")")`);
    }

    // 3. Long sentences (> 40 words)
    sentences.forEach((sent, idx) => {
      const sw = (sent.match(/\b[A-Za-z]+\b/g) || []).length;
      if (sw > 40) {
        addIssue('Readability', 'medium', `Sentence #${idx + 1} has ${sw} words (>40); consider splitting for academic clarity.`, sent.slice(0, 90) + '...');
      }
    });

    // 4. Wordy academic phrases (Vale-style)
    WORDY_ACADEMIC_RULES.forEach(rule => {
      const hit = clean.match(rule.re);
      if (hit) addIssue('Style', 'low', `${rule.note}: replace "${hit[0]}" (${hit.length}x) -> "${rule.suggest}"`);
    });

    // 5. Contractions in formal academic prose
    const contractions = clean.match(INFORMAL_CONTRACTIONS) || [];
    if (contractions.length) {
      addIssue('Tone', 'medium', `Informal contractions detected (${Array.from(new Set(contractions)).slice(0, 5).join(', ')}): expand for formal academic writing.`);
    }

    // 6. Weak intensifiers
    const weakHits = clean.match(WEAK_INTENSIFIERS) || [];
    if (weakHits.length >= 2) {
      addIssue('Vocabulary', 'low', `${weakHits.length} weak intensifiers/qualifiers (${Array.from(new Set(weakHits)).slice(0, 5).join(', ')}); consider stronger verbs or precise evidence.`);
    }

    // 7. Mixed UK / US spelling
    if (ukUs.isMixed) {
      const uks = ukUs.ukHits.slice(0, 4).map(x => x.word).join(', ');
      const uss = ukUs.usHits.slice(0, 4).map(x => x.word).join(', ');
      addIssue('UK/US Consistency', 'high', `Mixed British (${uks}) and American (${uss}) spelling detected. Click "Unify UK" or "Unify US" to standardize cleanly.`);
    }

    // 8. Passive voice & Argument transitions/hedges
    const passives = clean.match(PASSIVE_AUX_RE) || [];
    const hedges = clean.match(HEDGING_MARKERS) || [];
    const transitions = clean.match(TRANSITION_MARKERS) || [];
    if (passives.length > Math.max(4, Math.floor(sCount * 0.45))) {
      addIssue('Voice', 'low', `High passive-voice frequency (${passives.length} clauses across ${sCount} sentences); activate subject agency where appropriate.`);
    }
    if (sCount >= 6 && transitions.length === 0) {
      addIssue('Logic & Flow', 'low', 'Few logical transition markers detected (e.g., However, Consequently, Moreover).');
    }

    return {
      empty: false,
      metrics: {
        words: words.length,
        sentences: sentences.length,
        avgSentenceLen: avgLen,
        fleschKincaid: fkGrade,
        ttrPercent: ttr,
        passiveCount: passives.length,
        hedgeCount: hedges.length,
        transitionCount: transitions.length
      },
      issues,
      ukUs
    };
  }

  function analyzeBilingualParity(htmlMm, htmlEn) {
    const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
    const parseDoc = (h) => parser ? parser.parseFromString(`<div>${h || ''}</div>`, 'text/html').body : null;
    const dMm = parseDoc(htmlMm);
    const dEn = parseDoc(htmlEn);
    const tMm = htmlToPlainText(htmlMm);
    const tEn = htmlToPlainText(htmlEn);

    const hMm = dMm ? dMm.querySelectorAll('h1,h2,h3,h4').length : 0;
    const hEn = dEn ? dEn.querySelectorAll('h1,h2,h3,h4').length : 0;
    const pMm = dMm ? dMm.querySelectorAll('p').length : 0;
    const pEn = dEn ? dEn.querySelectorAll('p').length : 0;
    const citeMm = (tMm.match(/\[\d+\]/g) || []).length;
    const citeEn = (tEn.match(/\[\d+\]/g) || []).length;

    const myDigitMap = { '၀': '0', '၁': '1', '၂': '2', '၃': '3', '၄': '4', '၅': '5', '၆': '6', '၇': '7', '၈': '8', '၉': '9' };
    const normMmDigits = tMm.replace(/[၀-၉]/g, ch => myDigitMap[ch]);
    const yearsMm = Array.from(new Set(normMmDigits.match(/\b(?:19|20)\d{2}\b/g) || []));
    const yearsEn = Array.from(new Set(tEn.match(/\b(?:19|20)\d{2}\b/g) || []));
    const missingInEn = yearsMm.filter(y => !yearsEn.includes(y));
    const missingInMm = yearsEn.filter(y => !yearsMm.includes(y));

    const warnings = [];
    if (tMm && tEn) {
      if (Math.abs(hMm - hEn) > 1) warnings.push(`Heading mismatch: MM has ${hMm} headings vs EN ${hEn} headings.`);
      if (Math.abs(citeMm - citeEn) > 1) warnings.push(`Citation count differs: MM has ${citeMm} [N] cues vs EN ${citeEn}.`);
      if (missingInEn.length) warnings.push(`Years in MM not seen in EN: ${missingInEn.slice(0, 5).join(', ')}`);
      if (missingInMm.length) warnings.push(`Years in EN not seen in MM: ${missingInMm.slice(0, 5).join(', ')}`);
    } else if (tMm && !tEn) {
      warnings.push('English translation body (#editor-en) is currently empty.');
    } else if (!tMm && tEn) {
      warnings.push('Burmese manuscript body (#editor-mm) is currently empty.');
    }

    return { hasMm: Boolean(tMm), hasEn: Boolean(tEn), hMm, hEn, pMm, pEn, citeMm, citeEn, warnings };
  }

  /**
   * Comprehensive AI Supervisor Audit of Compose Workspace:
   * Inspects Meta, SEO, Research, Language, UK/US, Parity & Privacy
   * and returns missingFields[] so AI Copilot can fill gaps automatically.
   */
  function auditWorkspace(payload, htmlMm, htmlEn) {
    const p = payload || {};
    const bodyMm = htmlToPlainText(htmlMm);
    const bodyEn = htmlToPlainText(htmlEn);
    const engLint = lintEnglishProse(bodyEn);
    const parity = analyzeBilingualParity(htmlMm, htmlEn);

    const checks = [];
    const missingFields = [];

    const hasTitleMm = Boolean((p.title_mm || '').trim());
    const hasTitleEn = Boolean((p.title_en || '').trim());
    if (!hasTitleMm && !hasTitleEn) {
      checks.push({ area: 'Meta', ok: false, msg: 'Title (MM or EN) is missing' });
      missingFields.push('title');
    } else if (hasTitleMm && !hasTitleEn) {
      checks.push({ area: 'Meta', ok: false, msg: 'English Title is empty (needed for bilingual SEO & OG)' });
      missingFields.push('title_en');
    } else {
      checks.push({ area: 'Meta', ok: true, msg: 'Bilingual Titles present' });
    }

    const absMm = (p.excerpt_mm || p.abstract_mm || '').trim();
    const absEn = (p.excerpt_en || p.abstract_en || '').trim();
    if (!absMm && bodyMm) missingFields.push('excerpt_mm');
    if (!absEn && (bodyEn || bodyMm)) missingFields.push('excerpt_en');
    checks.push({
      area: 'Meta',
      ok: Boolean(absMm || absEn),
      msg: (!absMm && !absEn) ? 'Abstract / Excerpt missing (AI can synthesize)' : (!absEn ? 'English Abstract empty (SEO recommended)' : 'Abstracts ready')
    });

    const slug = (p.slug || p.id || '').trim();
    const goodSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 4 && slug.length <= 72;
    if (!goodSlug) missingFields.push('slug');
    checks.push({ area: 'SEO', ok: goodSlug, msg: goodSlug ? `Clean SEO Slug: /${slug}` : 'Slug is missing or non-Latin (AI can generate clean English SEO slug)' });

    const tags = Array.isArray(p.tags) ? p.tags.filter(Boolean) : [];
    const hasCats = Boolean((p.category_mm || '').trim() || (p.category_en || '').trim());
    const secCats = Array.isArray(p.secondary_categories) ? p.secondary_categories.filter(Boolean) : [];
    if (!hasCats) missingFields.push('category');
    if (!secCats.length) missingFields.push('secondary_categories');
    if (tags.length < 3) missingFields.push('tags');
    checks.push({
      area: 'SEO',
      ok: hasCats && tags.length >= 3,
      msg: hasCats && tags.length >= 3
        ? `Category + ${tags.length} SEO Tags configured`
        : `Missing ${!hasCats ? 'Category ' : ''}${tags.length < 3 ? `SEO Tags (only ${tags.length})` : ''}`.trim()
    });

    const dCheck = typeof DOMParser !== 'undefined'
      ? new DOMParser().parseFromString(`<div>${htmlMm || htmlEn || ''}</div>`, 'text/html').body
      : null;
    const hCount = dCheck ? dCheck.querySelectorAll('h1,h2,h3,h4').length : 0;
    checks.push({
      area: 'Structure',
      ok: hCount >= 2 || (bodyMm.length + bodyEn.length) < 600,
      msg: hCount >= 2 ? `${hCount} section headings structured for TOC` : 'Long article without headings (H2/H3 recommended for TOC)'
    });

    const refs = Array.isArray(p.references) ? p.references.filter(Boolean) : [];
    const unlinkedCites = ((htmlMm || '') + (htmlEn || '')).replace(/<a[^>]+class="[^"]*studio-inline-cite[^"]*"[^>]*>.*?<\/a>/gi, '').match(/\[\d{1,3}\]/g) || [];
    const hasMeth = Boolean((p.methodology_mm || '').trim() || (p.methodology_en || '').trim());
    if (!hasMeth && (bodyMm.length + bodyEn.length) > 1200) missingFields.push('methodology');
    checks.push({
      area: 'Research',
      ok: refs.length === 0 || unlinkedCites.length === 0,
      msg: unlinkedCites.length
        ? `${unlinkedCites.length} unlinked [N] citations found (Run Auto-Cite [N])`
        : `${refs.length} references · Methodology ${hasMeth ? 'filled' : 'optional/empty'}`
    });

    if (bodyEn) {
      checks.push({
        area: 'English',
        ok: !engLint.ukUs.isMixed && engLint.issues.filter(i => i.severity === 'high').length === 0,
        msg: engLint.ukUs.isMixed
          ? `Mixed UK (${engLint.ukUs.ukTotal}) & US (${engLint.ukUs.usTotal}) spelling`
          : `Grade ${engLint.metrics.fleschKincaid} · TTR ${engLint.metrics.ttrPercent}% · ${engLint.issues.length} lint notes`
      });
    }

    const privacyHits = global.HtetPrivacy?.scanContentForPiiAndTrackers
      ? global.HtetPrivacy.scanContentForPiiAndTrackers({ contentMm: htmlMm, contentEn: htmlEn })
      : [];
    if (privacyHits.length) {
      checks.push({ area: 'Privacy', ok: false, msg: `${privacyHits.length} PII/tracking link finding(s) detected` });
    }

    const passed = checks.filter(c => c.ok).length;
    const score = Math.round((passed / Math.max(1, checks.length)) * 100);

    return {
      score,
      checks,
      missingFields: Array.from(new Set(missingFields)),
      engLint,
      parity,
      unlinkedCiteCount: unlinkedCites.length,
      privacyHitCount: privacyHits.length
    };
  }

  function cosineSim(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return (na && nb) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }

  function rankRelatedTfIdf(queryText, items = [], currentId = '') {
    const tokenize = (s) => new Set(String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter(w => w.length > 2));
    const qTokens = tokenize(queryText);
    if (!qTokens.size) return [];

    return items
      .filter(it => it && it.id !== currentId)
      .map(it => {
        const hay = `${it.title_mm || ''} ${it.title_en || ''} ${it.excerpt_mm || ''} ${it.excerpt_en || ''} ${(it.tags || []).join(' ')}`;
        const dTokens = tokenize(hay);
        let overlap = 0;
        qTokens.forEach(t => { if (dTokens.has(t)) overlap++; });
        const sim = overlap / Math.sqrt(Math.max(1, qTokens.size * dTokens.size));
        return { item: it, score: +sim.toFixed(3) };
      })
      .filter(x => x.score > 0.04)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }

  global.HtetEnglishEngine = {
    analyzeUkUsConsistency,
    convertHtmlUkUs,
    lintEnglishProse,
    analyzeBilingualParity,
    auditWorkspace,
    cosineSim,
    rankRelatedTfIdf,
    htmlToPlainText
  };
})(window);
