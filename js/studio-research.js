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

  global.HtetStudioResearch = {
    formatCitation,
    parseBibtex,
    exportBibtexFromLines,
    wordDiffHtml,
    extractOutline,
    extractDocumentStats,
    extractLinks,
    stripHtml
  };
})(window);
