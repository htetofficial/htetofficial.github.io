/**
 * Htet Official Automated Database Integrity, Lazy-Loading, Academic SEO & Accessibility QA Suite
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import worker, {
  normalizeAcademicMetadata,
  toArticleIndexRecord,
  formatRisCitation,
  buildAcademicMetaTags,
  buildHreflangLinks,
  buildArticleJsonLd,
  buildSitemapXml
} from '../cloudflare/worker.js';

const ROOT = path.resolve(import.meta.dirname, '..');

async function runIntegrityTests() {
  console.log('1. Verifying JSON Database Schemas, Unique IDs & Academic Metadata...');
  const jsonDatasets = ['articles.json', 'articles-index.json', 'posts.json', 'publications.json', 'glossary.json', 'quotes.json', 'books.json'];
  const loaded = {};
  for (const fname of jsonDatasets) {
    const p = path.join(ROOT, 'data', fname);
    assert.ok(fs.existsSync(p), `Missing data/${fname}`);
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    assert.ok(Array.isArray(parsed) && parsed.length > 0, `data/${fname} must be non-empty array`);
    loaded[fname] = parsed;
  }

  const fullArticles = loaded['articles.json'];
  const indexArticles = loaded['articles-index.json'];
  assert.equal(indexArticles.length, fullArticles.length, 'articles-index.json length must equal articles.json length');

  const seenIds = new Set();
  for (const art of fullArticles) {
    assert.ok(art.id && typeof art.id === 'string', 'Every article must have string id');
    assert.ok(!seenIds.has(art.id), `Duplicate article id: ${art.id}`);
    seenIds.add(art.id);
    assert.ok(art.orcid, `Missing ORCID on ${art.id}`);
    assert.ok(art.license, `Missing license on ${art.id}`);
    assert.ok(art.peerReviewStatus, `Missing peerReviewStatus on ${art.id}`);
    assert.ok(Array.isArray(art.langs) && art.langs.length >= 1, `Missing langs array on ${art.id}`);

    // Verify per-article lazy JSON file exists & matches full payload
    const singlePath = path.join(ROOT, 'data', 'articles', `${art.id}.json`);
    assert.ok(fs.existsSync(singlePath), `Missing lazy-load file data/articles/${art.id}.json`);
    const singleParsed = JSON.parse(fs.readFileSync(singlePath, 'utf8'));
    assert.equal(singleParsed.id, art.id);
    assert.equal((singleParsed.content_mm || '').length, (art.content_mm || '').length);

    // Verify every relative local cover/image asset exists on disk
    for (const imgKey of ['image', 'cover_image']) {
      const val = String(art[imgKey] || '').trim();
      if (val && !val.startsWith('http') && !val.startsWith('/media/') && !val.startsWith('media/')) {
        const assetPath = path.join(ROOT, val.replace(/^\//, ''));
        assert.ok(fs.existsSync(assetPath), `Broken local image path in ${art.id}.${imgKey}: ${val}`);
      }
    }
  }

  console.log('2. Verifying Lightweight Article Index Size & Zero Body Bloat...');
  const fullBytes = fs.statSync(path.join(ROOT, 'data', 'articles.json')).size;
  const idxBytes = fs.statSync(path.join(ROOT, 'data', 'articles-index.json')).size;
  assert.ok(idxBytes < 260 * 1024, `articles-index.json should stay under 260 KB, got ${(idxBytes / 1024).toFixed(1)} KB`);
  assert.ok(idxBytes * 10 < fullBytes, 'articles-index.json must be at least 10x smaller than articles.json');
  for (const row of indexArticles) {
    assert.equal(row.content_mm, undefined, `Index row ${row.id} must omit content_mm`);
    assert.equal(row.content_en, undefined, `Index row ${row.id} must omit content_en`);
    assert.ok(typeof row.content_length === 'number' && row.content_length > 0, `Index row ${row.id} missing content_length`);
  }

  console.log('3. Verifying Google Scholar Meta Tags, RIS Citation Export & Hreflang Links...');
  const multiArt = fullArticles.find(a => a.id === 'feminist-federal-democracy-ethics-of-care');
  assert.ok(multiArt, '5-language essay must exist in dataset');
  const acad = normalizeAcademicMetadata(multiArt);
  assert.equal(acad.orcid, '0009-0004-7908-2949');
  assert.equal(acad.license, 'CC BY-NC-SA 4.0');
  assert.deepEqual(acad.availableLangs, ['mm', 'en', 'zh', 'th', 'ja']);

  const metaHtml = buildAcademicMetaTags(multiArt, `https://htet.uk/article.html?id=${multiArt.id}`, 'https://htet.uk/assets/images/fem.jpg', '2026-12-20', 'ja');
  assert.ok(metaHtml.includes('name="citation_title"'));
  assert.ok(metaHtml.includes('name="citation_author" content="Htet Myat Ekri"'));
  assert.ok(metaHtml.includes('name="citation_author_orcid" content="0009-0004-7908-2949"'));
  assert.ok(metaHtml.includes('name="citation_language" content="ja"'));
  assert.ok(metaHtml.includes('name="DC.rights" content="CC BY-NC-SA 4.0"'));

  const hreflangHtml = buildHreflangLinks('https://htet.uk', multiArt.id, acad.availableLangs);
  for (const hl of ['x-default', 'my', 'en', 'zh', 'th', 'ja']) {
    assert.ok(hreflangHtml.includes(`hreflang="${hl}"`), `Missing hreflang=${hl}`);
  }

  const risOut = formatRisCitation(multiArt, 'en');
  assert.ok(risOut.includes('TY  - JOUR') && risOut.includes('AU  - Ekri, Htet Myat') && risOut.includes(`UR  - https://htet.uk/article.html?id=${multiArt.id}`) && risOut.includes('ER  - '));

  const ldOut = buildArticleJsonLd(multiArt, `https://htet.uk/article.html?id=${multiArt.id}`, 'https://htet.uk/cover.jpg', '2026-12-20', 'Essay abstract');
  assert.ok(ldOut.includes('"@type":"ScholarlyArticle"') && ldOut.includes('0009-0004-7908-2949'));

  console.log('4. Verifying Worker Lazy Endpoints, Crawler SSR Citation Injection & Hreflang Sitemap...');
  const mockAssets = {
    fetch: async (r) => {
      const p = new URL(r.url).pathname.replace(/^\//, '');
      const fp = path.join(ROOT, p);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        return new Response(fs.readFileSync(fp), { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    }
  };
  const mockEnv = { ASSETS: mockAssets };
  const mockCtx = { waitUntil: () => {} };

  const idxFeedRes = await worker.fetch(new Request('https://htet.uk/api/public/feed?mode=index'), mockEnv, mockCtx);
  assert.equal(idxFeedRes.status, 200);
  const idxFeedJson = await idxFeedRes.json();
  assert.ok(Array.isArray(idxFeedJson.articles));

  const singleApiRes = await worker.fetch(new Request(`https://htet.uk/api/public/articles/${multiArt.id}`), mockEnv, mockCtx);
  assert.equal(singleApiRes.status, 200);
  const singleApiJson = await singleApiRes.json();
  assert.equal(singleApiJson.id, multiArt.id);
  assert.ok((singleApiJson.content_ja || '').length > 100);

  const botArticleRes = await worker.fetch(new Request(`https://htet.uk/article.html?id=${multiArt.id}&lang=ja`, {
    headers: { 'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' }
  }), mockEnv, mockCtx);
  assert.equal(botArticleRes.status, 200);
  const botHtml = await botArticleRes.text();
  assert.ok(botHtml.includes('name="citation_author_orcid" content="0009-0004-7908-2949"'));
  assert.ok(botHtml.includes('hreflang="ja"'));

  const smXml = buildSitemapXml('https://htet.uk', [['/', '1.0', 'daily', '', 'Home']], [multiArt], [], new Map(), '2026-12-25');
  assert.ok(smXml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
  assert.ok(smXml.includes(`<xhtml:link rel="alternate" hreflang="ja" href="https://htet.uk/article.html?id=${multiArt.id}&amp;lang=ja"/>`));

  console.log('5. Verifying Reader HTML Dossier Badges, RIS & EPUB Buttons & Low Data Mode UI...');
  const articleHtml = fs.readFileSync(path.join(ROOT, 'article.html'), 'utf8');
  for (const id of ['download-action-ris', 'download-action-epub', 'dossier-ris-btn', 'dossier-epub-btn', 'dossier-orcid-link', 'dossier-license-badge', 'article-lowdata-btn']) {
    assert.ok(articleHtml.includes(`id="${id}"`), `Missing #${id} in article.html`);
  }

  console.log('6. Verifying Client EPUB 3.0 Binary Package & 7-Service Reader Library Hub...');
  const epubSrc = fs.readFileSync(path.join(ROOT, 'js', 'epub-exporter.js'), 'utf8');
  const epubCtx = {
    window: {},
    TextEncoder: globalThis.TextEncoder,
    Uint8Array: globalThis.Uint8Array,
    DataView: globalThis.DataView,
    Blob: globalThis.Blob,
    URL: globalThis.URL
  };
  epubCtx.globalThis = epubCtx;
  vm.runInNewContext(epubSrc, epubCtx);
  assert.ok(epubCtx.window.HtetEpub && typeof epubCtx.window.HtetEpub.buildEpubBytes === 'function');
  const epubBytes = epubCtx.window.HtetEpub.buildEpubBytes(multiArt, 'en');
  assert.ok(epubBytes instanceof Uint8Array && epubBytes.length > 500);
  // First ZIP Local File Header PK\x03\x04 and uncompressed 'mimetype' first entry
  assert.equal(epubBytes[0], 0x50);
  assert.equal(epubBytes[1], 0x4b);
  assert.equal(epubBytes[2], 0x03);
  assert.equal(epubBytes[3], 0x04);
  const epubText = Buffer.from(epubBytes).toString('latin1');
  assert.ok(epubText.startsWith('PK\x03\x04') && epubText.indexOf('mimetypeapplication/epub+zip') > 0 && epubText.indexOf('mimetype') < 64);
  for (const requiredEntry of ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/chapter-1.xhtml', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx']) {
    assert.ok(epubText.includes(requiredEntry), `EPUB archive missing ${requiredEntry}`);
  }

  const libraryHtml = fs.readFileSync(path.join(ROOT, 'library.html'), 'utf8');
  for (const id of ['panel-library', 'panel-highlights', 'panel-paths', 'panel-audio', 'panel-history', 'panel-map', 'panel-newsletter', 'hub-knowledge-canvas', 'hub-newsletter-form']) {
    assert.ok(libraryHtml.includes(`id="${id}"`), `Missing #${id} in library.html`);
  }

  console.log('ALL_INTEGRITY_AND_QA_TESTS_PASSED');
}

runIntegrityTests().catch(err => {
  console.error('INTEGRITY_QA_FAILED:', err);
  process.exit(1);
});
