/**
 * Htet Official Studio — Zero-Dependency Document Importer & Exporter
 * Supports: DOCX Import/Export, EPUB 3.0 Export, Markdown Export & Print PDF.
 */
(function (global) {
  'use strict';

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /** Build a valid uncompressed (STORE) ZIP archive */
  function buildZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const e of entries) {
      const nameBytes = enc.encode(e.name);
      const data = e.data instanceof Uint8Array ? e.data : enc.encode(String(e.data || ''));
      const crc = crc32(data);
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true); // STORE
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + data.length;
    }
    const cdSize = centralParts.reduce((a, b) => a + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  /** Parse ZIP entries (STORE + DEFLATE via DecompressionStream) */
  async function extractZipFile(arrayBuffer, targetName) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocdPos = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
    }
    if (eocdPos < 0) throw new Error('Invalid ZIP / DOCX file');
    const cdOffset = view.getUint32(eocdPos + 16, true);
    const total = view.getUint16(eocdPos + 10, true);
    let p = cdOffset;
    for (let i = 0; i < total; i++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      const comp = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extLen = view.getUint16(p + 30, true);
      const cmtLen = view.getUint16(p + 32, true);
      const lfhOffset = view.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      if (name === targetName) {
        const lNameLen = view.getUint16(lfhOffset + 26, true);
        const lExtLen = view.getUint16(lfhOffset + 28, true);
        const dataStart = lfhOffset + 30 + lNameLen + lExtLen;
        const slice = bytes.subarray(dataStart, dataStart + compSize);
        if (comp === 0) return dec.decode(slice);
        if (comp === 8 && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('deflate-raw');
          const out = await new Response(new Blob([slice]).stream().pipeThrough(ds)).arrayBuffer();
          return dec.decode(out);
        }
        throw new Error('Browser cannot inflate compressed DOCX stream');
      }
      p += 46 + nameLen + extLen + cmtLen;
    }
    throw new Error(`${targetName} not found inside DOCX`);
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** Import .docx -> clean HTML */
  async function importDocx(file) {
    const buf = await file.arrayBuffer();
    const xmlStr = await extractZipFile(buf, 'word/document.xml');
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const paras = Array.from(doc.getElementsByTagNameNS('*', 'p'));
    let html = '';
    for (const p of paras) {
      const pStyle = p.getElementsByTagNameNS('*', 'pStyle')[0]?.getAttribute('w:val') || '';
      const texts = Array.from(p.getElementsByTagNameNS('*', 't')).map(t => t.textContent || '').join('');
      const clean = texts.trim();
      if (!clean) continue;
      if (/Heading1|Title/i.test(pStyle)) html += `<h1>${escXml(clean)}</h1>\n`;
      else if (/Heading2/i.test(pStyle)) html += `<h2>${escXml(clean)}</h2>\n`;
      else if (/Heading3/i.test(pStyle)) html += `<h3>${escXml(clean)}</h3>\n`;
      else html += `<p>${escXml(clean)}</p>\n`;
    }
    return html || '<p></p>';
  }

  /** Export HTML -> Markdown */
  function htmlToMarkdown(title, html) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    const walk = (node) => {
      if (node.nodeType === 3) return node.textContent;
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      const inner = Array.from(node.childNodes).map(walk).join('');
      if (tag === 'h1') return `\n# ${inner.trim()}\n\n`;
      if (tag === 'h2') return `\n## ${inner.trim()}\n\n`;
      if (tag === 'h3') return `\n### ${inner.trim()}\n\n`;
      if (tag === 'p') return `${inner.trim()}\n\n`;
      if (tag === 'br') return '\n';
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 'code') return `\`${inner}\``;
      if (tag === 'pre') return `\n\`\`\`\n${inner.trim()}\n\`\`\`\n\n`;
      if (tag === 'blockquote') return inner.trim().split('\n').map(l => `> ${l}`).join('\n') + '\n\n';
      if (tag === 'li') return `- ${inner.trim()}\n`;
      if (tag === 'ul' || tag === 'ol') return `\n${inner}\n`;
      if (tag === 'hr') return '\n---\n\n';
      if (tag === 'a') return `[${inner}](${node.getAttribute('href') || '#'})`;
      if (tag === 'img') return `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
      return inner;
    };
    return `# ${title || 'Untitled'}\n\n${walk(doc.body.firstChild).trim()}\n`;
  }

  /** Export -> Valid .docx */
  function exportDocx(item, lang = 'mm') {
    const title = (lang === 'en' ? (item.title_en || item.title_mm) : (item.title_mm || item.title_en)) || 'Untitled';
    const body = (lang === 'en' ? (item.content_en || item.content_mm) : (item.content_mm || item.content_en)) || '';
    const doc = new DOMParser().parseFromString(`<div>${body}</div>`, 'text/html');
    const blocks = Array.from(doc.body.firstChild.querySelectorAll('h1, h2, h3, p, blockquote, li'));
    const parasXml = [
      `<w:p><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>${escXml(title)}</w:t></w:r></w:p>`,
      ...blocks.map(el => {
        const txt = (el.textContent || '').trim();
        if (!txt) return '';
        const isHead = /^H[123]$/.test(el.tagName);
        return `<w:p><w:r>${isHead ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : ''}<w:t xml:space="preserve">${escXml(txt)}</w:t></w:r></w:p>`;
      }).filter(Boolean)
    ];
    if (parasXml.length === 1 && body.trim()) {
      parasXml.push(`<w:p><w:r><w:t xml:space="preserve">${escXml(doc.body.textContent || '')}</w:t></w:r></w:p>`);
    }
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parasXml.join('')}<w:sectPr/></w:body></w:document>`;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    const blob = buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: documentXml }
    ]);
    downloadBlob(blob, `${item.slug || item.id || 'manuscript'}.docx`);
  }

  /** Export -> Valid EPUB 3.0 */
  function exportEpub(item, lang = 'mm') {
    const title = (lang === 'en' ? (item.title_en || item.title_mm) : (item.title_mm || item.title_en)) || 'Untitled';
    const body = (lang === 'en' ? (item.content_en || item.content_mm) : (item.content_mm || item.content_en)) || '';
    const uuid = `htet-${item.id || Date.now()}`;
    const xhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${lang === 'en' ? 'en' : 'my'}">
<head><title>${escXml(title)}</title><style>body{font-family:serif;line-height:1.8;padding:1em;}h1,h2{color:#B83A2D;}</style></head>
<body><h1>${escXml(title)}</h1><p><em>${escXml(item.author || 'Htet')} · ${escXml(item.date || '')}</em></p>${body}</body></html>`;
    const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${escXml(uuid)}</dc:identifier><dc:title>${escXml(title)}</dc:title><dc:creator>${escXml(item.author || 'Htet')}</dc:creator><dc:language>${lang === 'en' ? 'en' : 'my'}</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="ch1"/></spine></package>`;
    const nav = `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>TOC</title></head><body><nav epub:type="toc"><ol><li><a href="chapter1.xhtml">${escXml(title)}</a></li></ol></nav></body></html>`;
    const container = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
    const blob = buildZip([
      { name: 'mimetype', data: 'application/epub+zip' },
      { name: 'META-INF/container.xml', data: container },
      { name: 'OEBPS/content.opf', data: opf },
      { name: 'OEBPS/nav.xhtml', data: nav },
      { name: 'OEBPS/chapter1.xhtml', data: xhtml }
    ]);
    downloadBlob(blob, `${item.slug || item.id || 'manuscript'}.epub`);
  }

  /** Export -> Print-Ready PDF Dialog */
  function exportPrintPdf(item, lang = 'mm') {
    const title = (lang === 'en' ? (item.title_en || item.title_mm) : (item.title_mm || item.title_en)) || 'Untitled';
    const body = (lang === 'en' ? (item.content_en || item.content_mm) : (item.content_mm || item.content_en)) || '';
    const refs = Array.isArray(item.references) && item.references.length
      ? `<h2>References</h2><ol>${item.references.map(r => `<li>${escXml(r)}</li>`).join('')}</ol>` : '';
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) throw new Error('Popup blocked — please allow popups to print PDF');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escXml(title)}</title>
      <style>body{font-family:Georgia,'Pyidaungsu',serif;max-width:46rem;margin:2rem auto;padding:0 1.5rem;line-height:1.9;color:#1c1917;}h1{font-size:2rem;margin-bottom:.25rem;}h2{color:#B83A2D;margin-top:1.75rem;}blockquote{border-left:4px solid #B83A2D;padding-left:1rem;font-style:italic;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #d6d3d1;padding:.5rem;}@media print{body{margin:0;}}</style>
      </head><body><h1>${escXml(title)}</h1><p style="color:#57534e;font-size:.9rem;">${escXml(item.author || 'Htet')} · ${escXml(item.date || '')}</p><hr>${body}${refs}</body></html>`);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 250);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  global.HtetStudioExport = {
    importDocx,
    htmlToMarkdown,
    exportDocx,
    exportEpub,
    exportPrintPdf,
    downloadBlob
  };
})(window);
