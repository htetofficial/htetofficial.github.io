/**
 * Htet Official Worker — Academic Metadata, Google Scholar Tags, RIS Citations & Multilingual SEO
 */
import { escapeHtml, escapeAttr } from './utils.js';

export const HTET_DEFAULT_ORCID = '0009-0004-7908-2949';
export const HTET_DEFAULT_LICENSE = 'CC BY-NC-SA 4.0';
export const HTET_SUPPORTED_LANGS = ['mm', 'en', 'zh', 'th', 'ja'];
export const LANG_TO_BCP47 = { mm: 'my', en: 'en', zh: 'zh', th: 'th', ja: 'ja' };

export function safeSitemapDate(raw, fallbackDate) {
  const s = String(raw || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return fallbackDate;
  const dt = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== s) return fallbackDate;
  const yr = dt.getUTCFullYear();
  if (yr < 2020) return '2026-12-09';
  if (s > fallbackDate) return fallbackDate;
  return s;
}

export function getAvailableArticleLanguages(article) {
  if (!article || typeof article !== 'object') return ['mm'];
  if (Array.isArray(article.langs) && article.langs.length) {
    return article.langs.filter(l => HTET_SUPPORTED_LANGS.includes(l));
  }
  const langs = [];
  for (const code of HTET_SUPPORTED_LANGS) {
    if (String(article[`content_${code}`] || '').trim()) langs.push(code);
  }
  if (!langs.length) {
    for (const code of HTET_SUPPORTED_LANGS) {
      if (String(article[`title_${code}`] || '').trim()) langs.push(code);
    }
  }
  return langs.length ? langs : ['mm'];
}

export function normalizeAcademicMetadata(article = {}) {
  const langs = getAvailableArticleLanguages(article);
  const rawType = String(article.article_type || article.type || '').trim();
  const isResearch = Boolean(
    article.isResearch ||
    /research|monograph|study|analysis|paper|essay/i.test(rawType) ||
    (Array.isArray(article.references) && article.references.length > 0) ||
    (Array.isArray(article.citations) && article.citations.length > 0) ||
    article.methodology_mm ||
    article.methodology_en
  );
  const doi = String(article.doi || article.doi_issn || '').trim();
  const orcid = String(article.orcid || HTET_DEFAULT_ORCID).trim();
  const license = String(article.license || HTET_DEFAULT_LICENSE).trim();
  const peerReviewStatus = String(
    article.peerReviewStatus ||
    article.peer_review_status ||
    (isResearch ? 'Independent Research Manuscript' : 'Independent Critical Essay')
  ).trim();
  const version = String(article.version || article.pub_version || '1.0').trim();
  const originalLang = String(
    article.originalLang ||
    (String(article.content_mm || '').trim() ? 'mm' : (langs[0] || 'en'))
  ).trim();
  const publicationVenue = String(article.publication_venue || article.venue || 'Htet Official Digital Archive (htet.uk)').trim();
  const collection = String(article.collection || article.category_en || article.category || 'Political Philosophy & Gender Studies').trim();
  const correctionNotice = String(article.correctionNotice || '').trim();

  return {
    doi,
    orcid,
    license,
    peerReviewStatus,
    version,
    originalLang,
    publicationVenue,
    collection,
    correctionNotice,
    availableLangs: langs,
    isResearch
  };
}

export function toArticleIndexRecord(article = {}) {
  const acad = normalizeAcademicMetadata(article);
  const len = Number(article.content_length || 0) ||
    Math.max(
      String(article.content_mm || '').length,
      String(article.content_en || '').length,
      String(article.content_zh || '').length,
      String(article.content_th || '').length,
      String(article.content_ja || '').length
    );
  const out = {
    id: article.id,
    slug: article.slug || article.id,
    date: article.date || '',
    updatedAt: article.updatedAt || undefined,
    title_mm: article.title_mm || '',
    title_en: article.title_en || '',
    title_zh: article.title_zh || '',
    title_th: article.title_th || '',
    title_ja: article.title_ja || '',
    excerpt_mm: article.excerpt_mm || '',
    excerpt_en: article.excerpt_en || '',
    excerpt_zh: article.excerpt_zh || '',
    excerpt_th: article.excerpt_th || '',
    excerpt_ja: article.excerpt_ja || '',
    category: article.category || '',
    category_mm: article.category_mm || '',
    category_en: article.category_en || '',
    category_zh: article.category_zh || '',
    category_th: article.category_th || '',
    category_ja: article.category_ja || '',
    categories_mm: article.categories_mm || undefined,
    categories_en: article.categories_en || undefined,
    categories_zh: article.categories_zh || undefined,
    categories_th: article.categories_th || undefined,
    categories_ja: article.categories_ja || undefined,
    tags: Array.isArray(article.tags) ? article.tags : [],
    image: article.image || article.cover_image || '',
    cover_image: article.cover_image || article.image || '',
    author: article.author || 'Htet Myat Ekri',
    author_mm: article.author_mm || 'ထက်မြတ်ဧကရီ (Htet)',
    author_en: article.author_en || 'Htet Myat Ekri (Htet)',
    author_zh: article.author_zh || undefined,
    author_th: article.author_th || undefined,
    author_ja: article.author_ja || undefined,
    read_time_mm: article.read_time_mm || '',
    read_time_en: article.read_time_en || '',
    read_time_zh: article.read_time_zh || '',
    read_time_th: article.read_time_th || '',
    read_time_ja: article.read_time_ja || '',
    reading_time: article.reading_time || '',
    article_type: article.article_type || '',
    discipline: article.discipline || '',
    publication_venue: acad.publicationVenue,
    pdf: article.pdf || undefined,
    pdf_file: article.pdf_file || undefined,
    pdf_pages: article.pdf_pages || undefined,
    pdf_size: article.pdf_size || undefined,
    audio_file: article.audio_file || undefined,
    download_file: article.download_file || undefined,
    file_size: article.file_size || undefined,
    source_url: article.source_url || '',
    views: article.views || 0,
    shares: article.shares || 0,
    citations_count: Number(article.citations_count || (Array.isArray(article.citations) ? article.citations.length : 0) || (Array.isArray(article.references) ? article.references.length : 0)) || 0,
    langs: acad.availableLangs,
    content_length: len,
    doi: acad.doi,
    orcid: acad.orcid,
    license: acad.license,
    peerReviewStatus: acad.peerReviewStatus,
    version: acad.version,
    collection: acad.collection,
    originalLang: acad.originalLang,
    isResearch: acad.isResearch,
    humanReviewed: Boolean(article.humanReviewed ?? true),
    correctionNotice: acad.correctionNotice || undefined
  };
  for (const k of Object.keys(out)) {
    if (out[k] === undefined || out[k] === '') delete out[k];
  }
  return out;
}

export function buildAcademicMetaTags(article, canonicalUrl, imgUrl, pubDate, requestedLang = 'mm') {
  const acad = normalizeAcademicMetadata(article);
  const title = article.title_en || article.title_mm || 'Untitled Research Essay';
  const tags = [
    `<meta name="citation_title" content="${escapeAttr(title)}">`,
    `<meta name="citation_author" content="Htet Myat Ekri">`,
    `<meta name="citation_author_orcid" content="${escapeAttr(acad.orcid)}">`,
    `<meta name="citation_publication_date" content="${escapeAttr(pubDate.replace(/-/g, '/'))}">`,
    `<meta name="citation_journal_title" content="${escapeAttr(acad.publicationVenue)}">`,
    `<meta name="citation_language" content="${escapeAttr(LANG_TO_BCP47[requestedLang] || 'my')}">`,
    `<meta name="citation_abstract_html_url" content="${escapeAttr(canonicalUrl)}">`,
    `<meta name="citation_fulltext_html_url" content="${escapeAttr(canonicalUrl)}">`,
    `<meta name="DC.title" content="${escapeAttr(title)}">`,
    `<meta name="DC.creator" content="Htet Myat Ekri">`,
    `<meta name="DC.date" content="${escapeAttr(pubDate)}">`,
    `<meta name="DC.rights" content="${escapeAttr(acad.license)}">`
  ];
  if (acad.doi) {
    tags.push(`<meta name="citation_doi" content="${escapeAttr(acad.doi)}">`);
    tags.push(`<meta name="DC.identifier" content="doi:${escapeAttr(acad.doi)}">`);
  }
  const rawPdf = String(article.pdf_file || article.pdf || '').trim();
  if (rawPdf && !rawPdf.includes('/private-media/')) {
    const pdfUrl = rawPdf.startsWith('http') ? rawPdf : `https://htet.uk/${rawPdf.replace(/^\//, '')}`;
    tags.push(`<meta name="citation_pdf_url" content="${escapeAttr(pdfUrl)}">`);
  }
  return tags.join('\n  ');
}

export function buildHreflangLinks(baseUrl, articleId, availableLangs = ['mm', 'en']) {
  const idEnc = encodeURIComponent(articleId);
  const links = [
    `<link rel="alternate" hreflang="x-default" href="${escapeAttr(`${baseUrl}/article.html?id=${idEnc}`)}">`
  ];
  for (const code of availableLangs) {
    const bcp = LANG_TO_BCP47[code] || code;
    const href = code === 'mm'
      ? `${baseUrl}/article.html?id=${idEnc}`
      : `${baseUrl}/article.html?id=${idEnc}&lang=${encodeURIComponent(code)}`;
    links.push(`<link rel="alternate" hreflang="${escapeAttr(bcp)}" href="${escapeAttr(href)}">`);
  }
  return links.join('\n  ');
}

export function buildArticleJsonLd(article, canonicalUrl, imgUrl, pubDate, excerpt) {
  const acad = normalizeAcademicMetadata(article);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    '@id': `${canonicalUrl}#article`,
    mainEntityOfPage: canonicalUrl,
    headline: article.title_en || article.title_mm || canonicalUrl,
    name: article.title_mm || article.title_en || canonicalUrl,
    description: String(excerpt || '').slice(0, 320),
    image: imgUrl,
    datePublished: pubDate,
    dateModified: safeSitemapDate(article.updatedAt ? new Date(Number(article.updatedAt)).toISOString().slice(0, 10) : pubDate, pubDate),
    inLanguage: acad.availableLangs.map(c => LANG_TO_BCP47[c] || c),
    version: acad.version,
    license: `https://creativecommons.org/licenses/by-nc-sa/4.0/`,
    isAccessibleForFree: true,
    author: {
      '@type': 'Person',
      name: 'Htet Myat Ekri',
      alternateName: ['ထက်', 'Htet Official', 'Htet Official Myanmar', 'Htet.UK'],
      url: 'https://htet.uk/about.html',
      sameAs: [`https://orcid.org/${acad.orcid}`]
    },
    publisher: {
      '@type': 'Organization',
      name: 'Htet Official',
      alternateName: ['Htet Official Myanmar', 'Htet.UK'],
      url: 'https://htet.uk/'
    },
    isPartOf: {
      '@type': 'WebSite',
      name: 'Htet Official',
      alternateName: ['Htet Official Myanmar', 'Htet.UK'],
      url: 'https://htet.uk/'
    }
  };
  if (acad.doi) {
    ld.identifier = { '@type': 'PropertyValue', propertyID: 'DOI', value: acad.doi };
    ld.sameAs = `https://doi.org/${acad.doi}`;
  }
  return JSON.stringify(ld).replace(/<\/script/gi, '<\\/script');
}

export function formatRisCitation(article = {}, lang = 'en') {
  const acad = normalizeAcademicMetadata(article);
  const title = (lang === 'mm' ? (article.title_mm || article.title_en) : (article.title_en || article.title_mm)) || article.id || 'Untitled';
  const abs = String((lang === 'mm' ? (article.excerpt_mm || article.excerpt_en) : (article.excerpt_en || article.excerpt_mm)) || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const dateStr = String(article.date || '').slice(0, 10);
  const year = /^\d{4}/.test(dateStr) ? dateStr.slice(0, 4) : '2026';
  const id = article.id || article.slug || 'essay';
  const url = `https://htet.uk/article.html?id=${encodeURIComponent(id)}`;
  const lines = [
    `TY  - ${acad.isResearch ? 'JOUR' : 'ELEC'}`,
    `TI  - ${title}`,
    `AU  - Ekri, Htet Myat`,
    `PY  - ${year}`,
    dateStr ? `DA  - ${dateStr.replace(/-/g, '/')}` : '',
    `JO  - ${acad.publicationVenue}`,
    `LA  - ${LANG_TO_BCP47[lang] || lang}`,
    abs ? `AB  - ${abs}` : '',
    ...(Array.isArray(article.tags) ? article.tags.slice(0, 8).map(t => `KW  - ${t}`) : []),
    acad.doi ? `DO  - ${acad.doi}` : '',
    `UR  - ${url}`,
    `N1  - ORCID: https://orcid.org/${acad.orcid} | License: ${acad.license} | Version: ${acad.version}`,
    `ER  - `
  ].filter(Boolean);
  return lines.join('\n') + '\n';
}

export function buildSitemapXml(base, pages, articles, publications, pdfUrls, today) {
  const seenLocs = new Set();
  const entries = [];
  const pushUrl = (loc, lastmod, changefreq, priority, imgPath = '', imgTitle = '', alternates = []) => {
    if (!loc || seenLocs.has(loc) || loc.includes('/private-media/')) return;
    seenLocs.add(loc);
    let imgXml = '';
    if (imgPath && !String(imgPath).includes('/private-media/')) {
      const imgLoc = String(imgPath).startsWith('http') ? String(imgPath) : `${base}/${String(imgPath).replace(/^\//, '')}`;
      const titleXml = imgTitle ? `<image:title>${escapeHtml(String(imgTitle).slice(0, 160))}</image:title>` : '';
      imgXml = `<image:image><image:loc>${escapeHtml(imgLoc)}</image:loc>${titleXml}</image:image>`;
    }
    const altXml = Array.isArray(alternates) && alternates.length
      ? alternates.map(([hl, href]) => `<xhtml:link rel="alternate" hreflang="${escapeAttr(hl)}" href="${escapeAttr(href)}"/>`).join('')
      : '';
    entries.push(`  <url><loc>${escapeHtml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority>${altXml}${imgXml}</url>`);
  };

  for (const [p, pri, f, img, title] of pages) {
    const loc = `${base}${p}`;
    const pageAlts = [['x-default', loc], ['my', loc], ['en', `${loc}?lang=en`], ['zh', `${loc}?lang=zh`], ['th', `${loc}?lang=th`], ['ja', `${loc}?lang=ja`]];
    pushUrl(loc, today, f, pri, img, title, pageAlts);
  }

  for (const a of articles || []) {
    const id = a.id || a.slug || '';
    if (!id) continue;
    const lm = safeSitemapDate(a.updatedAt ? new Date(Number(a.updatedAt)).toISOString().slice(0, 10) : a.date, today);
    const img = a.image || a.cover_image || '';
    const title = a.title_en || a.title_mm || id;
    const langs = getAvailableArticleLanguages(a);
    const idEnc = encodeURIComponent(id);
    const canonicalArticleUrl = `${base}/article.html?id=${idEnc}`;
    const artAlts = [['x-default', canonicalArticleUrl]];
    for (const c of langs) {
      const bcp = LANG_TO_BCP47[c] || c;
      artAlts.push([bcp, c === 'mm' ? canonicalArticleUrl : `${canonicalArticleUrl}&lang=${encodeURIComponent(c)}`]);
    }
    pushUrl(canonicalArticleUrl, lm, 'monthly', '0.8', img, title, artAlts);
    const rawPdf = String(a.pdf_file || a.pdf || '').trim();
    if (rawPdf && rawPdf.toLowerCase().endsWith('.pdf') && (rawPdf.startsWith('/media/') || rawPdf.startsWith('https://')) && !rawPdf.includes('/private-media/')) {
      pdfUrls.set(rawPdf.replace(/^\//, ''), lm);
    }
  }
  for (const pub of (publications || [])) {
    const rawPdf = String(pub.pdf_file || pub.pdf || '').trim();
    if (rawPdf && rawPdf.toLowerCase().endsWith('.pdf') && (rawPdf.startsWith('/media/') || rawPdf.startsWith('https://')) && !rawPdf.includes('/private-media/')) {
      const lm = safeSitemapDate(pub.updatedAt ? new Date(Number(pub.updatedAt)).toISOString().slice(0, 10) : pub.date, today);
      pdfUrls.set(rawPdf.replace(/^\//, ''), lm);
    }
  }
  for (const [pdfPath, lm] of pdfUrls.entries()) {
    const pdfLoc = pdfPath.startsWith('http') ? pdfPath : `${base}/${pdfPath.replace(/^\//, '')}`;
    pushUrl(pdfLoc, lm, 'monthly', '0.7');
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"\n        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}
