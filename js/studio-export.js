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

  /** Parse all ZIP entries (STORE + DEFLATE) on demand */
  async function readZipArchive(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocdPos = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
    }
    if (eocdPos < 0) throw new Error('Invalid ZIP / DOCX file');
    const cdOffset = view.getUint32(eocdPos + 16, true);
    const total = view.getUint16(eocdPos + 10, true);
    const entries = new Map();
    const lowerEntries = new Map();
    let p = cdOffset;
    for (let i = 0; i < total; i++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      const comp = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extLen = view.getUint16(p + 30, true);
      const cmtLen = view.getUint16(p + 32, true);
      const lfhOffset = view.getUint32(p + 42, true);
      const rawName = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const normName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
      const meta = { comp, compSize, lfhOffset };
      entries.set(normName, meta);
      lowerEntries.set(normName.toLowerCase(), meta);
      p += 46 + nameLen + extLen + cmtLen;
    }

    const findEntry = (targetName) => {
      const cleaned = String(targetName || '').replace(/\\/g, '/').replace(/^\/+/, '');
      const parts = [];
      for (const seg of cleaned.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') { parts.pop(); continue; }
        parts.push(seg);
      }
      const norm = parts.join('/');
      return entries.get(norm) || lowerEntries.get(norm.toLowerCase()) || null;
    };

    const getBytes = async (targetName) => {
      const meta = findEntry(targetName);
      if (!meta) return null;
      const lNameLen = view.getUint16(meta.lfhOffset + 26, true);
      const lExtLen = view.getUint16(meta.lfhOffset + 28, true);
      const dataStart = meta.lfhOffset + 30 + lNameLen + lExtLen;
      const slice = bytes.subarray(dataStart, dataStart + meta.compSize);
      if (meta.comp === 0) return slice;
      if (meta.comp === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const out = await new Response(new Blob([slice]).stream().pipeThrough(ds)).arrayBuffer();
        return new Uint8Array(out);
      }
      throw new Error('Browser cannot inflate compressed DOCX stream');
    };

    const getText = async (targetName) => {
      const b = await getBytes(targetName);
      return b ? dec.decode(b) : null;
    };

    return { entries, getBytes, getText };
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function guessImageMime(path, bytes = null) {
    const low = String(path || '').toLowerCase();
    if (low.endsWith('.png')) return 'image/png';
    if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
    if (low.endsWith('.webp')) return 'image/webp';
    if (low.endsWith('.gif')) return 'image/gif';
    if (low.endsWith('.svg')) return 'image/svg+xml';
    if (bytes && bytes.length >= 12) {
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
      if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
    }
    return '';
  }

  function getWAttr(el, localName) {
    if (!el) return '';
    return el.getAttribute(`w:${localName}`) ?? el.getAttribute(localName) ?? '';
  }

  function directChildren(el, localName) {
    if (!el) return [];
    const out = [];
    for (const ch of el.children) {
      if (!localName || ch.localName === localName) out.push(ch);
    }
    return out;
  }

  function firstDirectChild(el, localName) {
    if (!el) return null;
    for (const ch of el.children) {
      if (ch.localName === localName) return ch;
    }
    return null;
  }

  function parseRelsXml(xmlStr) {
    const map = new Map();
    if (!xmlStr) return map;
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    for (const rel of doc.getElementsByTagNameNS('*', 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target') || '';
      const type = rel.getAttribute('Type') || '';
      const mode = rel.getAttribute('TargetMode') || '';
      if (id) map.set(id, { target, type, mode });
    }
    return map;
  }

  function parseStylesXml(xmlStr) {
    const styles = new Map();
    let docDefaultRPr = null;
    let docDefaultPPr = null;
    if (!xmlStr) return { styles, docDefaultRPr, docDefaultPPr };
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const dd = doc.getElementsByTagNameNS('*', 'docDefaults')[0];
    if (dd) {
      const rPrDef = firstDirectChild(dd, 'rPrDefault');
      const pPrDef = firstDirectChild(dd, 'pPrDefault');
      docDefaultRPr = firstDirectChild(rPrDef, 'rPr');
      docDefaultPPr = firstDirectChild(pPrDef, 'pPr');
    }
    for (const st of doc.getElementsByTagNameNS('*', 'style')) {
      const id = getWAttr(st, 'styleId');
      if (!id) continue;
      const nameEl = firstDirectChild(st, 'name');
      const basedOnEl = firstDirectChild(st, 'basedOn');
      const pPr = firstDirectChild(st, 'pPr');
      const rPr = firstDirectChild(st, 'rPr');
      const outlineEl = firstDirectChild(pPr, 'outlineLvl');
      const numPr = firstDirectChild(pPr, 'numPr');
      const numIdEl = firstDirectChild(numPr, 'numId');
      const ilvlEl = firstDirectChild(numPr, 'ilvl');
      const jcEl = firstDirectChild(pPr, 'jc');
      const pBdr = firstDirectChild(pPr, 'pBdr');
      styles.set(id, {
        id,
        name: getWAttr(nameEl, 'val'),
        basedOn: getWAttr(basedOnEl, 'val'),
        outlineLvl: outlineEl ? Number(getWAttr(outlineEl, 'val')) : null,
        numId: numIdEl ? getWAttr(numIdEl, 'val') : '',
        ilvl: ilvlEl ? Number(getWAttr(ilvlEl, 'val')) : 0,
        jc: jcEl ? getWAttr(jcEl, 'val') : '',
        hasLeftBorder: !!firstDirectChild(pBdr, 'left'),
        rPr
      });
    }
    return { styles, docDefaultRPr, docDefaultPPr };
  }

  function parseCorePropsXml(xmlStr) {
    if (!xmlStr) return {};
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const getTag = (name) => (doc.getElementsByTagNameNS('*', name)[0]?.textContent || '').trim();
    const keywordsRaw = getTag('keywords') || getTag('subject');
    const keywords = keywordsRaw
      ? keywordsRaw.split(/[,;၊·]+/).map(s => s.trim()).filter(Boolean)
      : [];
    return {
      title: getTag('title'),
      creator: getTag('creator'),
      description: getTag('description'),
      keywords
    };
  }

  function parseNumberingXml(xmlStr) {
    const absMap = new Map();
    const numMap = new Map();
    if (!xmlStr) return { getListMeta: () => null, getListTag: () => null };
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const toListSpec = (fmt) => {
      const f = String(fmt || 'bullet').toLowerCase();
      if (f === 'none') return null;
      if (f === 'bullet') return { tag: 'ul', listStyle: '' };
      if (f === 'lowerletter') return { tag: 'ol', listStyle: 'lower-alpha' };
      if (f === 'upperletter') return { tag: 'ol', listStyle: 'upper-alpha' };
      if (f === 'lowerroman') return { tag: 'ol', listStyle: 'lower-roman' };
      if (f === 'upperroman') return { tag: 'ol', listStyle: 'upper-roman' };
      return { tag: 'ol', listStyle: '' };
    };
    for (const abs of doc.getElementsByTagNameNS('*', 'abstractNum')) {
      const absId = getWAttr(abs, 'abstractNumId');
      const lvls = new Map();
      for (const lvl of directChildren(abs, 'lvl')) {
        const ilvl = Number(getWAttr(lvl, 'ilvl') || 0);
        const fmt = getWAttr(firstDirectChild(lvl, 'numFmt'), 'val') || 'bullet';
        lvls.set(ilvl, toListSpec(fmt));
      }
      absMap.set(absId, lvls);
    }
    for (const num of doc.getElementsByTagNameNS('*', 'num')) {
      const numId = getWAttr(num, 'numId');
      const absRef = getWAttr(firstDirectChild(num, 'abstractNumId'), 'val');
      const overrides = new Map();
      for (const ov of directChildren(num, 'lvlOverride')) {
        const ilvl = Number(getWAttr(ov, 'ilvl') || 0);
        const ovLvl = firstDirectChild(ov, 'lvl');
        if (ovLvl) {
          const fmt = getWAttr(firstDirectChild(ovLvl, 'numFmt'), 'val');
          if (fmt) overrides.set(ilvl, toListSpec(fmt));
        }
      }
      if (numId) numMap.set(numId, { absRef, overrides });
    }
    const getListMeta = (numId, ilvl) => {
      const entry = numMap.get(String(numId));
      if (!entry) return { tag: 'ul', listStyle: '' };
      const lvlIdx = Number(ilvl || 0);
      if (entry.overrides.has(lvlIdx)) return entry.overrides.get(lvlIdx);
      const lvls = absMap.get(entry.absRef);
      if (lvls && lvls.has(lvlIdx)) return lvls.get(lvlIdx);
      return { tag: 'ul', listStyle: '' };
    };
    return {
      getListMeta,
      getListTag(numId, ilvl) {
        const m = getListMeta(numId, ilvl);
        return m ? m.tag : null;
      }
    };
  }

  function parseNotesXml(xmlStr, noteTagName) {
    const notes = new Map();
    if (!xmlStr) return notes;
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    for (const n of doc.getElementsByTagNameNS('*', noteTagName)) {
      const id = getWAttr(n, 'id');
      const type = getWAttr(n, 'type');
      if (!id || type === 'separator' || type === 'continuationSeparator') continue;
      notes.set(id, n);
    }
    return notes;
  }

  function resolveStyleMeta(styleId, stylesData) {
    const stylesMap = stylesData.styles || stylesData;
    const seen = new Set();
    let cur = stylesMap.get(styleId);
    const rPrChain = [];
    const out = { names: [], outlineLvl: null, numId: '', ilvl: 0, jc: '', hasLeftBorder: false, rPrList: [] };
    if (stylesData.docDefaultRPr) out.rPrList.push(stylesData.docDefaultRPr);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      if (cur.name) out.names.push(cur.name);
      if (out.outlineLvl === null && cur.outlineLvl !== null && Number.isFinite(cur.outlineLvl)) out.outlineLvl = cur.outlineLvl;
      if (!out.numId && cur.numId) { out.numId = cur.numId; out.ilvl = cur.ilvl; }
      if (!out.jc && cur.jc) out.jc = cur.jc;
      if (cur.hasLeftBorder) out.hasLeftBorder = true;
      if (cur.rPr) rPrChain.unshift(cur.rPr);
      cur = cur.basedOn ? stylesMap.get(cur.basedOn) : null;
    }
    out.rPrList.push(...rPrChain);
    return out;
  }

  function readBoolProp(rPr, name) {
    const el = firstDirectChild(rPr, name);
    if (!el) return null;
    const v = getWAttr(el, 'val').toLowerCase();
    return v !== '0' && v !== 'false' && v !== 'off';
  }

  function mergeRunProps(rPrNodes) {
    const props = { bold: false, italic: false, underline: false, strike: false, vertAlign: '', highlight: '', shdFill: '', color: '', font: '', sz: 0 };
    for (const rPr of rPrNodes) {
      if (!rPr) continue;
      const b = readBoolProp(rPr, 'b');
      const bCs = readBoolProp(rPr, 'bCs');
      if (b !== null) props.bold = b;
      else if (bCs !== null) props.bold = bCs;
      const i = readBoolProp(rPr, 'i');
      const iCs = readBoolProp(rPr, 'iCs');
      if (i !== null) props.italic = i;
      else if (iCs !== null) props.italic = iCs;
      const uEl = firstDirectChild(rPr, 'u');
      if (uEl) props.underline = getWAttr(uEl, 'val').toLowerCase() !== 'none';
      const s = readBoolProp(rPr, 'strike') ?? readBoolProp(rPr, 'dstrike');
      if (s !== null) props.strike = s;
      const va = firstDirectChild(rPr, 'vertAlign');
      if (va) props.vertAlign = getWAttr(va, 'val').toLowerCase();
      const hl = firstDirectChild(rPr, 'highlight');
      if (hl) props.highlight = getWAttr(hl, 'val').toLowerCase();
      const shd = firstDirectChild(rPr, 'shd');
      if (shd) {
        const sf = getWAttr(shd, 'fill');
        if (sf && /^[0-9a-f]{6}$/i.test(sf) && !/^(ffffff|auto)$/i.test(sf)) props.shdFill = `#${sf}`;
      }
      const col = firstDirectChild(rPr, 'color');
      if (col) {
        const cv = getWAttr(col, 'val');
        if (cv && cv.toLowerCase() !== 'auto' && /^[0-9a-f]{6}$/i.test(cv)) props.color = `#${cv}`;
      }
      const rf = firstDirectChild(rPr, 'rFonts');
      if (rf) props.font = getWAttr(rf, 'ascii') || getWAttr(rf, 'hAnsi') || getWAttr(rf, 'cs') || props.font;
      const sz = firstDirectChild(rPr, 'sz');
      const szCs = firstDirectChild(rPr, 'szCs');
      const sv = sz ? Number(getWAttr(sz, 'val')) : 0;
      const scv = szCs ? Number(getWAttr(szCs, 'val')) : 0;
      const bestSz = Math.max(Number.isFinite(sv) ? sv : 0, Number.isFinite(scv) ? scv : 0);
      if (bestSz > 0) props.sz = bestSz;
    }
    return props;
  }

  function detectHeadingLevel(pStyleId, styleMeta, pPr, runsInfo, defaultSz = 24) {
    const directOutline = firstDirectChild(pPr, 'outlineLvl');
    if (directOutline) {
      const lvl = Number(getWAttr(directOutline, 'val'));
      if (Number.isFinite(lvl) && lvl >= 0 && lvl <= 5) return lvl + 1;
    }
    const candidates = [pStyleId, ...styleMeta.names].filter(Boolean);
    for (const raw of candidates) {
      const s = raw.trim().toLowerCase();
      if (s === 'title' || s === 'document title') return 1;
      if (s === 'subtitle') return 2;
      const m = s.match(/^(?:heading|toc\s*heading|h|ခေါင်းစဉ်)\s*([1-6])$/i) || s.match(/^([1-6])$/);
      if (m) return Number(m[1]);
      if (/^(?:heading|chapter|section)\s*([1-6])/i.test(s)) return Number(s.match(/([1-6])/)[1]);
      if (/(?:^|\s)chapter(?:\s|$)/i.test(s)) return 1;
    }
    if (styleMeta.outlineLvl !== null && styleMeta.outlineLvl >= 0 && styleMeta.outlineLvl <= 5) {
      return styleMeta.outlineLvl + 1;
    }

    // Strict heuristic for Burmese & English manual headings (avoids promoting bold body sentences)
    const pt = (runsInfo.plainText || '').trim();
    const ptBody = pt.replace(/^(?:[၀-၉\d]{1,2}(?:\.[၀-၉\d]{1,2})?[။\)\.]|\([၀-၉\d]{1,2}\))\s*/, '').trim();
    const sentenceCount = ptBody.split(/[။.!?]+/).filter(x => x.trim().length > 0).length;
    if (runsInfo.textLen > 0 && runsInfo.textLen <= 115 && sentenceCount <= 1 && !/[,၊]$/.test(pt)) {
      const isSectionPrefix = /^([၀-၉\d]{1,2}[။\)]|\([၀-၉\d]{1,2}\)|[0-9]{1,2}\.\s+\S|အခန်း\s*[\(（]?[၀-၉\d]+|(?:Chapter|Section|Part)\s+[0-9IVX]+|နိဒါန်း|နိဂုံး|အကျဉ်းချုပ်|ကိုးကားချက်များ|ကျမ်းကိုးစာရင်း|abstract|keywords?|references?|bibliography|introduction|conclusion|methodology)/i.test(pt);
      const isSubNumbered = /^([၀-၉\d]+\.[၀-၉\d]+|\([က-အa-zA-Z0-9]\))/.test(pt);
      const startsWithProseConnector = /^(?:သို့သော်|ထို့ကြောင့်|ထို့အပြင်|ဥပမာ|သို့ဖြစ်ရာ|အမှန်စင်စစ်|တစ်နည်းအားဖြင့်|တကယ်တော့|အထူးသဖြင့်|အကယ်၍|however\b|therefore\b|moreover\b|furthermore\b|meanwhile\b|in addition\b|for example\b)/i.test(pt);
      const hasProseEnding = /(?:[။.]|(?:သည်|ပေ|မည်|ပြီ|၏|တယ်|ဘူး|ပါ)[။\s]*)$/.test(pt);
      const effSz = runsInfo.minSz || defaultSz;

      // Distinctly larger font size (>= 3pt bigger than body default)
      if (effSz >= 36 && !startsWithProseConnector && runsInfo.textLen <= 95) return 1;
      if (effSz >= defaultSz + 6 && !startsWithProseConnector && runsInfo.textLen <= 95 && (!hasProseEnding || isSectionPrefix)) {
        return isSubNumbered ? 3 : 2;
      }

      // Same-size bold text: ONLY promote if numbered section prefix OR short non-sentence title
      if (runsInfo.allBold && !startsWithProseConnector) {
        if (isSectionPrefix && runsInfo.textLen <= 95) return isSubNumbered ? 3 : 2;
        if (!hasProseEnding && runsInfo.textLen <= 60) return isSubNumbered ? 3 : 2;
      }
      if (isSectionPrefix && runsInfo.textLen <= 80 && effSz >= defaultSz + 2) {
        return isSubNumbered ? 3 : 2;
      }
    }
    return 0;
  }

  function extractStructuredMetadata(items, coreProps) {
    const isMyText = (s) => /[\u1000-\u109F]/.test(String(s || ''));
    const stripTags = (h) => new DOMParser().parseFromString(`<div>${h || ''}</div>`, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    const meta = {
      titleMm: '',
      titleEn: '',
      abstractMm: '',
      abstractEn: '',
      keywords: Array.isArray(coreProps.keywords) ? [...coreProps.keywords] : [],
      methodology: '',
      references: [],
      chapters: [],
      author: coreProps.creator || '',
      bodyItems: []
    };

    if (coreProps.title) {
      if (isMyText(coreProps.title)) meta.titleMm = coreProps.title;
      else meta.titleEn = coreProps.title;
    }

    let mode = 'body';
    let abstractLines = [];
    let methodLines = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it.type === 'hr') {
        meta.bodyItems.push(it);
        continue;
      }
      const txt = stripTags(it.html);
      const isHead = it.type === 'block' && /^<h([1-6])\b/i.test(it.html);
      const headLevel = isHead ? Number(it.html.match(/^<h([1-6])/i)[1]) : 0;

      // Capture top Document Title (first Title-styled H1 or opening H1 before body starts)
      if (!meta.titleMm && !meta.titleEn && isHead && (it.isTitleStyle || (i === 0 && headLevel === 1))) {
        if (isMyText(txt)) meta.titleMm = txt;
        else meta.titleEn = txt;
        if (it.isTitleStyle) continue; // move document title to CMS Title field without duplicating top banner
      }

      // Detect Keywords line anywhere near top or under abstract
      const kwMatch = txt.match(/^(?:Keywords?|Key\s*words|အဓိက\s*စကားလုံးများ|သော့ချက်စကားလုံးများ)\s*[:\-—–]\s*(.+)$/i);
      if (kwMatch) {
        const kws = kwMatch[1].split(/[,;၊·]+/).map(s => s.trim()).filter(Boolean);
        kws.forEach(k => { if (!meta.keywords.includes(k)) meta.keywords.push(k); });
        continue;
      }

      if (isHead) {
        if (/^(?:(?:abstract|executive\s+summary|summary)\b|အကျဉ်းချုပ်)\s*[:：]?$/i.test(txt)) {
          mode = 'abstract';
          continue;
        }
        if (/^(?:(?:references|bibliography|works\s+cited|literature\s+cited)\b|ကိုးကားချက်များ|ကျမ်းကိုးစာရင်း)\s*[:：]?$/i.test(txt)) {
          mode = 'references';
          continue;
        }
        if (/^(?:(?:research\s+methodology|methodology|research\s+design|methods|theoretical\s+framework|conceptual\s+framework|data\s+sources|research\s+limitations|research\s+questions)\b|သုတေသနလေ့လာမှုနည်းလမ်း|သုတေသန\s*နည်းလမ်း|သုတေသန\s*နည်းစနစ်|အသုံးပြုထားသော\s*လေ့လာမှုနည်းလမ်းများ|လေ့လာမှုနည်းလမ်းများ|သီအိုရီဆိုင်ရာ\s*အခြေခံများ|အချက်အလက်ရင်းမြစ်များ|လေ့လာမှု၏\s*အကန့်အသတ်များ|သုတေသနမေးခွန်းများ)\b/i.test(txt)) {
          if (mode === 'methodology') methodLines.push(txt);
          else mode = 'methodology';
          continue;
        }
        if (/^(?:Publication History\s*\/?\s*Journal|Publication Information|Journal Metadata|Category|Categories|Tags|Article Tags)\s*[:：]?$/i.test(txt)) {
          mode = txt.toLowerCase().startsWith('pub') || txt.toLowerCase().startsWith('jour') ? 'pubinfo' : txt.toLowerCase().startsWith('cat') ? 'category' : 'tags';
          continue;
        }
        if (mode === 'methodology' && /(?:Research Design|Research Questions|Research Methods|Analytical|Theoretical Framework|Conceptual Framework|Data Sources|Limitations|Ethical|Scope|သုတေသနမေးခွန်း|သုတေသနလေ့လာမှု|လေ့လာမှုနည်းလမ်း|သီအိုရီ|အချက်အလက်ရင်းမြစ်|အကန့်အသတ်|ကျင့်ဝတ်)/i.test(txt)) {
          methodLines.push(txt);
          continue;
        }
        mode = 'body';
      }

      // Also detect inline "Abstract: ..." or bold/plain "References" header lines when not Heading-styled
      const inlineAbsMatch = txt.match(/^(?:Abstract|Executive Summary|အကျဉ်းချုပ်)\s*[:：]\s*(.+)$/i);
      if (inlineAbsMatch && mode === 'body' && !abstractLines.length) {
        abstractLines.push(inlineAbsMatch[1].trim());
        continue;
      }
      if (/^(?:References|Bibliography|Works Cited|ကိုးကားချက်များ|ကျမ်းကိုးစာရင်း)\s*[:：]?$/i.test(txt) && txt.length < 40) {
        mode = 'references';
        continue;
      }

      if (mode === 'abstract') {
        if (txt) abstractLines.push(txt);
        continue;
      }
      if (mode === 'references') {
        if (it.type === 'list' || /^<p\b/i.test(it.html)) {
          if (txt && txt.length > 4) meta.references.push(txt.replace(/^\[\d+\]\s*/, ''));
          continue;
        }
      }
      if (mode === 'pubinfo' || mode === 'category' || mode === 'tags') {
        continue;
      }
      if (mode === 'methodology' && txt) {
        if (it.type === 'list') {
          const tmp = new DOMParser().parseFromString(`<div>${it.html}</div>`, 'text/html');
          Array.from(tmp.querySelectorAll('li')).forEach((li, liIdx) => {
            const lt = (li.textContent || '').replace(/\s+/g, ' ').trim();
            if (lt) methodLines.push(`${/^<ol/i.test(it.html) ? `${liIdx + 1}.` : '•'} ${lt}`);
          });
        } else {
          methodLines.push(txt);
        }
        continue;
      }

      if (isHead) {
        meta.chapters.push({ level: headLevel, text: txt });
      }
      meta.bodyItems.push(it);
    }

    if (abstractLines.length) {
      const joined = abstractLines.join(' ');
      if (isMyText(joined)) meta.abstractMm = joined;
      else meta.abstractEn = joined;
    } else if (coreProps.description) {
      if (isMyText(coreProps.description)) meta.abstractMm = coreProps.description;
      else meta.abstractEn = coreProps.description;
    } else {
      // Fallback: first substantive paragraph for summary if empty
      const firstPara = meta.bodyItems.find(x => x.type === 'block' && /^<p\b/i.test(x.html));
      if (firstPara) {
        const preview = stripTags(firstPara.html).slice(0, 260);
        if (isMyText(preview)) meta.abstractMm = preview;
        else meta.abstractEn = preview;
      }
    }

    if (methodLines.length) meta.methodology = methodLines.join('\n');
    return meta;
  }

  /** Parse .docx -> { html, meta } preserving tables, headings, captions, images, links, footnotes & CMS metadata */
  async function parseDocx(file) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    // Helpful error if someone drops a legacy binary .doc file instead of .docx
    if (u8.length >= 4 && u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) {
      throw new Error('ဤဖိုင်သည် .doc (Word 97-2003) ဖိုင်ဟောင်းဖြစ်နေပါသည်။ Word/Pages တွင် .docx (Word Document) အဖြစ် Save As လုပ်ပြီး ပြန်ထည့်ပါ။');
    }
    const zip = await readZipArchive(buf);
    const rootRels = parseRelsXml(await zip.getText('_rels/.rels'));
    let mainDocPath = 'word/document.xml';
    for (const rel of rootRels.values()) {
      if (/\/officeDocument$/i.test(rel.type) && rel.target) {
        mainDocPath = rel.target.replace(/^\/+/, '');
        break;
      }
    }
    const docDir = mainDocPath.includes('/') ? mainDocPath.slice(0, mainDocPath.lastIndexOf('/') + 1) : '';
    const docFileName = mainDocPath.split('/').pop();
    const xmlStr = (await zip.getText(mainDocPath)) || (await zip.getText('word/document.xml'));
    if (!xmlStr) throw new Error('word/document.xml not found inside DOCX');

    const [stylesXml, numberingXml, relsXml, fnRelsXml, enRelsXml, footnotesXml, endnotesXml, coreXml, commentsXml] = await Promise.all([
      zip.getText(`${docDir}styles.xml`),
      zip.getText(`${docDir}numbering.xml`),
      zip.getText(`${docDir}_rels/${docFileName}.rels`),
      zip.getText(`${docDir}_rels/footnotes.xml.rels`),
      zip.getText(`${docDir}_rels/endnotes.xml.rels`),
      zip.getText(`${docDir}footnotes.xml`),
      zip.getText(`${docDir}endnotes.xml`),
      zip.getText('docProps/core.xml'),
      zip.getText(`${docDir}comments.xml`)
    ]);

    const stylesData = parseStylesXml(stylesXml);
    const defaultProps = stylesData.docDefaultRPr ? mergeRunProps([stylesData.docDefaultRPr]) : { sz: 24 };
    const normalStyle = stylesData.styles.get('Normal') || Array.from(stylesData.styles.values()).find(s => /^normal$/i.test(s.name || ''));
    const normalProps = normalStyle?.rPr ? mergeRunProps([stylesData.docDefaultRPr, normalStyle.rPr]) : defaultProps;
    const defaultSz = normalProps.sz || defaultProps.sz || 24;
    const numbering = parseNumberingXml(numberingXml);
    const relsMap = parseRelsXml(relsXml);
    const fnRelsMap = parseRelsXml(fnRelsXml);
    const enRelsMap = parseRelsXml(enRelsXml);
    const footnotesMap = parseNotesXml(footnotesXml, 'footnote');
    const endnotesMap = parseNotesXml(endnotesXml, 'endnote');
    const coreProps = parseCorePropsXml(coreXml);
    const mediaDataCache = new Map();
    const collectedNotes = [];

    const resolveZipMediaPath = (target) => {
      const t = String(target || '').replace(/\\/g, '/').trim();
      if (!t) return '';
      if (t.startsWith('/')) return t.replace(/^\/+/, '');
      if (t.startsWith(`${docDir}`)) return t;
      return `${docDir}${t}`;
    };

    const resolveMediaDataUrl = async (rId, activeRels = relsMap) => {
      if (!rId) return '';
      const cacheKey = `${activeRels === relsMap ? 'doc' : 'note'}:${rId}`;
      if (mediaDataCache.has(cacheKey)) return mediaDataCache.get(cacheKey);
      const rel = activeRels.get(rId) || relsMap.get(rId);
      if (!rel || !rel.target) return '';
      if (rel.mode === 'External' && /^https?:\/\//i.test(rel.target)) {
        mediaDataCache.set(cacheKey, rel.target);
        return rel.target;
      }
      const normalized = resolveZipMediaPath(rel.target);
      const rawBytes = await zip.getBytes(normalized);
      if (!rawBytes) return '';
      const mime = guessImageMime(normalized, rawBytes);
      if (!mime) return '';
      let dataUrl = '';
      if (mime === 'image/svg+xml') {
        const cleanSvg = dec.decode(rawBytes).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
        dataUrl = `data:${mime};base64,${bytesToBase64(enc.encode(cleanSvg))}`;
      } else {
        dataUrl = `data:${mime};base64,${bytesToBase64(rawBytes)}`;
      }
      mediaDataCache.set(cacheKey, dataUrl);
      return dataUrl;
    };

    const renderRun = async (rEl, baseRPrList, stats, activeRels = relsMap, options = {}) => {
      const directRPr = firstDirectChild(rEl, 'rPr');
      const props = mergeRunProps([...baseRPrList, directRPr]);
      let out = '';
      let runText = '';

      const processMediaContainer = async (containerEl) => {
        const blip = containerEl.getElementsByTagNameNS('*', 'blip')[0];
        const imgData = containerEl.getElementsByTagNameNS('*', 'imagedata')[0];
        const rId = blip?.getAttribute('r:embed') || blip?.getAttribute('r:link') || imgData?.getAttribute('r:id') || '';
        const docPr = containerEl.getElementsByTagNameNS('*', 'docPr')[0];
        const extent = containerEl.getElementsByTagNameNS('*', 'extent')[0];
        const cx = Number(extent?.getAttribute('cx') || 0);
        const widthPx = cx > 0 ? Math.min(900, Math.max(48, Math.round(cx / 9525))) : 0;
        const alt = docPr?.getAttribute('descr') || docPr?.getAttribute('title') || docPr?.getAttribute('name') || 'Imported image';
        const src = await resolveMediaDataUrl(rId, activeRels);
        if (src) {
          const wStyle = widthPx ? ` style="max-width:100%;width:${widthPx}px"` : '';
          out += `<img src="${escXml(src)}" alt="${escXml(alt)}"${wStyle}>`;
          stats.hasMedia = true;
          return true;
        }
        // Extract text from Word Text Boxes (w:txbxContent) inside shapes if no image found
        const txbx = containerEl.getElementsByTagNameNS('*', 'txbxContent')[0];
        if (txbx) {
          const boxTexts = [];
          for (const tp of txbx.getElementsByTagNameNS('*', 'p')) {
            const tx = Array.from(tp.getElementsByTagNameNS('*', 't')).map(t => t.textContent || '').join('').trim();
            if (tx) boxTexts.push(escXml(tx));
          }
          if (boxTexts.length) {
            out += boxTexts.join('<br>');
            runText += boxTexts.join(' ');
          }
        }
        return false;
      };

      for (const ch of rEl.children) {
        const ln = ch.localName;
        if (ln === 't') {
          const t = ch.textContent || '';
          runText += t;
          out += escXml(t);
        } else if (ln === 'noBreakHyphen') {
          runText += '-';
          out += '-';
        } else if (ln === 'br' || ln === 'cr') {
          out += '<br>';
        } else if (ln === 'tab') {
          out += '&emsp;';
          runText += ' ';
        } else if (ln === 'sym') {
          const codeHex = getWAttr(ch, 'char');
          if (codeHex && /^[0-9a-f]+$/i.test(codeHex)) {
            const symChar = String.fromCodePoint(parseInt(codeHex, 16));
            out += escXml(symChar);
            runText += symChar;
          }
        } else if (ln === 'drawing' || ln === 'pict') {
          await processMediaContainer(ch);
        } else if (ln === 'AlternateContent') {
          const choice = firstDirectChild(ch, 'Choice') || firstDirectChild(ch, 'Fallback');
          if (choice) {
            const innerMedia = firstDirectChild(choice, 'drawing') || firstDirectChild(choice, 'pict') || choice;
            await processMediaContainer(innerMedia);
          }
        } else if (ln === 'footnoteReference' || ln === 'endnoteReference') {
          const id = getWAttr(ch, 'id');
          const prefix = ln === 'endnoteReference' ? 'en' : 'fn';
          const srcMap = ln === 'endnoteReference' ? endnotesMap : footnotesMap;
          if (id && srcMap.has(id)) {
            const noteKey = `${prefix}-${id}`;
            const label = prefix === 'en' ? `E${id}` : `${id}`;
            if (!collectedNotes.some(x => x.key === noteKey)) {
              collectedNotes.push({ key: noteKey, refId: `${prefix}ref-${id}`, prefix, label, el: srcMap.get(id) });
            }
            out += `<sup class="footnote-ref" id="${escXml(prefix + 'ref-' + id)}"><a href="#${escXml(noteKey)}">[${escXml(label)}]</a></sup>`;
            stats.hasInlineMarkup = true;
          }
        }
      }

      if (!out) return '';
      if (runText.trim()) {
        stats.textLen += runText.trim().length;
        stats.plainText += runText;
        if (!props.bold) stats.allBold = false;
        if (props.sz > 0) stats.minSz = stats.minSz ? Math.min(stats.minSz, props.sz) : props.sz;
      }

      if (stats.hasMedia && /^<img\b/.test(out)) return out;

      let wrapped = out;
      const isMono = /consolas|courier|menlo|monaco|fira code|jetbrains/i.test(props.font);
      if (isMono) wrapped = `<code>${wrapped}</code>`;
      if (props.bold) wrapped = `<strong>${wrapped}</strong>`;
      if (props.italic) wrapped = `<em>${wrapped}</em>`;
      if (props.underline) wrapped = `<u>${wrapped}</u>`;
      if (props.strike) wrapped = `<s>${wrapped}</s>`;
      if (props.vertAlign === 'superscript') wrapped = `<sup>${wrapped}</sup>`;
      else if (props.vertAlign === 'subscript') wrapped = `<sub>${wrapped}</sub>`;
      if (props.highlight && props.highlight !== 'none') {
        const hlColors = { yellow: '#fef08a', green: '#bbf7d0', cyan: '#bae6fd', magenta: '#fbcfe8', red: '#fecaca', lightgray: '#e5e7eb' };
        const bg = hlColors[props.highlight];
        wrapped = bg ? `<mark style="background-color:${bg}">${wrapped}</mark>` : `<mark>${wrapped}</mark>`;
      } else if (props.shdFill) {
        wrapped = `<span style="background-color:${props.shdFill}">${wrapped}</span>`;
      }
      const inlineStyles = [];
      if (props.color && props.color.toLowerCase() !== '#000000') inlineStyles.push(`color:${props.color}`);
      if (!options.suppressInlineSize && props.sz > 0 && Math.abs(props.sz - defaultSz) >= 2) {
        const pt = Math.max(8, Math.min(48, Math.round(props.sz / 2)));
        inlineStyles.push(`font-size:${pt}pt`);
      }
      if (inlineStyles.length) {
        wrapped = `<span style="${inlineStyles.join(';')}">${wrapped}</span>`;
      }
      return wrapped;
    };

    const renderParagraphInline = async (pEl, baseRPrList, activeRels = relsMap) => {
      const stats = { textLen: 0, plainText: '', allBold: true, minSz: 0, hasMedia: false, hasInlineMarkup: false };
      let inner = '';
      let fieldHref = '';
      let inFieldResult = false;
      let fieldHtml = '';

      const walkInlineNodes = async (nodeEl) => {
        for (const ch of nodeEl.children) {
          const ln = ch.localName;
          if (ln === 'del') continue; // ignore deleted track-change text
          if (ln === 'r') {
            const fldChar = firstDirectChild(ch, 'fldChar');
            const instr = firstDirectChild(ch, 'instrText');
            if (fldChar) {
              const fType = getWAttr(fldChar, 'fldCharType');
              if (fType === 'begin') { fieldHref = ''; inFieldResult = false; fieldHtml = ''; }
              else if (fType === 'separate') { inFieldResult = true; }
              else if (fType === 'end') {
                if (fieldHref && fieldHtml) {
                  inner += `<a href="${escXml(fieldHref)}"${fieldHref.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${fieldHtml}</a>`;
                } else if (fieldHtml) {
                  inner += fieldHtml;
                }
                fieldHref = ''; inFieldResult = false; fieldHtml = '';
              }
              continue;
            }
            if (instr && /HYPERLINK\s+/i.test(instr.textContent || '')) {
              const hm = (instr.textContent || '').match(/HYPERLINK\s+(?:\\l\s+)?"([^"]+)"/i);
              if (hm) fieldHref = hm[1].trim();
              continue;
            }
            const rendered = await renderRun(ch, baseRPrList, stats, activeRels);
            if (inFieldResult && fieldHref) fieldHtml += rendered;
            else inner += rendered;
          } else if (ln === 'hyperlink') {
            const rId = ch.getAttribute('r:id') || '';
            const anchor = getWAttr(ch, 'anchor');
            let href = '';
            if (rId && activeRels.has(rId)) href = activeRels.get(rId).target;
            else if (rId && relsMap.has(rId)) href = relsMap.get(rId).target;
            else if (anchor) href = `#${anchor}`;
            let linkHtml = '';
            for (const hr of directChildren(ch, 'r')) {
              linkHtml += await renderRun(hr, baseRPrList, stats, activeRels);
            }
            if (linkHtml) {
              inner += href && /^(https?:\/\/|mailto:|#)/i.test(href)
                ? `<a href="${escXml(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${linkHtml}</a>`
                : linkHtml;
            }
          } else if (ln === 'ins' || ln === 'smartTag' || ln === 'sdtContent') {
            await walkInlineNodes(ch);
          } else if (ln === 'sdt') {
            const sdtContent = firstDirectChild(ch, 'sdtContent');
            if (sdtContent) await walkInlineNodes(sdtContent);
          }
        }
      };

      await walkInlineNodes(pEl);
      stats.plainText = stats.plainText.trim();
      return { inner: inner.trim(), stats };
    };

    const convertParagraph = async (pEl, options = {}) => {
      const pPr = firstDirectChild(pEl, 'pPr');
      const pStyleId = getWAttr(firstDirectChild(pPr, 'pStyle'), 'val');
      const styleMeta = resolveStyleMeta(pStyleId, stylesData);
      const pRPr = firstDirectChild(pPr, 'rPr');
      const combinedRPr = pRPr ? [...styleMeta.rPrList, pRPr] : styleMeta.rPrList;
      const jc = getWAttr(firstDirectChild(pPr, 'jc'), 'val') || styleMeta.jc;
      const pBdr = firstDirectChild(pPr, 'pBdr');
      const hasSectPr = !!firstDirectChild(pPr, 'sectPr');
      const numPr = firstDirectChild(pPr, 'numPr');
      const numId = getWAttr(firstDirectChild(numPr, 'numId'), 'val') || styleMeta.numId;
      const ilvl = numPr && firstDirectChild(numPr, 'ilvl')
        ? Number(getWAttr(firstDirectChild(numPr, 'ilvl'), 'val'))
        : styleMeta.ilvl;

      const { inner, stats } = await renderParagraphInline(pEl, combinedRPr);

      if (!inner && (firstDirectChild(pBdr, 'bottom') || hasSectPr)) {
        return { type: 'hr', html: '<hr>' };
      }
      if (!inner) return null;

      // Standalone image paragraph -> <figure>
      if (stats.hasMedia && !stats.plainText && /^(?:<a\b[^>]*>)?<img\b[^>]*>(?:<\/a>)?$/i.test(inner)) {
        return { type: 'figure', imgHtml: inner, html: `<figure class="my-5 text-center">${inner}</figure>` };
      }

      const styleLabel = [pStyleId, ...styleMeta.names].join(' ').toLowerCase();
      const alignMap = { center: 'center', right: 'right', both: 'justify', justify: 'justify' };
      const alignCss = alignMap[jc?.toLowerCase()] ? ` style="text-align:${alignMap[jc.toLowerCase()]}"` : '';

      // Caption detection (Style = Caption or explicit Figure/Table caption prefix)
      const isCaption = !options.inTable && (
        /\bcaption\b/.test(styleLabel) ||
        /^(?:Figure|Fig\.?|Table|Tbl\.?|ပုံ|ဇယား)\s*[\(（]?[\d\u1040-\u1049]+[\)）]?\s*[:.\-—–]/.test(stats.plainText)
      );
      if (isCaption && stats.plainText.length <= 240) {
        return { type: 'caption', text: inner, plainText: stats.plainText, html: `<p class="text-xs text-muted text-center italic">${inner}</p>` };
      }

      // List item
      if (numId && numId !== '0' && !options.inTable) {
        const listMeta = numbering.getListMeta(numId, ilvl);
        if (listMeta) {
          const lsAttr = listMeta.listStyle ? ` data-list-style="${listMeta.listStyle}"` : '';
          return { type: 'list', listTag: listMeta.tag, listStyle: listMeta.listStyle, ilvl: Math.max(0, ilvl || 0), html: `<li${alignCss}${lsAttr}>${inner}</li>` };
        }
      }

      // Heading
      const headingLevel = options.inTable ? 0 : detectHeadingLevel(pStyleId, styleMeta, pPr, stats, defaultSz);
      if (headingLevel >= 1 && headingLevel <= 6) {
        const isTitleStyle = /\btitle\b/i.test(styleLabel) && !/\bsubtitle\b/i.test(styleLabel);
        return { type: 'block', isTitleStyle, html: `<h${headingLevel}${alignCss}>${inner}</h${headingLevel}>` };
      }

      // Blockquote / Callout
      const indEl = firstDirectChild(pPr, 'ind');
      const leftInd = Number(getWAttr(indEl, 'left') || getWAttr(indEl, 'start') || 0);
      if (!options.inTable && (/quote|blockquote|callout/.test(styleLabel) || firstDirectChild(pBdr, 'left') || styleMeta.hasLeftBorder || leftInd >= 720)) {
        return { type: 'block', html: `<blockquote${alignCss}>${inner}</blockquote>` };
      }

      // Code block
      if (!options.inTable && /code|preformatted/.test(styleLabel)) {
        return { type: 'block', html: `<pre><code>${escXml(stats.plainText)}</code></pre>` };
      }

      if (options.inTable) {
        return { type: 'cell-para', alignCss, inner, html: `<p${alignCss}>${inner}</p>` };
      }
      return { type: 'block', html: `<p${alignCss}>${inner}</p>` };
    };

    const convertTable = async (tblEl, pendingCaption = '') => {
      const trs = directChildren(tblEl, 'tr');
      if (!trs.length) return '';

      const tblPr = firstDirectChild(tblEl, 'tblPr');
      const tblLook = firstDirectChild(tblPr, 'tblLook');
      const firstRowLook = getWAttr(tblLook, 'firstRow') === '1';

      const gridRows = [];
      const activeVMerge = new Map();

      for (let rIdx = 0; rIdx < trs.length; rIdx++) {
        const tr = trs[rIdx];
        const trPr = firstDirectChild(tr, 'trPr');
        const isHeaderRow = !!firstDirectChild(trPr, 'tblHeader') || (rIdx === 0 && firstRowLook);
        const cells = [];
        let colIdx = 0;

        for (const tc of directChildren(tr, 'tc')) {
          const tcPr = firstDirectChild(tc, 'tcPr');
          const gridSpanEl = firstDirectChild(tcPr, 'gridSpan');
          const colspan = Math.max(1, Number(getWAttr(gridSpanEl, 'val') || 1));
          const vMergeEl = firstDirectChild(tcPr, 'vMerge');
          const vMergeVal = vMergeEl ? (getWAttr(vMergeEl, 'val') || 'continue').toLowerCase() : '';

          if (vMergeEl && vMergeVal !== 'restart') {
            const origin = activeVMerge.get(colIdx);
            if (origin) origin.rowspan += 1;
            colIdx += colspan;
            continue;
          }

          const cellParts = [];
          const walkTc = async (nodeEl) => {
            for (const ch of nodeEl.children) {
              if (ch.localName === 'p') {
                const pRes = await convertParagraph(ch, { inTable: true });
                if (pRes) cellParts.push(pRes);
              } else if (ch.localName === 'tbl') {
                const nested = await convertTable(ch);
                if (nested) cellParts.push({ type: 'block', html: nested });
              } else if (ch.localName === 'sdt') {
                const sc = firstDirectChild(ch, 'sdtContent');
                if (sc) await walkTc(sc);
              }
            }
          };
          await walkTc(tc);

          let cellHtml = '';
          if (cellParts.length === 1 && cellParts[0].type === 'cell-para') {
            cellHtml = cellParts[0].inner;
          } else {
            cellHtml = cellParts.map(x => x.html).join('');
          }

          const shd = firstDirectChild(tcPr, 'shd');
          const fill = getWAttr(shd, 'fill');
          const vAlignEl = firstDirectChild(tcPr, 'vAlign');
          const vAlignVal = getWAttr(vAlignEl, 'val').toLowerCase();
          const cellAlign = cellParts.length === 1 && cellParts[0].alignCss ? cellParts[0].alignCss : '';
          const bgStyle = fill && /^[0-9a-f]{6}$/i.test(fill) && !/^(ffffff|auto)$/i.test(fill)
            ? `background-color:#${fill};`
            : '';
          const vStyle = (vAlignVal === 'center' || vAlignVal === 'bottom' || vAlignVal === 'top')
            ? `vertical-align:${vAlignVal === 'center' ? 'middle' : vAlignVal};`
            : '';

          const cellObj = {
            tag: isHeaderRow ? 'th' : 'td',
            colspan,
            rowspan: 1,
            cellAlign,
            inlineStyle: `${bgStyle}${vStyle}`,
            html: cellHtml || '&nbsp;'
          };
          cells.push(cellObj);

          if (vMergeEl && vMergeVal === 'restart') activeVMerge.set(colIdx, cellObj);
          else activeVMerge.delete(colIdx);
          colIdx += colspan;
        }
        gridRows.push({ isHeaderRow, cells });
      }

      const renderRow = (row) => {
        const tds = row.cells.map(c => {
          const attrs = [];
          if (c.tag === 'th') attrs.push('scope="col"');
          if (c.colspan > 1) attrs.push(`colspan="${c.colspan}"`);
          if (c.rowspan > 1) attrs.push(`rowspan="${c.rowspan}"`);
          const alignVal = c.cellAlign ? c.cellAlign.replace(/^ style="|"$|text-align:/g, '') : '';
          const combinedStyle = `${c.inlineStyle}${alignVal ? `text-align:${alignVal};` : ''}`;
          if (combinedStyle) attrs.push(`style="${combinedStyle}"`);
          return `<${c.tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>${c.html}</${c.tag}>`;
        }).join('');
        return `<tr>${tds}</tr>`;
      };

      const headRows = gridRows.filter(r => r.isHeaderRow);
      const bodyRows = gridRows.filter(r => !r.isHeaderRow);
      let html = '<table>';
      if (pendingCaption) html += `<caption>${pendingCaption}</caption>`;
      if (headRows.length) html += `<thead>${headRows.map(renderRow).join('')}</thead>`;
      if (bodyRows.length) html += `<tbody>${bodyRows.map(renderRow).join('')}</tbody>`;
      html += '</table>';
      return html;
    };

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const body = doc.getElementsByTagNameNS('*', 'body')[0];
    if (!body) return { html: '<p></p>', meta: { chapters: [], keywords: [], references: [] } };

    const rawItems = [];
    const walkContainer = async (container) => {
      for (const ch of container.children) {
        const ln = ch.localName;
        if (ln === 'p') {
          const p = await convertParagraph(ch);
          if (p) rawItems.push(p);
        } else if (ln === 'tbl') {
          const tblHtml = await convertTable(ch);
          if (tblHtml) rawItems.push({ type: 'table', html: tblHtml });
        } else if (ln === 'sdt') {
          const sdtContent = firstDirectChild(ch, 'sdtContent');
          if (sdtContent) await walkContainer(sdtContent);
        }
      }
    };
    await walkContainer(body);

    // Pair Captions with adjacent Figures or Tables
    const pairedItems = [];
    for (let i = 0; i < rawItems.length; i++) {
      const cur = rawItems[i];
      const next = rawItems[i + 1];
      if (cur.type === 'figure' && next && next.type === 'caption') {
        pairedItems.push({
          type: 'block',
          html: `<figure class="my-5 text-center">${cur.imgHtml}<figcaption class="text-xs text-muted mt-2">${next.text}</figcaption></figure>`
        });
        i++;
      } else if (cur.type === 'caption' && next && next.type === 'figure') {
        pairedItems.push({
          type: 'block',
          html: `<figure class="my-5 text-center">${next.imgHtml}<figcaption class="text-xs text-muted mt-2">${cur.text}</figcaption></figure>`
        });
        i++;
      } else if (cur.type === 'caption' && next && next.type === 'table') {
        pairedItems.push({
          type: 'block',
          html: next.html.replace('<table>', `<table><caption>${cur.text}</caption>`)
        });
        i++;
      } else if (cur.type === 'table' && next && next.type === 'caption') {
        pairedItems.push({
          type: 'block',
          html: cur.html.replace('<table>', `<table><caption>${next.text}</caption>`)
        });
        i++;
      } else {
        pairedItems.push(cur);
      }
    }

    const meta = extractStructuredMetadata(pairedItems, coreProps);
    const items = meta.bodyItems;

    // Group consecutive list items into <ul>/<ol>
    const outBlocks = [];
    let listStack = [];
    const closeLists = (targetDepth = 0) => {
      while (listStack.length > targetDepth) {
        const top = listStack.pop();
        outBlocks.push(`</${top.tag}>`);
      }
    };

    for (const item of items) {
      if (item.type !== 'list') {
        closeLists(0);
        outBlocks.push(item.html);
        continue;
      }
      const depth = item.ilvl + 1;
      if (listStack.length === 0) {
        outBlocks.push(`<${item.listTag}>`);
        listStack.push({ tag: item.listTag, ilvl: item.ilvl });
      } else if (depth > listStack.length) {
        while (listStack.length < depth) {
          outBlocks.push(`<${item.listTag}>`);
          listStack.push({ tag: item.listTag, ilvl: listStack.length });
        }
      } else if (depth < listStack.length) {
        closeLists(depth);
      }
      const top = listStack[listStack.length - 1];
      if (top && top.tag !== item.listTag) {
        outBlocks.push(`</${top.tag}><${item.listTag}>`);
        top.tag = item.listTag;
      }
      outBlocks.push(item.html);
    }
    closeLists(0);

    // Append footnotes & endnotes if present (preserving links & back-references)
    if (collectedNotes.length) {
      const noteItems = [];
      for (const n of collectedNotes) {
        const noteRels = n.prefix === 'en' ? enRelsMap : fnRelsMap;
        const parts = [];
        for (const p of directChildren(n.el, 'p')) {
          const { inner } = await renderParagraphInline(p, [], noteRels);
          if (inner) parts.push(inner);
        }
        if (parts.length) {
          noteItems.push(`<li id="${escXml(n.key)}" data-note-type="${n.prefix}"><span class="fn-badge">${n.prefix === 'en' ? 'Endnote' : 'Note'}</span> ${parts.join(' ')} <a href="#${escXml(n.refId)}" class="fn-backref" aria-label="Return to text">↩</a></li>`);
        }
      }
      if (noteItems.length) {
        outBlocks.push(`<section class="studio-footnotes"><h4>Footnotes &amp; Endnotes</h4><ol>${noteItems.join('')}</ol></section>`);
      }
    }

    meta.footnotesCount = collectedNotes.length;
    meta.privacyFindings = window.HtetPrivacy?.inspectDocxXmlPrivacy
      ? window.HtetPrivacy.inspectDocxXmlPrivacy({ coreXml, commentsXml, docXml: xmlStr })
      : [];
    return { html: outBlocks.join('\n') || '<p></p>', meta };
  }

  /** Backward-compatible .docx -> HTML string */
  async function importDocx(file) {
    const res = await parseDocx(file);
    return res.html;
  }

  /** Export HTML -> Markdown */
  function htmlToMarkdown(title, html) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    const walk = (node) => {
      if (node.nodeType === 3) return node.textContent;
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'table') {
        const rows = Array.from(node.querySelectorAll('tr'));
        if (!rows.length) return '';
        const mdRows = rows.map(r => '| ' + Array.from(r.children).map(c => walk(c).replace(/\s+/g, ' ').trim()).join(' | ') + ' |');
        const colCount = rows[0].children.length || 1;
        const sep = '| ' + Array(colCount).fill('---').join(' | ') + ' |';
        return `\n${mdRows[0]}\n${sep}\n${mdRows.slice(1).join('\n')}\n\n`;
      }
      const inner = Array.from(node.childNodes).map(walk).join('');
      if (tag === 'h1') return `\n# ${inner.trim()}\n\n`;
      if (tag === 'h2') return `\n## ${inner.trim()}\n\n`;
      if (tag === 'h3') return `\n### ${inner.trim()}\n\n`;
      if (tag === 'h4') return `\n#### ${inner.trim()}\n\n`;
      if (tag === 'h5') return `\n##### ${inner.trim()}\n\n`;
      if (tag === 'h6') return `\n###### ${inner.trim()}\n\n`;
      if (tag === 'p') return `${inner.trim()}\n\n`;
      if (tag === 'br') return '\n';
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 's' || tag === 'del') return `~~${inner}~~`;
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

  /** Export -> Valid .docx (preserves headings H1-H6, tables, lists, blockquotes, inline styles) */
  function exportDocx(item, lang = 'mm') {
    const title = (lang === 'en' ? (item.title_en || item.title_mm) : (item.title_mm || item.title_en)) || 'Untitled';
    const body = (lang === 'en' ? (item.content_en || item.content_mm) : (item.content_mm || item.content_en)) || '';
    const doc = new DOMParser().parseFromString(`<div>${body}</div>`, 'text/html');
    const root = doc.body.firstChild;

    const renderRunsXml = (node, st = {}) => {
      if (node.nodeType === 3) {
        const txt = node.textContent || '';
        if (!txt) return '';
        const rPr = [
          st.b ? '<w:b/>' : '',
          st.i ? '<w:i/>' : '',
          st.u ? '<w:u w:val="single"/>' : '',
          st.s ? '<w:strike/>' : '',
          st.sz ? `<w:sz w:val="${st.sz}"/>` : ''
        ].filter(Boolean).join('');
        return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escXml(txt)}</w:t></w:r>`;
      }
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') return '<w:r><w:br/></w:r>';
      const next = { ...st };
      if (tag === 'strong' || tag === 'b') next.b = true;
      if (tag === 'em' || tag === 'i') next.i = true;
      if (tag === 'u') next.u = true;
      if (tag === 's' || tag === 'del') next.s = true;
      return Array.from(node.childNodes).map(c => renderRunsXml(c, next)).join('');
    };

    const headSz = { h1: 36, h2: 30, h3: 26, h4: 24, h5: 22, h6: 20 };
    const headStyle = { h1: 'Heading1', h2: 'Heading2', h3: 'Heading3', h4: 'Heading4', h5: 'Heading5', h6: 'Heading6' };
    const blocksXml = [
      `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="40"/></w:rPr><w:t>${escXml(title)}</w:t></w:r></w:p>`
    ];

    const emitNode = (el) => {
      if (el.nodeType !== 1) return;
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const runs = renderRunsXml(el, { b: true, sz: headSz[tag] });
        if (runs) blocksXml.push(`<w:p><w:pPr><w:pStyle w:val="${headStyle[tag]}"/></w:pPr>${runs}</w:p>`);
      } else if (tag === 'p' || tag === 'blockquote') {
        const runs = renderRunsXml(el);
        if (runs) blocksXml.push(`<w:p>${tag === 'blockquote' ? '<w:pPr><w:pStyle w:val="Quote"/><w:ind w:left="720"/></w:pPr>' : ''}${runs}</w:p>`);
      } else if (tag === 'ul' || tag === 'ol') {
        Array.from(el.children).forEach((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
          const runs = renderRunsXml(li);
          if (runs) blocksXml.push(`<w:p><w:pPr><w:ind w:left="720"/></w:pPr><w:r><w:t xml:space="preserve">${escXml(prefix)}</w:t></w:r>${runs}</w:p>`);
        });
      } else if (tag === 'table') {
        const trs = Array.from(el.querySelectorAll('tr')).map(tr => {
          const tcs = Array.from(tr.children).map(cell => {
            const isTh = cell.tagName.toLowerCase() === 'th';
            const runs = renderRunsXml(cell, isTh ? { b: true } : {}) || '<w:r><w:t></w:t></w:r>';
            return `<w:tc><w:p>${runs}</w:p></w:tc>`;
          }).join('');
          return `<w:tr>${tcs}</w:tr>`;
        }).join('');
        if (trs) {
          blocksXml.push(`<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:left w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:right w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/></w:tblBorders></w:tblPr>${trs}</w:tbl>`);
        }
      } else if (tag === 'div' || tag === 'section' || tag === 'article') {
        Array.from(el.children).forEach(emitNode);
      }
    };

    Array.from(root.children).forEach(emitNode);
    if (blocksXml.length === 1 && body.trim()) {
      blocksXml.push(`<w:p><w:r><w:t xml:space="preserve">${escXml(doc.body.textContent || '')}</w:t></w:r></w:p>`);
    }
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocksXml.join('')}<w:sectPr/></w:body></w:document>`;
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
    parseDocx,
    importDocx,
    htmlToMarkdown,
    exportDocx,
    exportEpub,
    exportPrintPdf,
    downloadBlob
  };
})(window);
