/**
 * Htet Studio — Author Digital Identity Protection & Pre-Publication Privacy Inspector
 * Runs 100% locally inside the browser before any file upload or publication:
 * - Image EXIF/GPS/XMP scanner & canvas sanitizer
 * - PDF Author/Creator/Producer metadata inspector
 * - DOCX Core Metadata, Hidden Comments & Track Changes inspector
 * - Pre-publication PII & URL Tracking Parameter scanner & cleaner
 */
(() => {
  'use strict';

  const TRACKING_KEYS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
    'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'igshid', 'si', 'ref_src', 'ref_url'
  ];

  function scanJpegMarkers(bytes) {
    const warnings = [];
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return warnings;
    let i = 2;
    let foundExif = false, foundGps = false, foundXmp = false;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2 || i + 2 + len > bytes.length) break;
      if (marker === 0xe1) {
        const chunk = new TextDecoder('latin1').decode(bytes.slice(i + 4, Math.min(bytes.length, i + 2 + len)));
        if (chunk.startsWith('Exif')) foundExif = true;
        if (/http:\/\/ns\.adobe\.com\/xap/i.test(chunk)) foundXmp = true;
        if (/GPS|Latitude|Longitude|iPhone|Canon|Nikon|Sony|Samsung|Apple/i.test(chunk)) foundGps = true;
      }
      i += 2 + len;
    }
    if (foundExif) warnings.push('EXIF metadata header found in photo');
    if (foundXmp) warnings.push('Adobe XMP metadata block found');
    if (foundGps) warnings.push('Possible Camera/Device or GPS markers detected in EXIF');
    return warnings;
  }

  async function inspectImageAndStripMetadata(file) {
    const ext = (file.name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
    const isRaster = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
    if (!isRaster) {
      return { cleanedFile: file, stripped: false, warnings: [] };
    }
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const warnings = (ext === 'jpg' || ext === 'jpeg') ? scanJpegMarkers(u8) : [];

    // Re-encode via offscreen canvas to strip 100% of EXIF, GPS, XMP, Device Serial & Thumbnail metadata
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close?.();
      const outMime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, outMime, 0.92));
      if (!blob) return { cleanedFile: file, stripped: false, warnings };
      const cleanedFile = new File([blob], file.name, { type: outMime, lastModified: Date.now() });
      return { cleanedFile, stripped: true, warnings };
    } catch {
      return { cleanedFile: file, stripped: false, warnings };
    }
  }

  async function inspectPdfMetadata(file) {
    const warnings = [];
    if (!file || !/\.pdf$/i.test(file.name)) return warnings;
    try {
      const buf = await file.arrayBuffer();
      const slice = new Uint8Array(buf.slice(0, Math.min(buf.byteLength, 256 * 1024)));
      const tail = buf.byteLength > 256 * 1024 ? new Uint8Array(buf.slice(Math.max(0, buf.byteLength - 131072))) : new Uint8Array(0);
      const text = new TextDecoder('latin1').decode(slice) + '\n' + new TextDecoder('latin1').decode(tail);
      const patterns = [
        { key: 'Author', re: /\/Author\s*\(([^)]{1,80})\)/ },
        { key: 'Creator', re: /\/Creator\s*\(([^)]{1,80})\)/ },
        { key: 'Producer', re: /\/Producer\s*\(([^)]{1,80})\)/ }
      ];
      for (const p of patterns) {
        const m = text.match(p.re);
        if (m && m[1] && m[1].trim()) {
          warnings.push(`PDF /${p.key}: "${m[1].trim().slice(0, 50)}"`);
        }
      }
      if (/xmp:CreatorTool|dc:creator/i.test(text)) {
        warnings.push('PDF XMP metadata tags present (/xmp:CreatorTool or dc:creator)');
      }
    } catch {}
    return warnings;
  }

  function inspectDocxXmlPrivacy({ coreXml = '', commentsXml = '', docXml = '' } = {}) {
    const findings = [];
    if (coreXml) {
      try {
        const xml = new DOMParser().parseFromString(coreXml, 'application/xml');
        const readTag = (local) => {
          const el = Array.from(xml.getElementsByTagName('*')).find(n => n.localName === local);
          return el?.textContent?.trim() || '';
        };
        const creator = readTag('creator');
        const lastMod = readTag('lastModifiedBy');
        if (creator) findings.push(`DOCX Author Metadata: "${creator}"`);
        if (lastMod && lastMod !== creator) findings.push(`DOCX Last Modified By: "${lastMod}"`);
      } catch {}
    }
    if (commentsXml) {
      const count = (commentsXml.match(/<w:comment\b/g) || []).length;
      if (count > 0) findings.push(`DOCX Hidden Comments: ${count} comment(s) inside word/comments.xml (not imported to public post)`);
    }
    if (docXml) {
      const ins = (docXml.match(/<w:ins\b/g) || []).length;
      const del = (docXml.match(/<w:del\b/g) || []).length;
      if (ins > 0 || del > 0) {
        findings.push(`DOCX Track Changes detected: ${ins} insertions, ${del} hidden deletions inside XML`);
      }
    }
    return findings;
  }

  function scanContentForPiiAndTrackers(fields = {}) {
    const texts = [
      fields.titleMm, fields.titleEn, fields.excerptMm, fields.excerptEn,
      fields.contentMm, fields.contentEn, fields.methodologyMm, fields.methodologyEn
    ].map(x => String(x || '')).join('\n');
    const plain = texts.replace(/<[^>]+>/g, ' ');
    const warnings = [];

    const emails = Array.from(new Set(plain.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || []));
    if (emails.length) {
      warnings.push({
        type: 'pii',
        label: `Email address တွေ့ရှိ (${emails.length})`,
        detail: emails.slice(0, 3).join(', ')
      });
    }

    const phones = Array.from(new Set(plain.match(/(?:\+?95[\s-]?9\d{7,9}|\b09[\s-]?\d{7,9}\b|\+\d{1,3}[\s-]?\d{6,11})/g) || []));
    if (phones.length) {
      warnings.push({
        type: 'pii',
        label: `Phone number တွေ့ရှိ (${phones.length})`,
        detail: phones.slice(0, 3).map(p => p.slice(0, 5) + '****').join(', ')
      });
    }

    const ips = Array.from(new Set(plain.match(/\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g) || []));
    if (ips.length) {
      warnings.push({
        type: 'pii',
        label: `IPv4 Address တွေ့ရှိ (${ips.length})`,
        detail: ips.slice(0, 3).join(', ')
      });
    }

    const trackerLinks = [];
    const hrefRe = /\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi;
    let m;
    while ((m = hrefRe.exec(texts)) !== null) {
      try {
        const u = new URL(m[1]);
        const hits = TRACKING_KEYS.filter(k => u.searchParams.has(k));
        if (hits.length) trackerLinks.push(`${u.hostname} (${hits.join(', ')})`);
      } catch {}
    }
    if (trackerLinks.length) {
      warnings.push({
        type: 'tracker',
        label: `Tracking Parameters ပါသော Link များ (${trackerLinks.length})`,
        detail: trackerLinks.slice(0, 3).join('; ')
      });
    }
    return warnings;
  }

  function stripTrackingParamsFromHtml(html = '') {
    return String(html || '').replace(/\bhref\s*=\s*(["'])(https?:\/\/[^"']+)\1/gi, (full, q, rawUrl) => {
      try {
        const u = new URL(rawUrl);
        let changed = false;
        for (const k of TRACKING_KEYS) {
          if (u.searchParams.has(k)) {
            u.searchParams.delete(k);
            changed = true;
          }
        }
        return changed ? `href=${q}${u.toString()}${q}` : full;
      } catch {
        return full;
      }
    });
  }

  window.HtetPrivacy = {
    inspectImageAndStripMetadata,
    inspectPdfMetadata,
    inspectDocxXmlPrivacy,
    scanContentForPiiAndTrackers,
    stripTrackingParamsFromHtml
  };
})();
