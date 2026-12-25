/**
 * Htet Official — Spec-Compliant Client-Side EPUB 3.0 E-Book Exporter
 * Zero external dependencies. Generates valid ZIP container (uncompressed mimetype first),
 * META-INF/container.xml, OEBPS/content.opf, OEBPS/nav.xhtml, OEBPS/toc.ncx & XHTML chapter.
 * Compatible with Apple Books, Kindle, Kobo, Calibre & PocketBook.
 */
(function(global) {
  'use strict';

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(String(str || ''));
  }

  function xmlEsc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Build valid stored (uncompressed) ZIP binary from ordered [{ name, data }] entries.
   */
  function buildZipStore(entries) {
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encodeUtf8(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : encodeUtf8(entry.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + filename)
      const lf = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(lf);
      lv.setUint32(0, 0x04034b50, true); // Local file header signature
      lv.setUint16(4, 20, true);         // Version needed (2.0)
      lv.setUint16(6, 0x0800, true);     // UTF-8 flag
      lv.setUint16(8, 0, true);          // Compression: STORE (0)
      lv.setUint16(10, 0, true);         // Mod time
      lv.setUint16(12, 0x5421, true);    // Mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(lf, 30).set(nameBytes);

      localChunks.push(new Uint8Array(lf), dataBytes);

      // Central Directory Header (46 bytes + filename)
      const cd = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(cd);
      cv.setUint32(0, 0x02014b50, true); // Central directory signature
      cv.setUint16(4, 20, true);         // Version made by
      cv.setUint16(6, 20, true);         // Version needed
      cv.setUint16(8, 0x0800, true);     // UTF-8 flag
      cv.setUint16(10, 0, true);         // Compression: STORE (0)
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(cd, 46).set(nameBytes);

      centralChunks.push(new Uint8Array(cd));
      offset += lf.byteLength + size;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const c of centralChunks) centralSize += c.length;

    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + 22;
    const out = new Uint8Array(totalLen);
    let ptr = 0;
    for (const chunk of localChunks) {
      out.set(chunk, ptr);
      ptr += chunk.length;
    }
    for (const chunk of centralChunks) {
      out.set(chunk, ptr);
      ptr += chunk.length;
    }
    out.set(new Uint8Array(eocd), ptr);
    return out;
  }

  /**
   * Convert HTML body snippet into valid self-closed XHTML blocks safe for strict EPUB readers.
   */
  function htmlToXhtmlBlocks(rawHtml) {
    let html = String(rawHtml || '').trim();
    if (!html) return '<p>No content available.</p>';

    // Convert DOM in browser when available for 100% strict XML serialization
    if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
      try {
        const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
        const root = doc.body.firstElementChild;
        if (root) {
          root.querySelectorAll('script, style, iframe, button, svg, canvas').forEach(n => n.remove());
          root.querySelectorAll('*').forEach(el => {
            for (const attr of Array.from(el.attributes)) {
              const name = attr.name.toLowerCase();
              if (name.startsWith('on') || name === 'style' || name === 'class' || name === 'data-cite-idx' || name === 'data-cite-num') {
                el.removeAttribute(attr.name);
              }
            }
          });
          // Serialize into XML-safe self-closing tags
          const ser = new XMLSerializer();
          let inner = '';
          for (const child of Array.from(root.childNodes)) {
            if (child.nodeType === 3) {
              const t = child.nodeValue.trim();
              if (t) inner += `<p>${xmlEsc(t)}</p>`;
            } else if (child.nodeType === 1) {
              let x = ser.serializeToString(child);
              x = x.replace(/\s+xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
              inner += x;
            }
          }
          if (inner.trim()) return inner;
        }
      } catch {}
    }

    // Fallback plain-paragraph splitter (Node or minimalist environment)
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr)>/gi, '\n\n')
      .replace(/<[^>]+>/g, '');
    return stripped
      .split(/\n{2,}/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(p => `<p>${xmlEsc(p)}</p>`)
      .join('\n');
  }

  function buildEpubBytes(article, lang = 'mm') {
    if (!article || !article.id) throw new Error('Invalid article object');
    const lCode = ['mm', 'en', 'zh', 'th', 'ja'].includes(String(lang).toLowerCase()) ? String(lang).toLowerCase() : 'mm';
    const bcpMap = { mm: 'my', en: 'en', zh: 'zh', th: 'th', ja: 'ja' };
    const bcpLang = bcpMap[lCode] || 'my';

    const title = article[`title_${lCode}`] || article.title_en || article.title_mm || article.id;
    const excerpt = (article[`excerpt_${lCode}`] || article.excerpt_en || article.excerpt_mm || '').replace(/<[^>]*>/g, '').trim();
    const rawContent = article[`content_${lCode}`] || article.content_mm || article.content_en || '';
    const author = article[`author_${lCode}`] || article.author_en || article.author || 'Htet Myat Ekri (ထက်မြတ်ဧကရီ)';
    const pubDate = String(article.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const orcid = article.orcid || '0009-0004-7908-2949';
    const license = article.license || 'CC BY-NC-SA 4.0';
    const doi = article.doi || article.doi_issn || '';
    const bookId = `urn:htet-uk:article:${article.id}:${lCode}`;
    const canonicalUrl = `https://htet.uk/article.html?id=${encodeURIComponent(article.id)}${lCode !== 'mm' ? `&lang=${lCode}` : ''}`;

    const xhtmlBody = htmlToXhtmlBlocks(rawContent);
    const refs = Array.isArray(article.references) && article.references.length
      ? article.references
      : (Array.isArray(article.citations) ? article.citations : []);
    const refsHtml = refs.length
      ? `<section class="references"><h2>References &amp; Citations</h2><ol>${refs.map(r => {
          const label = typeof r === 'string'
            ? r
            : [r.author, r.year ? `(${r.year})` : '', r.title || r.text || r.url || ''].filter(Boolean).join('. ');
          return `<li>${xmlEsc(label)}</li>`;
        }).join('')}</ol></section>`
      : '';

    const css = `body{font-family:Georgia,"Pyidaungsu","Myanmar Text",serif;line-height:1.75;color:#221f1c;margin:1.2rem;}
h1,h2,h3{font-weight:700;line-height:1.35;margin-top:1.4em;color:#8c2318;}
blockquote{border-left:3px solid #b83a2e;padding-left:0.9em;margin:1em 0;color:#4a433d;font-style:italic;}
.meta{font-size:0.85em;color:#665e57;border-bottom:1px solid #ddd4c8;padding-bottom:0.8em;margin-bottom:1.2em;}
.abstract{background:#faf6ee;padding:0.9em 1em;border-left:3px solid #b83a2e;margin:1em 0;font-style:italic;}
table{width:100%;border-collapse:collapse;margin:1em 0;font-size:0.9em;}
th,td{border:1px solid #d5cbc0;padding:0.4em 0.6em;text-align:left;}
.references{margin-top:2em;border-top:1px solid #ddd4c8;padding-top:1em;font-size:0.9em;}`;

    const chapterXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${xmlEsc(bcpLang)}" lang="${xmlEsc(bcpLang)}">
<head>
  <meta charset="utf-8"/>
  <title>${xmlEsc(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <article>
    <header class="meta">
      <h1>${xmlEsc(title)}</h1>
      <p><strong>Author:</strong> ${xmlEsc(author)} (ORCID: ${xmlEsc(orcid)})</p>
      <p><strong>Published:</strong> ${xmlEsc(pubDate)} · <strong>License:</strong> ${xmlEsc(license)}${doi ? ` · <strong>DOI:</strong> ${xmlEsc(doi)}` : ''}</p>
      <p><strong>Source:</strong> ${xmlEsc(canonicalUrl)}</p>
    </header>
    ${excerpt ? `<section class="abstract"><p>${xmlEsc(excerpt)}</p></section>` : ''}
    <section class="content">
      ${xhtmlBody}
    </section>
    ${refsHtml}
  </article>
</body>
</html>`;

    const navXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${xmlEsc(bcpLang)}" lang="${xmlEsc(bcpLang)}">
<head><meta charset="utf-8"/><title>Table of Contents</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Contents</h1>
    <ol><li><a href="chapter-1.xhtml">${xmlEsc(title)}</a></li></ol>
  </nav>
</body>
</html>`;

    const tocNcx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${xmlEsc(bookId)}"/>
    <meta name="dtb:depth" content="1"/>
  </head>
  <docTitle><text>${xmlEsc(title)}</text></docTitle>
  <navMap>
    <navPoint id="navPoint-1" playOrder="1">
      <navLabel><text>${xmlEsc(title)}</text></navLabel>
      <content src="chapter-1.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`;

    const contentOpf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="${xmlEsc(bcpLang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${xmlEsc(bookId)}</dc:identifier>
    <dc:title>${xmlEsc(title)}</dc:title>
    <dc:creator>${xmlEsc(author)}</dc:creator>
    <dc:language>${xmlEsc(bcpLang)}</dc:language>
    <dc:date>${xmlEsc(pubDate)}</dc:date>
    <dc:publisher>Htet Official (htet.uk)</dc:publisher>
    <dc:rights>${xmlEsc(license)}</dc:rights>
    ${excerpt ? `<dc:description>${xmlEsc(excerpt)}</dc:description>` : ''}
    <meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
    <item id="chap1" href="chapter-1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="chap1"/>
  </spine>
</package>`;

    const containerXml = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

    // mimetype MUST be the first entry stored uncompressed
    return buildZipStore([
      { name: 'mimetype', data: 'application/epub+zip' },
      { name: 'META-INF/container.xml', data: containerXml },
      { name: 'OEBPS/style.css', data: css },
      { name: 'OEBPS/content.opf', data: contentOpf },
      { name: 'OEBPS/nav.xhtml', data: navXhtml },
      { name: 'OEBPS/toc.ncx', data: tocNcx },
      { name: 'OEBPS/chapter-1.xhtml', data: chapterXhtml }
    ]);
  }

  function downloadArticleEpub(article, lang = 'mm') {
    const bytes = buildEpubBytes(article, lang);
    const blob = new Blob([bytes], { type: 'application/epub+zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = String(article.id || 'essay').replace(/[^a-zA-Z0-9_-]/g, '-');
    a.download = `${safeSlug}-${lang}.epub`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  }

  global.HtetEpub = {
    buildEpubBytes,
    downloadArticleEpub,
    buildZipStore
  };
})(typeof window !== 'undefined' ? window : globalThis);
