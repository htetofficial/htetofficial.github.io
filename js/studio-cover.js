/**
 * Htet Studio — Canva-Style Visual Cover & Graphic Design Studio (CSP-safe external module)
 * Builds Article Covers, Social Posts, Book Covers & Quote Cards using interactive HTML5 Canvas layers,
 * drag & resize handles, editorial templates, gradients/photos, Hanko Seal, and 1-click R2 Cover attach.
 */
(function (global) {
  'use strict';

  const PRESETS = {
    cover: { label: 'Article Cover (16:9)', w: 1600, h: 900 },
    og: { label: 'Social Link OG (1200×630)', w: 1200, h: 630 },
    square: { label: 'Instagram / Square (1:1)', w: 1080, h: 1080 },
    story: { label: 'Story / Reels (9:16)', w: 1080, h: 1920 },
    book: { label: 'Book / Monograph (3:4)', w: 1200, h: 1600 },
    banner: { label: 'Header Banner (3:1)', w: 1500, h: 500 }
  };

  const TEMPLATES = [
    {
      id: 'wabisabi-vermilion',
      name: 'Wabi-Sabi Vermilion',
      bgMode: 'gradient',
      bgColorA: '#FAF8F5',
      bgColorB: '#EDE4D8',
      bgAngle: 135,
      layers: (ctx) => [
        { id: uid(), type: 'rect', x: 70, y: 70, w: ctx.w - 140, h: ctx.h - 140, fill: '#FFFFFF', opacity: 0.72, radius: 28, shadow: true, stroke: '#D8CEC0', strokeWidth: 2 },
        { id: uid(), type: 'rect', x: 118, y: 120, w: 10, h: 96, fill: '#B83A2D', opacity: 1, radius: 5 },
        { id: uid(), type: 'badge', x: 150, y: 128, w: 380, h: 46, text: ctx.category, fill: '#B83A2D', color: '#FFFFFF', fontSize: 22, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true },
        { id: uid(), type: 'text', x: 150, y: 225, w: ctx.w - 300, h: 260, text: ctx.title, color: '#1F1D1B', fontSize: ctx.h > 1000 ? 64 : 56, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.38, shadow: false },
        { id: uid(), type: 'text', x: 150, y: ctx.h - 270, w: ctx.w - 420, h: 110, text: ctx.subtitle, color: '#635B52', fontSize: 28, fontFamily: 'Plus Jakarta Sans', bold: false, align: 'left', lineHeight: 1.45 },
        { id: uid(), type: 'rect', x: 150, y: ctx.h - 148, w: ctx.w - 300, h: 2, fill: '#D5CBBF', opacity: 0.9, radius: 1 },
        { id: uid(), type: 'text', x: 150, y: ctx.h - 125, w: 680, h: 52, text: `ထက် (Htet) · htet.uk · ${ctx.date}`, color: '#B83A2D', fontSize: 24, fontFamily: 'Plus Jakarta Sans', bold: true, align: 'left', lineHeight: 1.3 },
        { id: uid(), type: 'seal', x: ctx.w - 220, y: ctx.h - 210, w: 110, h: 110, opacity: 0.92 }
      ]
    },
    {
      id: 'midnight-gold',
      name: 'Midnight Scholar',
      bgMode: 'gradient',
      bgColorA: '#0F172A',
      bgColorB: '#1E1B2E',
      bgAngle: 145,
      layers: (ctx) => [
        { id: uid(), type: 'circle', x: ctx.w - 360, y: -120, w: 480, h: 480, fill: '#F59E0B', opacity: 0.14 },
        { id: uid(), type: 'circle', x: -120, y: ctx.h - 320, w: 420, h: 420, fill: '#B83A2D', opacity: 0.18 },
        { id: uid(), type: 'rect', x: 64, y: 64, w: ctx.w - 128, h: ctx.h - 128, fill: 'transparent', opacity: 1, radius: 24, stroke: '#F59E0B', strokeWidth: 2 },
        { id: uid(), type: 'badge', x: 116, y: 118, w: 390, h: 48, text: ctx.category, fill: '#F59E0B', color: '#0F172A', fontSize: 22, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true },
        { id: uid(), type: 'text', x: 116, y: 215, w: ctx.w - 232, h: 300, text: ctx.title, color: '#F8FAFC', fontSize: 58, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.38, shadow: true },
        { id: uid(), type: 'text', x: 116, y: ctx.h - 250, w: ctx.w - 380, h: 100, text: ctx.subtitle, color: '#CBD5E1', fontSize: 27, fontFamily: 'Playfair Display', bold: false, align: 'left', lineHeight: 1.45 },
        { id: uid(), type: 'text', x: 116, y: ctx.h - 126, w: 720, h: 48, text: `HTET OFFICIAL · EDITORIAL ARCHIVE · ${ctx.date}`, color: '#FBBF24', fontSize: 21, fontFamily: 'ui-monospace', bold: true, align: 'left', lineHeight: 1.3 },
        { id: uid(), type: 'seal', x: ctx.w - 220, y: ctx.h - 210, w: 105, h: 105, opacity: 0.9 }
      ]
    },
    {
      id: 'rose-liquid-glass',
      name: 'Rose Liquid Glass',
      bgMode: 'gradient',
      bgColorA: '#FFE4EC',
      bgColorB: '#FCE7F3',
      bgAngle: 120,
      layers: (ctx) => [
        { id: uid(), type: 'circle', x: ctx.w - 420, y: 60, w: 380, h: 380, fill: '#F43F5E', opacity: 0.22 },
        { id: uid(), type: 'circle', x: 80, y: ctx.h - 360, w: 340, h: 340, fill: '#EC4899', opacity: 0.18 },
        { id: uid(), type: 'rect', x: 90, y: 88, w: ctx.w - 180, h: ctx.h - 176, fill: '#FFFFFF', opacity: 0.68, radius: 36, shadow: true, stroke: '#FDA4AF', strokeWidth: 2 },
        { id: uid(), type: 'badge', x: 140, y: 140, w: 400, h: 48, text: `✦ ${ctx.category}`, fill: '#BE185D', color: '#FFFFFF', fontSize: 22, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true },
        { id: uid(), type: 'text', x: 140, y: 230, w: ctx.w - 280, h: 280, text: ctx.title, color: '#4C0519', fontSize: 54, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.4 },
        { id: uid(), type: 'text', x: 140, y: ctx.h - 260, w: ctx.w - 380, h: 95, text: ctx.subtitle, color: '#881337', fontSize: 26, fontFamily: 'Plus Jakarta Sans', bold: false, align: 'left', lineHeight: 1.4 },
        { id: uid(), type: 'text', x: 140, y: ctx.h - 140, w: 680, h: 48, text: `By ထက် (Htet) · htet.uk`, color: '#BE185D', fontSize: 24, fontFamily: 'Playfair Display', bold: true, align: 'left', lineHeight: 1.3 },
        { id: uid(), type: 'seal', x: ctx.w - 235, y: ctx.h - 220, w: 98, h: 98, opacity: 0.88 }
      ]
    },
    {
      id: 'crimson-manifesto',
      name: 'Crimson Manifesto',
      bgMode: 'gradient',
      bgColorA: '#7F1D1D',
      bgColorB: '#450A0A',
      bgAngle: 135,
      layers: (ctx) => [
        { id: uid(), type: 'rect', x: 84, y: 110, w: 140, h: 10, fill: '#FCA5A5', opacity: 0.9, radius: 5 },
        { id: uid(), type: 'badge', x: 84, y: 145, w: 410, h: 46, text: ctx.category.toUpperCase(), fill: '#FEF2F2', color: '#7F1D1D', fontSize: 21, fontFamily: 'ui-monospace', radius: 10, bold: true },
        { id: uid(), type: 'text', x: 84, y: 230, w: ctx.w - 168, h: 310, text: ctx.title, color: '#FFFFFF', fontSize: 60, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.36, shadow: true },
        { id: uid(), type: 'text', x: 84, y: ctx.h - 245, w: ctx.w - 340, h: 105, text: ctx.subtitle, color: '#FECACA', fontSize: 27, fontFamily: 'Plus Jakarta Sans', bold: false, align: 'left', lineHeight: 1.45 },
        { id: uid(), type: 'text', x: 84, y: ctx.h - 110, w: 720, h: 48, text: `HTET MYAT EKRI · ${ctx.date}`, color: '#FCA5A5', fontSize: 22, fontFamily: 'ui-monospace', bold: true, align: 'left', lineHeight: 1.3 },
        { id: uid(), type: 'seal', x: ctx.w - 205, y: ctx.h - 200, w: 105, h: 105, opacity: 0.95 }
      ]
    },
    {
      id: 'emerald-research',
      name: 'Emerald Botanical',
      bgMode: 'gradient',
      bgColorA: '#064E3B',
      bgColorB: '#022C22',
      bgAngle: 160,
      layers: (ctx) => [
        { id: uid(), type: 'circle', x: ctx.w - 320, y: ctx.h - 320, w: 420, h: 420, fill: '#10B981', opacity: 0.16 },
        { id: uid(), type: 'rect', x: 76, y: 76, w: ctx.w - 152, h: ctx.h - 152, fill: '#FFFFFF', opacity: 0.06, radius: 28, stroke: '#6EE7B7', strokeWidth: 2 },
        { id: uid(), type: 'badge', x: 120, y: 128, w: 380, h: 46, text: ctx.category, fill: '#A7F3D0', color: '#022C22', fontSize: 22, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true },
        { id: uid(), type: 'text', x: 120, y: 220, w: ctx.w - 240, h: 300, text: ctx.title, color: '#ECFDF5', fontSize: 56, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.4 },
        { id: uid(), type: 'text', x: 120, y: ctx.h - 240, w: ctx.w - 360, h: 100, text: ctx.subtitle, color: '#A7F3D0', fontSize: 26, fontFamily: 'Plus Jakarta Sans', bold: false, align: 'left', lineHeight: 1.45 },
        { id: uid(), type: 'text', x: 120, y: ctx.h - 122, w: 680, h: 48, text: `htet.uk · Independent Research · ${ctx.date}`, color: '#6EE7B7', fontSize: 22, fontFamily: 'ui-monospace', bold: true, align: 'left', lineHeight: 1.3 }
      ]
    },
    {
      id: 'editorial-centered',
      name: 'Minimalist Center Quote',
      bgMode: 'solid',
      bgColorA: '#F5EFE6',
      bgColorB: '#F5EFE6',
      bgAngle: 90,
      layers: (ctx) => [
        { id: uid(), type: 'rect', x: 56, y: 56, w: ctx.w - 112, h: ctx.h - 112, fill: 'transparent', opacity: 1, radius: 18, stroke: '#B83A2D', strokeWidth: 3 },
        { id: uid(), type: 'badge', x: Math.round((ctx.w - 360) / 2), y: 120, w: 360, h: 44, text: ctx.category, fill: '#B83A2D', color: '#FFFFFF', fontSize: 20, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true },
        { id: uid(), type: 'text', x: 120, y: 220, w: ctx.w - 240, h: 310, text: ctx.title, color: '#1F1D1B', fontSize: 54, fontFamily: 'Pyidaungsu', bold: true, align: 'center', lineHeight: 1.42 },
        { id: uid(), type: 'text', x: 160, y: ctx.h - 240, w: ctx.w - 320, h: 90, text: ctx.subtitle, color: '#57534E', fontSize: 26, fontFamily: 'Playfair Display', bold: false, align: 'center', lineHeight: 1.4 },
        { id: uid(), type: 'text', x: Math.round((ctx.w - 500) / 2), y: ctx.h - 120, w: 500, h: 46, text: `ထက် (Htet) · htet.uk`, color: '#B83A2D', fontSize: 24, fontFamily: 'Plus Jakarta Sans', bold: true, align: 'center', lineHeight: 1.3 }
      ]
    }
  ];

  function uid() {
    return 'l_' + Math.random().toString(36).slice(2, 9);
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const out = [];
    for (const para of paragraphs) {
      if (!para.trim()) { out.push(''); continue; }
      const words = para.split(/(\s+)/);
      let line = '';
      for (const tok of words) {
        const cand = line + tok;
        if (ctx.measureText(cand).width > maxWidth && line.trim()) {
          out.push(line.trimEnd());
          line = tok.trimStart();
        } else {
          line = cand;
        }
      }
      if (line) out.push(line.trimEnd());
    }
    return out;
  }

  function buildController(deps) {
    const $ = (s) => document.querySelector(s);
    const canvas = $('#design-canvas');
    if (!canvas) return null;
    const ctx2d = canvas.getContext('2d');

    const dstate = {
      presetKey: 'cover',
      w: 1600,
      h: 900,
      bgMode: 'gradient',
      bgColorA: '#FAF8F5',
      bgColorB: '#EDE4D8',
      bgAngle: 135,
      bgImage: null,
      bgImageSrc: '',
      bgOverlayOpacity: 0.35,
      layers: [],
      selectedId: null,
      history: [],
      future: [],
      drag: null
    };

    const imgCache = new Map();
    function getImg(src) {
      if (!src) return null;
      if (imgCache.has(src)) return imgCache.get(src);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => render();
      im.src = src;
      imgCache.set(src, im);
      return im;
    }

    function articleMetaContext() {
      const titleMm = $('#field-title-mm')?.value?.trim();
      const titleEn = $('#field-title-en')?.value?.trim();
      const exMm = $('#field-excerpt-mm')?.value?.trim();
      const exEn = $('#field-excerpt-en')?.value?.trim();
      const cat = $('#field-cat-mm')?.value?.trim() || $('#field-cat-en')?.value?.trim() || 'Political Philosophy · Essay';
      const date = $('#field-date')?.value?.trim() || new Date().toISOString().slice(0, 10);
      return {
        w: dstate.w,
        h: dstate.h,
        title: titleMm || titleEn || 'အာဏာရှင်စနစ်နှင့် နေ့စဉ်ဘဝ နိုင်ငံရေးအမြင်',
        subtitle: (exMm || exEn || 'Feminist Political Philosophy, Social Justice & Critical Inquiry').slice(0, 140),
        category: cat,
        date
      };
    }

    function pushHistory() {
      try {
        dstate.history.push(JSON.stringify({
          presetKey: dstate.presetKey, w: dstate.w, h: dstate.h,
          bgMode: dstate.bgMode, bgColorA: dstate.bgColorA, bgColorB: dstate.bgColorB,
          bgAngle: dstate.bgAngle, bgOverlayOpacity: dstate.bgOverlayOpacity,
          layers: dstate.layers
        }));
        if (dstate.history.length > 35) dstate.history.shift();
        dstate.future = [];
      } catch {}
    }

    function applyTemplate(tplId) {
      const tpl = TEMPLATES.find(t => t.id === tplId) || TEMPLATES[0];
      pushHistory();
      dstate.bgMode = tpl.bgMode;
      dstate.bgColorA = tpl.bgColorA;
      dstate.bgColorB = tpl.bgColorB;
      dstate.bgAngle = tpl.bgAngle;
      dstate.layers = tpl.layers(articleMetaContext());
      dstate.selectedId = dstate.layers[0]?.id || null;
      syncBgInputs();
      renderLayerList();
      syncLayerInspector();
      render();
    }

    function setPreset(key) {
      const p = PRESETS[key] || PRESETS.cover;
      const oldW = dstate.w, oldH = dstate.h;
      pushHistory();
      dstate.presetKey = key;
      dstate.w = p.w;
      dstate.h = p.h;
      canvas.width = p.w;
      canvas.height = p.h;
      const sx = p.w / oldW, sy = p.h / oldH;
      dstate.layers.forEach(l => {
        l.x = Math.round(l.x * sx);
        l.y = Math.round(l.y * sy);
        l.w = Math.max(40, Math.round(l.w * sx));
        l.h = Math.max(24, Math.round(l.h * sy));
        if (l.fontSize) l.fontSize = Math.max(12, Math.round(l.fontSize * Math.min(sx, sy)));
      });
      if ($('#design-canvas-dims')) $('#design-canvas-dims').textContent = `${p.w} × ${p.h} px`;
      render();
    }

    function render(showSelection = true) {
      const w = dstate.w, h = dstate.h;
      canvas.width = w;
      canvas.height = h;
      const c = ctx2d;
      c.clearRect(0, 0, w, h);

      // 1. Background
      if (dstate.bgMode === 'gradient') {
        const rad = (dstate.bgAngle * Math.PI) / 180;
        const cx = w / 2, cy = h / 2;
        const r = Math.hypot(w, h) / 2;
        const g = c.createLinearGradient(
          cx - Math.cos(rad) * r, cy - Math.sin(rad) * r,
          cx + Math.cos(rad) * r, cy + Math.sin(rad) * r
        );
        g.addColorStop(0, dstate.bgColorA);
        g.addColorStop(1, dstate.bgColorB);
        c.fillStyle = g;
      } else {
        c.fillStyle = dstate.bgColorA;
      }
      c.fillRect(0, 0, w, h);

      if (dstate.bgImageSrc) {
        const bg = getImg(dstate.bgImageSrc);
        if (bg && bg.complete && bg.naturalWidth > 0) {
          const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
          const dw = bg.naturalWidth * scale, dh = bg.naturalHeight * scale;
          c.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
          if (dstate.bgOverlayOpacity > 0) {
            c.fillStyle = `rgba(15, 14, 13, ${dstate.bgOverlayOpacity})`;
            c.fillRect(0, 0, w, h);
          }
        }
      }

      // 2. Layers
      for (const l of dstate.layers) {
        c.save();
        c.globalAlpha = l.opacity !== undefined ? l.opacity : 1;
        if (l.shadow) {
          c.shadowColor = 'rgba(0,0,0,0.28)';
          c.shadowBlur = 24;
          c.shadowOffsetY = 8;
        }
        if (l.type === 'rect' || l.type === 'badge') {
          const rad = Math.min(l.radius || 0, l.w / 2, l.h / 2);
          c.beginPath();
          if (typeof c.roundRect === 'function') c.roundRect(l.x, l.y, l.w, l.h, rad);
          else c.rect(l.x, l.y, l.w, l.h);
          if (l.fill && l.fill !== 'transparent') {
            c.fillStyle = l.fill;
            c.fill();
          }
          if (l.stroke && l.strokeWidth) {
            c.shadowColor = 'transparent';
            c.strokeStyle = l.stroke;
            c.lineWidth = l.strokeWidth;
            c.stroke();
          }
          if (l.type === 'badge' && l.text) {
            c.shadowColor = 'transparent';
            c.fillStyle = l.color || '#FFFFFF';
            c.font = `${l.bold ? '700' : '500'} ${l.fontSize || 22}px ${l.fontFamily || 'Plus Jakarta Sans'}, Pyidaungsu, sans-serif`;
            c.textBaseline = 'middle';
            c.textAlign = 'center';
            c.fillText(l.text, l.x + l.w / 2, l.y + l.h / 2 + 1, l.w - 24);
          }
        } else if (l.type === 'circle') {
          c.beginPath();
          c.ellipse(l.x + l.w / 2, l.y + l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2);
          if (l.fill && l.fill !== 'transparent') {
            c.fillStyle = l.fill;
            c.fill();
          }
          if (l.stroke && l.strokeWidth) {
            c.strokeStyle = l.stroke;
            c.lineWidth = l.strokeWidth;
            c.stroke();
          }
        } else if (l.type === 'text') {
          const fs = l.fontSize || 42;
          const lh = fs * (l.lineHeight || 1.38);
          c.fillStyle = l.color || '#1F1D1B';
          c.font = `${l.bold ? '700' : '400'} ${fs}px ${l.fontFamily || 'Pyidaungsu'}, sans-serif`;
          c.textBaseline = 'top';
          c.textAlign = l.align || 'left';
          const lines = wrapLines(c, l.text || '', l.w);
          const anchorX = l.align === 'center' ? l.x + l.w / 2 : l.align === 'right' ? l.x + l.w : l.x;
          lines.forEach((ln, idx) => {
            const yy = l.y + idx * lh;
            if (yy + fs <= l.y + l.h + lh) c.fillText(ln, anchorX, yy);
          });
        } else if (l.type === 'seal' || l.type === 'image') {
          const src = l.type === 'seal' ? 'assets/seal-stamp.svg' : l.src;
          const im = getImg(src);
          if (im && im.complete && im.naturalWidth > 0) {
            if (l.radius) {
              c.beginPath();
              if (typeof c.roundRect === 'function') c.roundRect(l.x, l.y, l.w, l.h, l.radius);
              else c.rect(l.x, l.y, l.w, l.h);
              c.clip();
            }
            c.drawImage(im, l.x, l.y, l.w, l.h);
          }
        }
        c.restore();
      }

      // 3. Interactive Selection Box & Corner Handle (hidden during export)
      if (showSelection && dstate.selectedId) {
        const sel = dstate.layers.find(l => l.id === dstate.selectedId);
        if (sel) {
          c.save();
          c.strokeStyle = '#E11D48';
          c.lineWidth = Math.max(2, w / 550);
          c.setLineDash([8, 6]);
          c.strokeRect(sel.x, sel.y, sel.w, sel.h);
          c.setLineDash([]);
          const hs = Math.max(14, w / 75);
          c.fillStyle = '#FFFFFF';
          c.strokeStyle = '#E11D48';
          c.lineWidth = Math.max(2, w / 500);
          c.fillRect(sel.x + sel.w - hs / 2, sel.y + sel.h - hs / 2, hs, hs);
          c.strokeRect(sel.x + sel.w - hs / 2, sel.y + sel.h - hs / 2, hs, hs);
          c.restore();
        }
      }
    }

    function syncBgInputs() {
      if ($('#design-bg-mode')) $('#design-bg-mode').value = dstate.bgMode;
      if ($('#design-bg-a')) $('#design-bg-a').value = dstate.bgColorA;
      if ($('#design-bg-b')) $('#design-bg-b').value = dstate.bgColorB;
      if ($('#design-bg-angle')) $('#design-bg-angle').value = String(dstate.bgAngle);
      if ($('#design-bg-dim')) $('#design-bg-dim').value = String(Math.round(dstate.bgOverlayOpacity * 100));
    }

    function renderLayerList() {
      const box = $('#design-layers-list');
      if (!box) return;
      if (!dstate.layers.length) {
        box.innerHTML = '<p class="text-[11px] text-muted italic">No layers yet. Add elements or pick a template.</p>';
        return;
      }
      box.innerHTML = [...dstate.layers].reverse().map(l => {
        const on = l.id === dstate.selectedId;
        const lbl = l.text ? l.text.slice(0, 26) : (l.type === 'seal' ? 'Htet Hanko Seal' : l.type.toUpperCase());
        return `
          <button type="button" data-pick-layer="${l.id}" class="w-full text-left px-2.5 py-1.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 cursor-pointer ${on ? 'bg-vermilion/10 border-vermilion/50 text-vermilion font-bold' : 'bg-cream border-hairline text-charcoal hover:border-vermilion/30'}">
            <span class="truncate">${escapeTxt(lbl)}</span>
            <span class="text-[9px] font-mono uppercase opacity-70">${l.type}</span>
          </button>`;
      }).join('');
      box.querySelectorAll('[data-pick-layer]').forEach(b => {
        b.addEventListener('click', () => {
          dstate.selectedId = b.getAttribute('data-pick-layer');
          renderLayerList();
          syncLayerInspector();
          render();
        });
      });
    }

    function escapeTxt(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function syncLayerInspector() {
      const sel = dstate.layers.find(l => l.id === dstate.selectedId);
      const wrap = $('#design-layer-inspector');
      const none = $('#design-no-layer-hint');
      if (!wrap || !none) return;
      wrap.classList.toggle('hidden', !sel);
      none.classList.toggle('hidden', !!sel);
      if (!sel) return;
      const hasText = sel.type === 'text' || sel.type === 'badge';
      $('#design-text-fields')?.classList.toggle('hidden', !hasText);
      if ($('#dl-text')) $('#dl-text').value = sel.text || '';
      if ($('#dl-font')) $('#dl-font').value = sel.fontFamily || 'Pyidaungsu';
      if ($('#dl-fontsize')) $('#dl-fontsize').value = String(sel.fontSize || 42);
      if ($('#dl-color')) $('#dl-color').value = (sel.type === 'text' || sel.type === 'badge') ? (sel.color || '#1F1D1B') : (sel.fill && sel.fill.startsWith('#') ? sel.fill : '#B83A2D');
      if ($('#dl-fill')) $('#dl-fill').value = sel.fill && sel.fill.startsWith('#') ? sel.fill : '#FFFFFF';
      if ($('#dl-opacity')) $('#dl-opacity').value = String(Math.round((sel.opacity !== undefined ? sel.opacity : 1) * 100));
      if ($('#dl-radius')) $('#dl-radius').value = String(sel.radius || 0);
      if ($('#dl-bold')) $('#dl-bold').checked = !!sel.bold;
      if ($('#dl-shadow')) $('#dl-shadow').checked = !!sel.shadow;
    }

    function addLayer(layer) {
      pushHistory();
      dstate.layers.push(layer);
      dstate.selectedId = layer.id;
      renderLayerList();
      syncLayerInspector();
      render();
    }

    function pointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * dstate.w,
        y: ((e.clientY - rect.top) / rect.height) * dstate.h
      };
    }

    canvas.addEventListener('pointerdown', (e) => {
      const p = pointerPos(e);
      const sel = dstate.layers.find(l => l.id === dstate.selectedId);
      const hs = Math.max(26, dstate.w / 45);
      if (sel && p.x >= sel.x + sel.w - hs && p.x <= sel.x + sel.w + hs && p.y >= sel.y + sel.h - hs && p.y <= sel.y + sel.h + hs) {
        pushHistory();
        dstate.drag = { mode: 'resize', layer: sel, startX: p.x, startY: p.y, origW: sel.w, origH: sel.h };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      for (let i = dstate.layers.length - 1; i >= 0; i--) {
        const l = dstate.layers[i];
        if (p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + l.h) {
          pushHistory();
          dstate.selectedId = l.id;
          dstate.drag = { mode: 'move', layer: l, startX: p.x, startY: p.y, origX: l.x, origY: l.y };
          canvas.setPointerCapture(e.pointerId);
          renderLayerList();
          syncLayerInspector();
          render();
          return;
        }
      }
      dstate.selectedId = null;
      renderLayerList();
      syncLayerInspector();
      render();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!dstate.drag) return;
      const p = pointerPos(e);
      const dx = p.x - dstate.drag.startX;
      const dy = p.y - dstate.drag.startY;
      const l = dstate.drag.layer;
      if (dstate.drag.mode === 'move') {
        let nx = Math.round(dstate.drag.origX + dx);
        let ny = Math.round(dstate.drag.origY + dy);
        if (Math.abs((nx + l.w / 2) - dstate.w / 2) < 18) nx = Math.round(dstate.w / 2 - l.w / 2);
        if (Math.abs((ny + l.h / 2) - dstate.h / 2) < 18) ny = Math.round(dstate.h / 2 - l.h / 2);
        l.x = nx;
        l.y = ny;
      } else {
        l.w = Math.max(40, Math.round(dstate.drag.origW + dx));
        l.h = Math.max(24, Math.round(dstate.drag.origH + dy));
      }
      render();
    });

    canvas.addEventListener('pointerup', () => { dstate.drag = null; });

    // Toolbar & Control Wiring
    const tplGrid = $('#design-template-list');
    if (tplGrid) {
      tplGrid.innerHTML = TEMPLATES.map(t => `
        <button type="button" data-tpl-id="${t.id}" class="p-2 rounded-xl border border-hairline bg-cream hover:border-vermilion/60 text-left text-[11px] font-semibold text-charcoal transition-all cursor-pointer flex items-center gap-2">
          <span class="w-6 h-6 rounded-lg shrink-0 border border-black/10" style="background:linear-gradient(135deg,${t.bgColorA},${t.bgColorB})"></span>
          <span class="truncate">${t.name}</span>
        </button>`).join('');
      tplGrid.querySelectorAll('[data-tpl-id]').forEach(b => {
        b.addEventListener('click', () => applyTemplate(b.getAttribute('data-tpl-id')));
      });
    }

    $('#design-preset-select')?.addEventListener('change', (e) => setPreset(e.target.value));
    $('#design-sync-article-btn')?.addEventListener('click', () => applyTemplate('wabisabi-vermilion'));
    $('#design-undo-btn')?.addEventListener('click', () => {
      if (!dstate.history.length) return;
      dstate.future.push(JSON.stringify({ presetKey: dstate.presetKey, w: dstate.w, h: dstate.h, bgMode: dstate.bgMode, bgColorA: dstate.bgColorA, bgColorB: dstate.bgColorB, bgAngle: dstate.bgAngle, bgOverlayOpacity: dstate.bgOverlayOpacity, layers: dstate.layers }));
      const prev = JSON.parse(dstate.history.pop());
      Object.assign(dstate, prev);
      syncBgInputs(); renderLayerList(); syncLayerInspector(); render();
    });

    $('#design-bg-mode')?.addEventListener('change', (e) => { dstate.bgMode = e.target.value; render(); });
    $('#design-bg-a')?.addEventListener('input', (e) => { dstate.bgColorA = e.target.value; render(); });
    $('#design-bg-b')?.addEventListener('input', (e) => { dstate.bgColorB = e.target.value; render(); });
    $('#design-bg-angle')?.addEventListener('input', (e) => { dstate.bgAngle = Number(e.target.value); render(); });
    $('#design-bg-dim')?.addEventListener('input', (e) => { dstate.bgOverlayOpacity = Number(e.target.value) / 100; render(); });
    $('#design-bg-photo-input')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { dstate.bgImageSrc = String(r.result || ''); render(); };
      r.readAsDataURL(f);
      e.target.value = '';
    });
    $('#design-bg-clear-photo')?.addEventListener('click', () => { dstate.bgImageSrc = ''; render(); });

    // Add Element Buttons
    $('#design-add-heading')?.addEventListener('click', () => addLayer({ id: uid(), type: 'text', x: 140, y: 200, w: dstate.w - 280, h: 160, text: 'ခေါင်းစဉ်အသစ် ရေးပါ', color: '#1F1D1B', fontSize: 54, fontFamily: 'Pyidaungsu', bold: true, align: 'left', lineHeight: 1.38 }));
    $('#design-add-badge')?.addEventListener('click', () => addLayer({ id: uid(), type: 'badge', x: 140, y: 120, w: 320, h: 48, text: 'NEW FEATURE', fill: '#B83A2D', color: '#FFFFFF', fontSize: 22, fontFamily: 'Plus Jakarta Sans', radius: 999, bold: true }));
    $('#design-add-rect')?.addEventListener('click', () => addLayer({ id: uid(), type: 'rect', x: 180, y: 180, w: 420, h: 260, fill: '#FFFFFF', opacity: 0.82, radius: 24, shadow: true }));
    $('#design-add-circle')?.addEventListener('click', () => addLayer({ id: uid(), type: 'circle', x: 220, y: 220, w: 220, h: 220, fill: '#B83A2D', opacity: 0.35 }));
    $('#design-add-seal')?.addEventListener('click', () => addLayer({ id: uid(), type: 'seal', x: dstate.w - 220, y: dstate.h - 210, w: 110, h: 110, opacity: 0.92 }));
    $('#design-add-image-input')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => addLayer({ id: uid(), type: 'image', x: 180, y: 180, w: 460, h: 320, src: String(r.result || ''), radius: 18, opacity: 1 });
      r.readAsDataURL(f);
      e.target.value = '';
    });

    // Selected Layer Inspector
    const updateSel = (fn) => {
      const l = dstate.layers.find(x => x.id === dstate.selectedId);
      if (!l) return;
      fn(l);
      render();
      renderLayerList();
    };
    $('#dl-text')?.addEventListener('input', (e) => updateSel(l => { l.text = e.target.value; }));
    $('#dl-font')?.addEventListener('change', (e) => updateSel(l => { l.fontFamily = e.target.value; }));
    $('#dl-fontsize')?.addEventListener('input', (e) => updateSel(l => { l.fontSize = Number(e.target.value); }));
    $('#dl-color')?.addEventListener('input', (e) => updateSel(l => {
      if (l.type === 'text' || l.type === 'badge') l.color = e.target.value;
      else l.fill = e.target.value;
    }));
    $('#dl-fill')?.addEventListener('input', (e) => updateSel(l => { l.fill = e.target.value; }));
    $('#dl-opacity')?.addEventListener('input', (e) => updateSel(l => { l.opacity = Number(e.target.value) / 100; }));
    $('#dl-radius')?.addEventListener('input', (e) => updateSel(l => { l.radius = Number(e.target.value); }));
    $('#dl-bold')?.addEventListener('change', (e) => updateSel(l => { l.bold = e.target.checked; }));
    $('#dl-shadow')?.addEventListener('change', (e) => updateSel(l => { l.shadow = e.target.checked; }));
    $('#dl-align-l')?.addEventListener('click', () => updateSel(l => { l.align = 'left'; }));
    $('#dl-align-c')?.addEventListener('click', () => updateSel(l => { l.align = 'center'; }));
    $('#dl-align-r')?.addEventListener('click', () => updateSel(l => { l.align = 'right'; }));
    $('#dl-dup')?.addEventListener('click', () => {
      const sel = dstate.layers.find(x => x.id === dstate.selectedId);
      if (!sel) return;
      addLayer({ ...JSON.parse(JSON.stringify(sel)), id: uid(), x: sel.x + 28, y: sel.y + 28 });
    });
    $('#dl-up')?.addEventListener('click', () => {
      const i = dstate.layers.findIndex(x => x.id === dstate.selectedId);
      if (i >= 0 && i < dstate.layers.length - 1) {
        [dstate.layers[i], dstate.layers[i + 1]] = [dstate.layers[i + 1], dstate.layers[i]];
        renderLayerList(); render();
      }
    });
    $('#dl-down')?.addEventListener('click', () => {
      const i = dstate.layers.findIndex(x => x.id === dstate.selectedId);
      if (i > 0) {
        [dstate.layers[i], dstate.layers[i - 1]] = [dstate.layers[i - 1], dstate.layers[i]];
        renderLayerList(); render();
      }
    });
    $('#dl-del')?.addEventListener('click', () => {
      pushHistory();
      dstate.layers = dstate.layers.filter(x => x.id !== dstate.selectedId);
      dstate.selectedId = dstate.layers[dstate.layers.length - 1]?.id || null;
      renderLayerList(); syncLayerInspector(); render();
    });

    function exportBlob(mime = 'image/png', quality = 0.94) {
      render(false);
      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          render(true);
          if (blob) resolve(blob);
          else reject(new Error('Canvas export failed'));
        }, mime, quality);
      });
    }

    $('#design-dl-png')?.addEventListener('click', async () => {
      const b = await exportBlob('image/png');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `htet-cover-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 15000);
      deps.toast?.('⬇️ PNG Cover downloaded ✓', 'ok');
    });

    $('#design-dl-jpg')?.addEventListener('click', async () => {
      const b = await exportBlob('image/jpeg', 0.92);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `htet-cover-${Date.now()}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 15000);
      deps.toast?.('⬇️ JPG Cover downloaded ✓', 'ok');
    });

    $('#design-attach-r2-btn')?.addEventListener('click', async () => {
      const btn = $('#design-attach-r2-btn');
      if (btn) btn.disabled = true;
      try {
        const b = await exportBlob('image/png');
        const slug = ($('#field-slug')?.value?.trim() || 'cover-design').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 36);
        const file = new File([b], `${slug}-${Date.now()}.png`, { type: 'image/png' });
        const upRes = await deps.uploadFileToR2(file, 'image', !!$('#compose-media-private')?.checked);
        const url = typeof upRes === 'string' ? upRes : (upRes?.url || '');
        if (url && $('#field-cover-url')) {
          $('#field-cover-url').value = url;
          if ($('#cover-preview-img')) $('#cover-preview-img').src = url;
          $('#cover-preview-box')?.classList.remove('hidden');
          deps.scheduleDraftSave?.();
          deps.toast?.('🎨 Cover Photo uploaded to R2 & attached to Article ✓', 'ok');
          deps.switchStudioTab?.('compose');
        }
      } catch (err) {
        deps.toast?.(`Cover Attach Failed: ${err.message}`, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    applyTemplate('wabisabi-vermilion');
    return { refreshFromArticle: () => applyTemplate('wabisabi-vermilion'), render };
  }

  global.HtetStudioCover = { buildController };
})(window);
