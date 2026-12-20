/* Paxcel — canvas tablo ızgarası: çizim, seçim, düzenleme, klavye ve fare */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const F = PX.F;
  const Fmt = PX.Fmt;

  const HW = 48;   // satır başlığı genişliği
  const HH = 24;   // sütun başlığı yüksekliği
  const REF_COLORS = ['#1a73e8', '#d93025', '#188038', '#9334e6', '#e37400', '#00838f', '#c2185b'];
  const DEFAULT_FONT = "Calibri, Carlito, 'Segoe UI', Arial, sans-serif";

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  // Dolgulu hücrede yazı rengi seçilmemişse dolguya göre okunur renk (karanlık temada açık dolgular için)
  const inkCache = new Map();
  function autoInk(bg) {
    if (!bg) return null;
    if (inkCache.has(bg)) return inkCache.get(bg);
    let r, g, b;
    const m = /^#([0-9a-f]{6})$/i.exec(bg), m2 = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(bg);
    if (m) { const n = parseInt(m[1], 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; } else if (m2) { r = +m2[1]; g = +m2[2]; b = +m2[3]; } else return null;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const ink = lum > 0.6 ? '#1f2328' : lum < 0.35 ? '#ffffff' : null;
    inkCache.set(bg, ink);
    return ink;
  }

  class Grid {
    constructor(app, host) {
      this.app = app;
      this.host = host;
      this.zoom = 1;
      this.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
      this.editing = null;
      this.clip = null;
      this.listeners = { select: [] };
      this.refHighlights = [];
      this.build();
      this.readTheme();
      this.bind();
      this.render();
    }

    get wb() { return this.app.wb; }
    get sheet() { return this.app.wb.sheet; }
    on(ev, fn) { this.listeners[ev].push(fn); }
    emit(ev, ...a) { for (const fn of this.listeners[ev]) fn(...a); }

    build() {
      const h = this.host;
      h.innerHTML = '';
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'grid-canvas';
      this.scroller = document.createElement('div');
      this.scroller.className = 'grid-scroller';
      this.spacer = document.createElement('div');
      this.spacer.className = 'grid-spacer';
      this.scroller.appendChild(this.spacer);
      this.chartLayer = document.createElement('div');
      this.chartLayer.className = 'chart-layer';
      this.spacer.appendChild(this.chartLayer);
      this.input = document.createElement('textarea');
      this.input.className = 'cell-editor';
      this.input.spellcheck = false;
      this.input.setAttribute('autocomplete', 'off');
      this.input.setAttribute('aria-label', 'Hücre düzenleyici');
      this.ac = document.createElement('div');
      this.ac.className = 'ac-popup hidden';
      this.hint = document.createElement('div');
      this.hint.className = 'arg-hint hidden';
      this.tip = document.createElement('div');
      this.tip.className = 'cell-tip hidden';
      h.append(this.canvas, this.scroller, this.input, this.ac, this.hint, this.tip);
      this.ctx = this.canvas.getContext('2d');
    }

    readTheme() {
      this.theme = {
        bg: cssVar('--grid-bg') || '#fff',
        line: cssVar('--grid-line') || '#e2e5ea',
        head: cssVar('--grid-head') || '#f5f6f8',
        headText: cssVar('--grid-head-text') || '#5f6368',
        headSel: cssVar('--grid-head-sel') || '#e3ecfd',
        headSelText: cssVar('--accent') || '#1a73e8',
        text: cssVar('--grid-text') || '#202124',
        accent: cssVar('--accent') || '#1a73e8',
        selFill: cssVar('--sel-fill') || 'rgba(26,115,232,0.08)',
        frozen: cssVar('--grid-frozen') || '#b0b6bf',
      };
      this.render();
    }

    /* ------------------------------------------------------------------ */
    /* Koordinatlar                                                        */
    /* ------------------------------------------------------------------ */
    get lsx() { return this.scroller.scrollLeft / this.zoom; }
    get lsy() { return this.scroller.scrollTop / this.zoom; }
    get vw() { return this.scroller.clientWidth / this.zoom; }
    get vh() { return this.scroller.clientHeight / this.zoom; }

    colX(c) { const L = this.sheet.layout(); return L.colX[Math.min(c, this.sheet.colCount)]; }
    rowY(r) { const L = this.sheet.layout(); return L.rowY[Math.min(r, this.sheet.rowCount)]; }

    /** Ekrandaki mantıksal x (zoomlu değil) */
    screenX(c) { const fc = this.sheet.freeze.c; return c < fc ? HW + this.colX(c) : HW + this.colX(c) - this.lsx; }
    screenY(r) { const fr = this.sheet.freeze.r; return r < fr ? HH + this.rowY(r) : HH + this.rowY(r) - this.lsy; }

    findIndex(arr, n, v) {
      let lo = 0, hi = n - 1;
      if (v < 0) return 0;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (arr[mid] <= v) lo = mid; else hi = mid - 1;
      }
      return lo;
    }
    colAtContent(x) { const L = this.sheet.layout(); return this.findIndex(L.colX, this.sheet.colCount, x); }
    rowAtContent(y) { const L = this.sheet.layout(); return this.findIndex(L.rowY, this.sheet.rowCount, y); }

    /** Mantıksal ekran noktası -> {r, c, area} */
    hitTest(x, y) {
      const sh = this.sheet;
      const fcW = this.colX(sh.freeze.c), frH = this.rowY(sh.freeze.r);
      let area = 'cell';
      if (x < HW && y < HH) return { area: 'corner' };
      let cx = x < HW + fcW ? x - HW : x - HW + this.lsx;
      let cy = y < HH + frH ? y - HH : y - HH + this.lsy;
      const c = this.colAtContent(Math.max(0, cx));
      const r = this.rowAtContent(Math.max(0, cy));
      if (y < HH) area = 'colHeader';
      else if (x < HW) area = 'rowHeader';
      return { r, c, area, cx, cy };
    }

    eventPoint(e) {
      const rect = this.host.getBoundingClientRect();
      return { x: (e.clientX - rect.left) / this.zoom, y: (e.clientY - rect.top) / this.zoom };
    }

    cellRect(r, c) {
      const m = this.sheet.mergeAt(r, c);
      if (m) { r = m.r1; c = m.c1; }
      const x = this.screenX(c), y = this.screenY(r);
      const w = m ? this.colX(m.c2 + 1) - this.colX(m.c1) : this.sheet.colWidth(c);
      const h = m ? this.rowY(m.r2 + 1) - this.rowY(m.r1) : this.sheet.rowHeight(r);
      return { x, y, w, h };
    }

    rangeRect(rg) {
      const x1 = this.screenX(rg.c1), y1 = this.screenY(rg.r1);
      const x2 = this.screenX(rg.c2) + this.sheet.colWidth(rg.c2), y2 = this.screenY(rg.r2) + this.sheet.rowHeight(rg.r2);
      return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }

    updateSpacer() {
      const sh = this.sheet;
      const L = sh.layout();
      this.spacer.style.width = (HW + L.colX[sh.colCount] + 40) * this.zoom + 'px';
      this.spacer.style.height = (HH + L.rowY[sh.rowCount] + 40) * this.zoom + 'px';
    }

    growIfNeeded() {
      const sh = this.sheet;
      const L = sh.layout();
      let grew = false;
      if (this.lsy + this.vh * 2 > L.rowY[sh.rowCount] && sh.rowCount < U.MAX_ROWS) { sh.rowCount = Math.min(U.MAX_ROWS, sh.rowCount + 300); grew = true; }
      if (this.lsx + this.vw * 2 > L.colX[sh.colCount] && sh.colCount < U.MAX_COLS) { sh.colCount = Math.min(U.MAX_COLS, sh.colCount + 20); grew = true; }
      if (grew) { sh.layoutDirty = true; this.updateSpacer(); }
    }

    /* ------------------------------------------------------------------ */
    /* Çizim                                                               */
    /* ------------------------------------------------------------------ */
    render() {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
    }

    draw() {
      const sh = this.sheet;
      if (!sh) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = this.host.clientWidth, ch = this.host.clientHeight;
      if (this.canvas.width !== Math.round(cw * dpr) || this.canvas.height !== Math.round(ch * dpr)) {
        this.canvas.width = Math.round(cw * dpr);
        this.canvas.height = Math.round(ch * dpr);
        this.canvas.style.width = cw + 'px';
        this.canvas.style.height = ch + 'px';
      }
      this.growIfNeeded();
      const ctx = this.ctx;
      const z = this.zoom;
      ctx.setTransform(dpr * z, 0, 0, dpr * z, 0, 0);
      const W = cw / z, H = ch / z;
      const T = this.theme;
      ctx.fillStyle = T.bg;
      ctx.fillRect(0, 0, W, H);

      const fr = sh.freeze.r, fc = sh.freeze.c;
      const fcW = this.colX(fc), frH = this.rowY(fr);
      const L = sh.layout();
      // görünür satır/sütun aralıkları
      const r0 = Math.max(fr, this.rowAtContent(frH + this.lsy));
      const r1 = Math.min(sh.rowCount - 1, this.rowAtContent(H - HH + this.lsy));
      const c0 = Math.max(fc, this.colAtContent(fcW + this.lsx));
      const c1 = Math.min(sh.colCount - 1, this.colAtContent(W - HW + this.lsx));
      this.visible = { r0, r1, c0, c1 };

      const quads = [
        [r0, r1, c0, c1, HW + fcW, HH + frH, W, H],
      ];
      if (fr) quads.push([0, fr - 1, c0, c1, HW + fcW, HH, W, HH + frH]);
      if (fc) quads.push([r0, r1, 0, fc - 1, HW, HH + frH, HW + fcW, H]);
      if (fr && fc) quads.push([0, fr - 1, 0, fc - 1, HW, HH, HW + fcW, HH + frH]);
      for (const q of quads) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(q[4], q[5], q[6] - q[4], q[7] - q[5]);
        ctx.clip();
        this.drawCells(q[0], q[1], q[2], q[3]);
        this.drawSelection(q);
        ctx.restore();
      }
      this.drawHeaders(W, H, r0, r1, c0, c1);
      // dondurma çizgileri
      if (fr || fc) {
        ctx.strokeStyle = T.frozen;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (fr) { ctx.moveTo(0, HH + frH); ctx.lineTo(W, HH + frH); }
        if (fc) { ctx.moveTo(HW + fcW, 0); ctx.lineTo(HW + fcW, H); }
        ctx.stroke();
      }
      void L;
      this.positionEditor();
      this.app.charts && this.app.charts.layout();
    }

    styleOf(cell) { return (cell && cell.st) || {}; }

    fontFor(st) {
      const size = ((st.fs || 11) * 4) / 3;
      return (st.i ? 'italic ' : '') + (st.b ? 'bold ' : '') + size.toFixed(1) + 'px ' + (st.ff ? "'" + st.ff + "', " : '') + DEFAULT_FONT;
    }

    drawCells(rA, rB, cA, cB) {
      const ctx = this.ctx;
      const sh = this.sheet;
      const T = this.theme;
      if (rB < rA || cB < cA) return;
      const xs = [], ys = [];
      for (let c = cA; c <= cB + 1; c++) xs.push(this.screenX(c));
      for (let r = rA; r <= rB + 1; r++) ys.push(this.screenY(r));
      const xL = xs[0], xR = xs[xs.length - 1], yT = ys[0], yB = ys[ys.length - 1];

      // 1) dolgu
      const texts = [];
      const borders = [];
      const CF = PX.CF;
      const hasCF = sh.condFormats.length > 0;
      for (let r = rA; r <= rB; r++) {
        const h = ys[r - rA + 1] - ys[r - rA];
        if (h <= 0) continue;
        for (let c = cA; c <= cB; c++) {
          const w = xs[c - cA + 1] - xs[c - cA];
          if (w <= 0) continue;
          const cell = sh.cells.get(U.key(r, c));
          const v = this.app.showFormulas && cell && cell.f !== undefined ? '=' + cell.f : sh.displayValue(r, c);
          if (!cell && v === null && !hasCF) continue;
          if (sh.merges.length && sh.mergeAt(r, c)) continue;
          const st = this.styleOf(cell);
          const cf = hasCF ? CF.styleFor(sh, r, c, v) : null;
          const x = xs[c - cA], y = ys[r - rA];
          const bg = (cf && cf.bg) || st.bg;
          if (bg) { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); }
          if (cf && cf.bar) this.drawBar(x, y, w, h, cf.bar);
          if (v !== null && v !== undefined && v !== '') texts.push({ r, c, x, y, w, h, v, st, cf, cell });
          else if (cell && cell.n) texts.push({ r, c, x, y, w, h, v: null, st, cf, cell });
          if (st.bd) borders.push({ x, y, w, h, bd: st.bd });
        }
      }
      // 2) ızgara çizgileri
      if (sh.gridlines) {
        ctx.strokeStyle = T.line;
        ctx.lineWidth = 1 / this.zoom;
        ctx.beginPath();
        for (const x of xs) { const px = Math.round(x * this.zoom) / this.zoom - 0.5 / this.zoom; ctx.moveTo(px, yT); ctx.lineTo(px, yB); }
        for (const y of ys) { const py = Math.round(y * this.zoom) / this.zoom - 0.5 / this.zoom; ctx.moveTo(xL, py); ctx.lineTo(xR, py); }
        ctx.stroke();
      }
      // 3) birleştirilmiş hücreler
      for (const m of sh.merges) {
        if (m.r2 < rA || m.r1 > rB || m.c2 < cA || m.c1 > cB) continue;
        const rc = this.rangeRect(m);
        const cell = sh.cells.get(U.key(m.r1, m.c1));
        const st = this.styleOf(cell);
        ctx.fillStyle = st.bg || T.bg;
        ctx.fillRect(rc.x, rc.y, rc.w - 1 / this.zoom, rc.h - 1 / this.zoom);
        const v = sh.displayValue(m.r1, m.c1);
        if (v !== null && v !== undefined) texts.push({ r: m.r1, c: m.c1, x: rc.x, y: rc.y, w: rc.w, h: rc.h, v, st, cell, merged: true, cf: hasCF ? CF.styleFor(sh, m.r1, m.c1, v) : null });
        if (st.bd) borders.push({ x: rc.x, y: rc.y, w: rc.w, h: rc.h, bd: st.bd });
      }
      // 4) metin
      for (const t of texts) this.drawText(t, cB, xs, cA);
      // 5) kenarlıklar
      for (const b of borders) this.drawBorders(b);
      // 6) filtre düğmeleri
      if (sh.filter) {
        const f = sh.filter.range;
        if (f.r1 >= rA && f.r1 <= rB) {
          for (let c = Math.max(f.c1, cA); c <= Math.min(f.c2, cB); c++) {
            const x = xs[c - cA + 1] - 18, y = ys[f.r1 - rA] + (ys[f.r1 - rA + 1] - ys[f.r1 - rA] - 16) / 2;
            const active = sh.filter.criteria && sh.filter.criteria[c];
            ctx.fillStyle = active ? T.accent : T.head;
            ctx.strokeStyle = active ? T.accent : '#9aa0a6';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, 16, 16, 3) : ctx.rect(x, y, 16, 16);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = active ? '#fff' : '#5f6368';
            ctx.beginPath();
            if (active) { ctx.moveTo(x + 4, y + 5); ctx.lineTo(x + 12, y + 5); ctx.lineTo(x + 9, y + 9); ctx.lineTo(x + 9, y + 12); ctx.lineTo(x + 7, y + 12); ctx.lineTo(x + 7, y + 9); }
            else { ctx.moveTo(x + 4.5, y + 6.5); ctx.lineTo(x + 11.5, y + 6.5); ctx.lineTo(x + 8, y + 10.5); }
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    drawBar(x, y, w, h, bar) {
      const ctx = this.ctx;
      const pad = 3;
      const bw = Math.max(0, (w - pad * 2) * bar.pct);
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, bar.color);
      g.addColorStop(1, bar.color + '33');
      ctx.fillStyle = g;
      ctx.fillRect(x + pad, y + pad, bw, h - pad * 2);
    }

    drawText(t, cB, xs, cA) {
      const ctx = this.ctx;
      const sh = this.sheet;
      const st = t.st;
      const T = this.theme;
      const cell = t.cell;
      // not göstergesi
      if (cell && cell.n) {
        ctx.fillStyle = '#e8710a';
        ctx.beginPath();
        ctx.moveTo(t.x + t.w - 7, t.y);
        ctx.lineTo(t.x + t.w - 1, t.y);
        ctx.lineTo(t.x + t.w - 1, t.y + 6);
        ctx.closePath();
        ctx.fill();
      }
      if (t.v === null || t.v === undefined) return;
      const v = t.v;
      const isErr = v && typeof v === 'object' && v.e;
      if (isErr) {
        ctx.fillStyle = '#d93025';
        ctx.beginPath();
        ctx.moveTo(t.x + 1, t.y + 1);
        ctx.lineTo(t.x + 7, t.y + 1);
        ctx.lineTo(t.x + 1, t.y + 7);
        ctx.closePath();
        ctx.fill();
      }
      const f = Fmt.format(v, st.nf);
      let text = f.text;
      if (!text) return;
      ctx.font = this.fontFor(Object.assign({}, st, t.cf && t.cf.b ? { b: true } : null));
      let color = (t.cf && t.cf.fc) || f.color || st.fc || autoInk((t.cf && t.cf.bg) || st.bg) || T.text;
      if (isErr) color = '#d93025';
      ctx.fillStyle = color;
      const isNum = typeof v === 'number';
      let align = st.ha || (isNum ? 'right' : typeof v === 'boolean' || isErr ? 'center' : 'left');
      const pad = 4;
      const indent = (st.ind || 0) * 10;
      let maxW = t.w - pad * 2 - indent;
      const fontPx = ((st.fs || 11) * 4) / 3;
      const lineH = fontPx * 1.25;
      // kaydırma
      if (st.wrap && !isNum) {
        const lines = this.wrapLines(text, maxW);
        const total = lines.length * lineH;
        let yy = st.va === 'top' ? t.y + pad + lineH / 2 : st.va === 'bottom' ? t.y + t.h - total - pad + lineH / 2 : t.y + (t.h - total) / 2 + lineH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect(t.x, t.y, t.w, t.h);
        ctx.clip();
        ctx.textBaseline = 'middle';
        for (const ln of lines) {
          const lw = ctx.measureText(ln).width;
          const xx = align === 'right' ? t.x + t.w - pad - lw : align === 'center' ? t.x + (t.w - lw) / 2 : t.x + pad + indent;
          ctx.fillText(ln, xx, yy);
          if (st.u) this.underline(xx, yy + fontPx * 0.45, lw, color);
          if (st.s) this.underline(xx, yy, lw, color);
          yy += lineH;
        }
        ctx.restore();
        return;
      }
      let tw = ctx.measureText(text).width;
      let clipW = t.w;
      if (tw > maxW) {
        if (isNum && !t.merged) {
          // sığmayan sayı: önce genel biçimde küçült, olmazsa ###
          text = '#'.repeat(Math.max(1, Math.floor(maxW / ctx.measureText('#').width)));
          tw = ctx.measureText(text).width;
        } else if (align === 'left' && !t.merged) {
          // sağdaki boş hücrelere taş
          let c = t.c + 1, extra = 0;
          while (tw > maxW + extra && c <= sh.colCount - 1) {
            const nv = sh.displayValue(t.r, c);
            if (nv !== null && nv !== undefined && nv !== '') break;
            if (sh.mergeAt(t.r, c)) break;
            extra += sh.colWidth(c);
            c++;
          }
          clipW = t.w + extra;
          if (extra > 0) {
            // taşan alanın ızgara çizgisini metnin altında gizle
            ctx.save();
            ctx.fillStyle = this.styleOf(t.cell).bg || T.bg;
            ctx.fillRect(t.x + t.w - 1, t.y + 1, extra, t.h - 2);
            ctx.restore();
          }
        }
      }
      const yMid = st.va === 'top' ? t.y + pad + fontPx / 2 + 1 : st.va === 'bottom' ? t.y + t.h - pad - fontPx / 2 : t.y + t.h / 2 + 0.5;
      let xx;
      if (align === 'right') xx = t.x + t.w - pad - tw - indent;
      else if (align === 'center') xx = t.x + (t.w - tw) / 2;
      else xx = t.x + pad + indent;
      ctx.save();
      ctx.beginPath();
      ctx.rect(align === 'right' && tw > maxW ? t.x : t.x, t.y, clipW, t.h);
      ctx.clip();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, xx, yMid);
      if (st.u) this.underline(xx, yMid + fontPx * 0.45, tw, color);
      if (st.s) this.underline(xx, yMid, tw, color);
      ctx.restore();
      void xs; void cA; void cB;
    }

    underline(x, y, w, color) {
      const ctx = this.ctx;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
    }

    wrapLines(text, maxW) {
      const ctx = this.ctx;
      const out = [];
      for (const para of String(text).split('\n')) {
        const words = para.split(' ');
        let line = '';
        for (const w of words) {
          const test = line ? line + ' ' + w : w;
          if (ctx.measureText(test).width <= maxW || !line) line = test;
          else { out.push(line); line = w; }
        }
        out.push(line);
      }
      return out;
    }

    drawBorders(b) {
      const ctx = this.ctx;
      const sides = { t: [b.x, b.y, b.x + b.w, b.y], b: [b.x, b.y + b.h, b.x + b.w, b.y + b.h], l: [b.x, b.y, b.x, b.y + b.h], r: [b.x + b.w, b.y, b.x + b.w, b.y + b.h] };
      for (const [s, coords] of Object.entries(sides)) {
        const d = b.bd[s];
        if (!d) continue;
        const [style, color] = String(d).split('|');
        ctx.strokeStyle = color || '#202124';
        ctx.lineWidth = style === 'thick' ? 3 : style === 'medium' ? 2 : 1;
        ctx.setLineDash(style === 'dashed' ? [4, 3] : style === 'dotted' ? [1, 2] : []);
        ctx.beginPath();
        const o = ctx.lineWidth % 2 ? 0.5 : 0;
        if (s === 't' || s === 'b') { ctx.moveTo(coords[0], coords[1] - o); ctx.lineTo(coords[2], coords[3] - o); }
        else { ctx.moveTo(coords[0] - o, coords[1]); ctx.lineTo(coords[2] - o, coords[3]); }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    drawSelection() {
      const ctx = this.ctx;
      const T = this.theme;
      const s = this.sel;
      const rc = this.rangeRect(s);
      // kopyalama çerçevesi
      if (this.clip && this.clip.sheet === this.sheet && !this.clip.consumed) {
        const cr = this.rangeRect(this.clip.range);
        ctx.save();
        ctx.strokeStyle = T.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -(performance.now() / 60) % 9;
        ctx.strokeRect(cr.x + 1, cr.y + 1, cr.w - 2, cr.h - 2);
        ctx.restore();
      }
      // formül başvuruları
      for (const h of this.refHighlights) {
        if (h.sheet !== this.sheet) continue;
        const hr = this.rangeRect(h);
        ctx.fillStyle = h.color + '1a';
        ctx.fillRect(hr.x, hr.y, hr.w, hr.h);
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 2;
        ctx.setLineDash(h.dashed ? [4, 3] : []);
        ctx.strokeRect(hr.x + 1, hr.y + 1, hr.w - 2, hr.h - 2);
        ctx.setLineDash([]);
      }
      if (this.editing && this.editing.sheet !== this.sheet) return;
      const multi = s.r1 !== s.r2 || s.c1 !== s.c2;
      if (multi) {
        ctx.fillStyle = T.selFill;
        ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
        const a = this.cellRect(s.ar, s.ac);
        ctx.fillStyle = T.bg;
        ctx.globalAlpha = 0.0;
        ctx.fillRect(a.x, a.y, a.w, a.h);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(rc.x, rc.y, rc.w - 1, rc.h - 1);
      if (multi) {
        const a = this.cellRect(s.ar, s.ac);
        ctx.lineWidth = 1;
        ctx.strokeRect(a.x + 1.5, a.y + 1.5, a.w - 4, a.h - 4);
      }
      // doldurma tutamacı
      if (!this.editing) {
        ctx.fillStyle = T.accent;
        ctx.fillRect(rc.x + rc.w - 4.5, rc.y + rc.h - 4.5, 7, 7);
        ctx.strokeStyle = T.bg;
        ctx.lineWidth = 1;
        ctx.strokeRect(rc.x + rc.w - 4.5, rc.y + rc.h - 4.5, 7, 7);
      }
      // doldurma önizlemesi
      if (this.fillPreview) {
        const fp = this.rangeRect(this.fillPreview);
        ctx.strokeStyle = T.accent;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fp.x + 1, fp.y + 1, fp.w - 2, fp.h - 2);
        ctx.setLineDash([]);
      }
      // veri doğrulama listesi oku
      const val = PX.Features && PX.Features.validationAt(this.sheet, s.ar, s.ac);
      if (val && val.type === 'list') {
        const a = this.cellRect(s.ar, s.ac);
        const bx = a.x + a.w + 1, by = a.y + 1;
        ctx.fillStyle = T.head;
        ctx.fillRect(bx, by, 18, a.h - 2);
        ctx.strokeStyle = T.line;
        ctx.strokeRect(bx + 0.5, by + 0.5, 17, a.h - 3);
        ctx.fillStyle = '#5f6368';
        ctx.beginPath();
        ctx.moveTo(bx + 5, by + a.h / 2 - 3);
        ctx.lineTo(bx + 13, by + a.h / 2 - 3);
        ctx.lineTo(bx + 9, by + a.h / 2 + 2);
        ctx.closePath();
        ctx.fill();
        this.listBtn = { x: bx, y: by, w: 18, h: a.h };
      } else this.listBtn = null;
    }

    drawHeaders(W, H, r0, r1, c0, c1) {
      const ctx = this.ctx;
      const sh = this.sheet;
      const T = this.theme;
      const s = this.sel;
      const fr = sh.freeze.r, fc = sh.freeze.c;
      ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      // sütun başlıkları
      ctx.fillStyle = T.head;
      ctx.fillRect(0, 0, W, HH);
      const cols = [];
      for (let c = 0; c < fc; c++) cols.push(c);
      for (let c = c0; c <= c1; c++) cols.push(c);
      const fcEdge = HW + this.colX(fc);
      for (const c of cols) {
        const w = sh.colWidth(c);
        if (w <= 0) continue;
        let x = this.screenX(c);
        if (c >= fc && x + w <= fcEdge) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(c >= fc ? fcEdge : HW, 0, W, HH);
        ctx.clip();
        const selected = c >= s.c1 && c <= s.c2;
        const full = selected && s.r1 === 0 && s.r2 >= sh.rowCount - 1;
        if (selected) { ctx.fillStyle = full ? T.accent : T.headSel; ctx.fillRect(x, 0, w, HH); }
        ctx.fillStyle = full ? '#fff' : selected ? T.headSelText : T.headText;
        ctx.font = (selected ? '600 ' : '') + "12px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(U.colName(c), x + w / 2, HH / 2 + 1);
        ctx.strokeStyle = T.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + w - 0.5, 0);
        ctx.lineTo(x + w - 0.5, HH);
        ctx.stroke();
        if (selected) { ctx.fillStyle = T.accent; ctx.fillRect(x, HH - 2, w, 2); }
        ctx.restore();
      }
      // satır başlıkları
      ctx.fillStyle = T.head;
      ctx.fillRect(0, HH, HW, H);
      const rows = [];
      for (let r = 0; r < fr; r++) rows.push(r);
      for (let r = r0; r <= r1; r++) rows.push(r);
      const frEdge = HH + this.rowY(fr);
      for (const r of rows) {
        const h = sh.rowHeight(r);
        if (h <= 0) continue;
        const y = this.screenY(r);
        if (r >= fr && y + h <= frEdge) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, r >= fr ? frEdge : HH, HW, H);
        ctx.clip();
        const selected = r >= s.r1 && r <= s.r2;
        const full = selected && s.c1 === 0 && s.c2 >= sh.colCount - 1;
        if (selected) { ctx.fillStyle = full ? T.accent : T.headSel; ctx.fillRect(0, y, HW, h); }
        ctx.fillStyle = full ? '#fff' : selected ? T.headSelText : sh.filterHidden.size && this.isFilteredBelow(r) ? T.accent : T.headText;
        ctx.font = (selected ? '600 ' : '') + "12px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(String(r + 1), HW / 2, y + h / 2 + 1);
        ctx.strokeStyle = T.line;
        ctx.beginPath();
        ctx.moveTo(0, y + h - 0.5);
        ctx.lineTo(HW, y + h - 0.5);
        ctx.stroke();
        if (selected) { ctx.fillStyle = T.accent; ctx.fillRect(HW - 2, y, 2, h); }
        ctx.restore();
      }
      // köşe
      ctx.fillStyle = T.head;
      ctx.fillRect(0, 0, HW, HH);
      ctx.fillStyle = T.headText;
      ctx.beginPath();
      ctx.moveTo(HW - 4, HH - 12);
      ctx.lineTo(HW - 4, HH - 4);
      ctx.lineTo(HW - 12, HH - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = T.line;
      ctx.beginPath();
      ctx.moveTo(0, HH - 0.5);
      ctx.lineTo(W, HH - 0.5);
      ctx.moveTo(HW - 0.5, 0);
      ctx.lineTo(HW - 0.5, H);
      ctx.stroke();
      ctx.textAlign = 'left';
    }

    isFilteredBelow(r) { return this.sheet.filterHidden.has(r + 1) || this.sheet.filterHidden.has(r - 1); }

    /* ------------------------------------------------------------------ */
    /* Seçim                                                               */
    /* ------------------------------------------------------------------ */
    snapshotSel() { return { sheet: this.wb.active, sel: Object.assign({}, this.sel) }; }

    expandMerges(s) {
      const sh = this.sheet;
      if (!sh.merges.length) return s;
      let changed = true;
      while (changed) {
        changed = false;
        for (const m of sh.merges) {
          if (m.r2 < s.r1 || m.r1 > s.r2 || m.c2 < s.c1 || m.c1 > s.c2) continue;
          if (m.r1 < s.r1) { s.r1 = m.r1; changed = true; }
          if (m.c1 < s.c1) { s.c1 = m.c1; changed = true; }
          if (m.r2 > s.r2) { s.r2 = m.r2; changed = true; }
          if (m.c2 > s.c2) { s.c2 = m.c2; changed = true; }
        }
      }
      return s;
    }

    select(r1, c1, r2 = r1, c2 = c1, ar = r1, ac = c1, noScroll) {
      const sh = this.sheet;
      const rg = U.normRange({ r1, c1, r2, c2 });
      rg.r1 = U.clamp(rg.r1, 0, U.MAX_ROWS - 1); rg.r2 = U.clamp(rg.r2, 0, U.MAX_ROWS - 1);
      rg.c1 = U.clamp(rg.c1, 0, U.MAX_COLS - 1); rg.c2 = U.clamp(rg.c2, 0, U.MAX_COLS - 1);
      this.wb.ensureSize(sh, rg.r2 < U.MAX_ROWS - 1 ? rg.r2 : 0, rg.c2 < U.MAX_COLS - 1 ? rg.c2 : 0);
      this.sel = Object.assign(this.expandMerges(rg), { ar: U.clamp(ar, 0, U.MAX_ROWS - 1), ac: U.clamp(ac, 0, U.MAX_COLS - 1) });
      if (!noScroll) this.scrollIntoView(ar, ac);
      this.updateSpacer();
      this.render();
      this.emit('select', this.sel);
    }

    selectAll() {
      const sh = this.sheet;
      this.select(0, 0, sh.rowCount - 1, sh.colCount - 1, this.sel.ar, this.sel.ac, true);
    }

    scrollIntoView(r, c) {
      const sh = this.sheet;
      const z = this.zoom;
      const fr = sh.freeze.r, fc = sh.freeze.c;
      if (c >= fc) {
        const x = this.colX(c), w = sh.colWidth(c);
        const left = this.lsx + this.colX(fc), right = this.lsx + this.vw - HW;
        if (x < left) this.scroller.scrollLeft = (x - this.colX(fc)) * z;
        else if (x + w > right) this.scroller.scrollLeft = (x + w - this.vw + HW + 2) * z;
      }
      if (r >= fr) {
        const y = this.rowY(r), h = sh.rowHeight(r);
        const top = this.lsy + this.rowY(fr), bottom = this.lsy + this.vh - HH;
        if (y < top) this.scroller.scrollTop = (y - this.rowY(fr)) * z;
        else if (y + h > bottom) this.scroller.scrollTop = (y + h - this.vh + HH + 2) * z;
      }
    }

    /** Ctrl+ok: veri bloğunun kenarına atla */
    jump(r, c, dr, dc) {
      const sh = this.sheet;
      const has = (rr, cc) => { const v = sh.displayValue(rr, cc); return v !== null && v !== undefined && v !== ''; };
      const maxR = Math.max(sh.extent().r, 0), maxC = Math.max(sh.extent().c, 0);
      const inb = (rr, cc) => rr >= 0 && cc >= 0 && rr <= Math.max(maxR, r) + 1 && cc <= Math.max(maxC, c) + 1;
      let nr = r + dr, nc = c + dc;
      if (!inb(nr, nc)) return [U.clamp(nr, 0, U.MAX_ROWS - 1), U.clamp(nc, 0, U.MAX_COLS - 1)];
      if (has(r, c) && has(nr, nc)) {
        while (inb(nr + dr, nc + dc) && has(nr + dr, nc + dc)) { nr += dr; nc += dc; }
        return [nr, nc];
      }
      while (inb(nr, nc) && !has(nr, nc)) { nr += dr; nc += dc; }
      if (!inb(nr, nc)) return dr ? [dr > 0 ? Math.max(maxR, r) : 0, c] : [r, dc > 0 ? Math.max(maxC, c) : 0];
      return [nr, nc];
    }

    move(dr, dc, extend, ctrl) {
      const s = this.sel;
      const sh = this.sheet;
      const skipHidden = (r, c) => {
        while (dr && r > 0 && r < U.MAX_ROWS - 1 && sh.rowHeight(r) === 0) r += dr;
        while (dc && c > 0 && c < U.MAX_COLS - 1 && sh.colWidth(c) === 0) c += dc;
        return [r, c];
      };
      if (extend) {
        // bağlantı noktası aktif hücre, uç noktayı taşı
        let er = dr ? (s.ar === s.r1 ? s.r2 : s.r1) : s.ar === s.r1 ? s.r2 : s.r1;
        let ec = dc ? (s.ac === s.c1 ? s.c2 : s.c1) : s.ac === s.c1 ? s.c2 : s.c1;
        if (!dr) er = s.ar === s.r1 ? s.r2 : s.r1;
        if (!dc) ec = s.ac === s.c1 ? s.c2 : s.c1;
        let nr = er + dr, nc = ec + dc;
        if (ctrl) [nr, nc] = this.jump(er, ec, dr, dc);
        [nr, nc] = skipHidden(nr, nc);
        nr = U.clamp(nr, 0, U.MAX_ROWS - 1);
        nc = U.clamp(nc, 0, U.MAX_COLS - 1);
        this.select(s.ar, s.ac, nr, nc, s.ar, s.ac, true);
        this.scrollIntoView(nr, nc);
        return;
      }
      let r = s.ar, c = s.ac;
      const m = sh.mergeAt(r, c);
      if (m) { if (dr > 0) r = m.r2; if (dc > 0) c = m.c2; if (dr < 0) r = m.r1; if (dc < 0) c = m.c1; }
      let nr = r + dr, nc = c + dc;
      if (ctrl) [nr, nc] = this.jump(r, c, dr, dc);
      [nr, nc] = skipHidden(nr, nc);
      nr = U.clamp(nr, 0, U.MAX_ROWS - 1);
      nc = U.clamp(nc, 0, U.MAX_COLS - 1);
      const m2 = sh.mergeAt(nr, nc);
      if (m2) { nr = m2.r1; nc = m2.c1; }
      this.select(nr, nc);
    }

    /** Enter/Tab ile seçim içinde gezinme */
    advance(dr, dc) {
      const s = this.sel;
      if (s.r1 === s.r2 && s.c1 === s.c2) return this.move(dr, dc);
      let r = s.ar + dr, c = s.ac + dc;
      if (c > s.c2) { c = s.c1; r++; }
      if (c < s.c1) { c = s.c2; r--; }
      if (r > s.r2) { r = s.r1; if (dr) c++; }
      if (r < s.r1) { r = s.r2; if (dr) c--; }
      if (c > s.c2) c = s.c1;
      if (c < s.c1) c = s.c2;
      this.sel.ar = r; this.sel.ac = c;
      this.scrollIntoView(r, c);
      this.render();
      this.emit('select', this.sel);
    }

    /* ------------------------------------------------------------------ */
    /* Düzenleme                                                           */
    /* ------------------------------------------------------------------ */
    cellEditText(sheet, r, c) {
      const cell = sheet.cells.get(U.key(r, c));
      if (!cell) return '';
      if (cell.f !== undefined) return '=' + cell.f;
      return Fmt.editText(cell.v, cell.st && cell.st.nf);
    }

    startEdit(text, opts = {}) {
      if (this.editing) return;
      const sh = this.sheet;
      const { ar, ac } = this.sel;
      if (PX.Features && PX.Features.isProtected && PX.Features.isProtected(sh, ar, ac)) return;
      const orig = this.cellEditText(sh, ar, ac);
      this.editing = { sheet: sh, r: ar, c: ac, orig, quick: text !== undefined && !opts.keepCaret, point: null };
      const inp = this.input;
      inp.classList.add('editing');
      inp.value = text !== undefined ? text : orig;
      const cell = sh.cells.get(U.key(ar, ac));
      const st = this.styleOf(cell);
      inp.style.font = this.fontFor(st).replace(/[\d.]+px/, (m) => parseFloat(m) * this.zoom + 'px');
      inp.style.color = st.fc || '';
      inp.style.background = st.bg || '';
      inp.style.textAlign = st.ha && st.ha !== 'general' ? st.ha : 'left';
      this.positionEditor();
      inp.focus();
      const end = inp.value.length;
      inp.setSelectionRange(end, end);
      this.onEditorInput();
      this.render();
      this.app.onEditStart && this.app.onEditStart();
    }

    positionEditor() {
      const inp = this.input;
      const z = this.zoom;
      if (!this.editing) {
        // görünmez odak alanı aktif hücrede (IME ve yapıştırma için)
        const a = this.cellRect(this.sel.ar, this.sel.ac);
        inp.style.left = a.x * z + 'px';
        inp.style.top = a.y * z + 'px';
        inp.style.width = '1px';
        inp.style.height = '1px';
        return;
      }
      const e = this.editing;
      if (e.sheet !== this.sheet) { inp.style.left = '-9999px'; return; }
      const a = this.cellRect(e.r, e.c);
      const maxW = this.host.clientWidth / z - a.x - 4;
      inp.style.left = a.x * z + 'px';
      inp.style.top = a.y * z + 'px';
      inp.style.minWidth = a.w * z + 'px';
      inp.style.minHeight = a.h * z + 'px';
      // içeriğe göre genişle
      inp.style.width = '0px';
      const sw = Math.min(Math.max(a.w, inp.scrollWidth / z + 12), maxW);
      inp.style.width = sw * z + 'px';
      inp.style.height = '0px';
      inp.style.height = Math.max(a.h * z, inp.scrollHeight) + 'px';
    }

    cancelEdit() {
      if (!this.editing) return;
      const e = this.editing;
      this.editing = null;
      this.endEditUI();
      if (e.sheet !== this.sheet) this.app.showSheet(this.wb.sheets.indexOf(e.sheet));
      this.app.onEditEnd && this.app.onEditEnd();
      this.render();
    }

    endEditUI() {
      const inp = this.input;
      inp.classList.remove('editing');
      inp.value = '';
      inp.style.background = '';
      inp.style.minWidth = '';
      inp.style.minHeight = '';
      this.refHighlights = [];
      this.hideAC();
      this.hint.classList.add('hidden');
      this.positionEditor();
    }

    commitEdit(dr = 0, dc = 0, arrayFill) {
      if (!this.editing) return true;
      const e = this.editing;
      let text = this.input.value;
      // eksik kapanan parantezleri tamamla (kolaylık)
      if (text[0] === '=') text = this.autoClose(text);
      if (e.sheet !== this.sheet) this.app.showSheet(this.wb.sheets.indexOf(e.sheet));
      const check = PX.Features ? PX.Features.validate(e.sheet, e.r, e.c, text) : { ok: true };
      if (!check.ok) {
        this.app.ui.toast(check.msg, 'error');
        this.input.focus();
        return false;
      }
      this.editing = null;
      this.endEditUI();
      if (text !== e.orig) {
        const s = this.sel;
        const multi = arrayFill && (s.r1 !== s.r2 || s.c1 !== s.c2);
        this.wb.tx('Hücre düzenle', () => {
          if (multi) {
            // Ctrl+Enter: seçimin tamamına aynı içerik (formüller göreli kayar)
            for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) {
              const t = text[0] === '=' && text.length > 1 ? '=' + F.shiftFormula(text.slice(1), r - e.r, c - e.c) : text;
              this.wb.input(e.sheet, r, c, t);
            }
          } else this.wb.input(e.sheet, e.r, e.c, text);
        });
        PX.Features && PX.Features.afterInput && PX.Features.afterInput(e.sheet, e.r, e.c, text);
      }
      this.app.onEditEnd && this.app.onEditEnd();
      if (dr || dc) this.advance(dr, dc);
      else this.render();
      return true;
    }

    autoClose(text) {
      let depth = 0, q = false;
      for (const ch of text) {
        if (ch === '"') q = !q;
        else if (!q && ch === '(') depth++;
        else if (!q && ch === ')') depth--;
      }
      if (q) text += '"';
      if (depth > 0) text += ')'.repeat(depth);
      return text;
    }

    isFormulaEditing() { return this.editing && this.input.value[0] === '='; }

    /** Formül düzenlerken imleç başvuru eklenebilecek bir yerde mi? */
    canInsertRef() {
      if (!this.isFormulaEditing()) return false;
      const inp = this.input;
      const pos = inp.selectionStart;
      if (this.editing.point && this.editing.point.end === pos) return true;
      const before = inp.value.slice(0, pos).replace(/\s+$/, '');
      return /[=(,;+\-*/^&<>:]$/.test(before);
    }

    insertRef(rg, extendFrom) {
      const inp = this.input;
      const e = this.editing;
      let start = inp.selectionStart, end = inp.selectionEnd;
      if (e.point && e.point.end === start) start = e.point.start;
      let txt = U.rangeAddr(rg);
      if (this.sheet !== e.sheet) txt = F.quoteSheet(this.sheet.name) + '!' + txt;
      inp.value = inp.value.slice(0, start) + txt + inp.value.slice(end);
      const ne = start + txt.length;
      inp.setSelectionRange(ne, ne);
      e.point = { start, end: ne, anchor: extendFrom || { r: rg.r1, c: rg.c1 } };
      this.app.formulaBar && this.app.formulaBar.sync();
      this.onEditorInput(true);
    }

    onEditorInput(fromPoint) {
      if (!this.editing) return;
      if (!fromPoint) this.editing.point = null;
      const v = this.input.value;
      this.positionEditor();
      this.app.formulaBar && this.app.formulaBar.sync();
      // başvuru vurguları
      this.refHighlights = [];
      if (v[0] === '=') {
        let i = 0;
        const colorMap = new Map();
        for (const r of F.referencedRanges(v.slice(1))) {
          const sh = r.ref.sheet ? PX.E.getSheetByName(r.ref.sheet) : this.editing.sheet;
          if (!sh) continue;
          const k = F.refToText(Object.assign({}, r.ref, { ar1: 0, ac1: 0, ar2: 0, ac2: 0 })).toUpperCase();
          if (!colorMap.has(k)) colorMap.set(k, REF_COLORS[i++ % REF_COLORS.length]);
          const ref = r.ref;
          this.refHighlights.push({ sheet: sh, r1: Math.min(ref.r1, ref.r2), c1: Math.min(ref.c1, ref.c2), r2: Math.min(Math.max(ref.r1, ref.r2), sh.rowCount - 1), c2: Math.min(Math.max(ref.c1, ref.c2), sh.colCount - 1), color: colorMap.get(k) });
        }
        this.updateAC();
        this.updateHint();
      } else { this.hideAC(); this.hint.classList.add('hidden'); }
      this.render();
    }

    /* ---------- otomatik tamamlama ---------- */
    currentWord() {
      const inp = this.input;
      const pos = inp.selectionStart;
      const before = inp.value.slice(0, pos);
      const m = /([A-Za-z_\u00C0-\u024F][\w.\u00C0-\u024F]*)$/.exec(before);
      if (!m) return null;
      const pre = before.slice(0, before.length - m[1].length);
      if (!/[=(,;+\-*/^&<>\s]$/.test(pre)) return null;
      // tırnak içinde mi?
      if ((before.match(/"/g) || []).length % 2) return null;
      return { word: m[1], start: pos - m[1].length, end: pos };
    }

    updateAC() {
      const w = this.currentWord();
      if (!w || w.word.length < 1 || /^[A-Za-z]{1,3}\d+$/.test(w.word)) return this.hideAC();
      const q = U.foldKey(w.word);
      const seen = new Set();
      const items = [];
      const trFirst = Fmt.settings.locale === 'tr';
      for (const m of PX.E.meta) {
        const names = trFirst ? [m.tr, m.name] : [m.name, m.tr];
        for (const n of names) {
          if (!n) continue;
          for (const one of n.split(',')) {
            if (U.foldKey(one).startsWith(q) && !seen.has(m.name)) { seen.add(m.name); items.push({ name: one, m }); }
          }
        }
      }
      // içerikte geçenler (ör. "ara" -> DÜŞEYARA, ÇAPRAZARA)
      if (q.length >= 3) for (const m of PX.E.meta) {
        if (seen.has(m.name)) continue;
        const nm = trFirst ? m.tr || m.name : m.name;
        if (U.foldKey(m.tr || '').includes(q) || U.foldKey(m.name).includes(q)) { seen.add(m.name); items.push({ name: nm, m }); }
      }
      if (!items.length) return this.hideAC();
      this.acState = { items: items.slice(0, 12), idx: 0, word: w };
      this.renderAC();
    }

    renderAC() {
      const st = this.acState;
      const ac = this.ac;
      ac.innerHTML = st.items.map((it, i) =>
        `<div class="ac-item${i === st.idx ? ' active' : ''}" data-i="${i}"><b>${U.escapeHtml(it.name)}</b><span class="ac-alt">${U.escapeHtml(it.name === it.m.name ? it.m.tr || '' : it.m.name)}</span><div class="ac-desc">${U.escapeHtml(it.m.desc)}</div></div>`
      ).join('') + '<div class="ac-foot">Tab / Enter: seç · ↑↓: gez · Esc: kapat</div>';
      ac.classList.remove('hidden');
      const inp = this.input;
      const r = inp.getBoundingClientRect(), hr = this.host.getBoundingClientRect();
      let top = r.bottom - hr.top + 2;
      if (top + 320 > hr.height) top = Math.max(0, r.top - hr.top - Math.min(ac.offsetHeight, 320) - 2);
      ac.style.left = Math.min(r.left - hr.left, hr.width - 340) + 'px';
      ac.style.top = top + 'px';
      ac.querySelectorAll('.ac-item').forEach((el) => {
        el.onmousedown = (ev) => { ev.preventDefault(); this.acState.idx = +el.dataset.i; this.acceptAC(); };
      });
    }

    hideAC() { this.acState = null; this.ac.classList.add('hidden'); }

    acceptAC() {
      const st = this.acState;
      if (!st) return false;
      const it = st.items[st.idx];
      const inp = this.input;
      const w = st.word;
      const after = inp.value.slice(w.end);
      const insert = it.name + (after.startsWith('(') ? '' : '(');
      inp.value = inp.value.slice(0, w.start) + insert + after;
      const pos = w.start + insert.length;
      inp.setSelectionRange(pos, pos);
      this.hideAC();
      this.onEditorInput();
      return true;
    }

    /** İmlecin bulunduğu fonksiyon ve bağımsız değişken sırası */
    callAtCaret() {
      const inp = this.input;
      const src = inp.value.slice(1, inp.selectionStart);
      const toks = F.tokenize(src);
      const stack = [];
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.t === 'func') stack.push({ name: t.name, arg: 0, pending: true });
        else if (t.t === '(') { if (stack.length && stack[stack.length - 1].pending) stack[stack.length - 1].pending = false; else stack.push({ name: null, arg: 0 }); }
        else if (t.t === ')') stack.pop();
        else if (t.t === 'sep' && stack.length) stack[stack.length - 1].arg++;
      }
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].name && !stack[i].pending) return stack[i];
      return null;
    }

    updateHint() {
      const call = this.callAtCaret();
      const hint = this.hint;
      if (!call || this.acState) { hint.classList.add('hidden'); return; }
      const def = PX.E.funcs[U.foldKey(call.name)];
      if (!def) { hint.classList.add('hidden'); return; }
      const sepCh = F.hasSemicolon(this.input.value) || Fmt.settings.locale === 'tr' ? '; ' : ', ';
      const args = def.args ? def.args.split(/;\s*/) : [];
      let idx = call.arg;
      if (args.length && /\.\.\./.test(args[args.length - 1]) && idx >= args.length - 1) idx = Math.min(idx, args.length - 2) >= 0 && idx > args.length - 2 ? args.length - 2 : idx;
      const shown = args.map((a, i) => (i === idx ? '<b>' + U.escapeHtml(a) + '</b>' : U.escapeHtml(a))).join(sepCh);
      hint.innerHTML = `<div class="hint-sig">${U.escapeHtml(call.name.toUpperCase())}(${shown})</div><div class="hint-desc">${U.escapeHtml(def.desc)}</div>`;
      hint.classList.remove('hidden');
      const r = this.input.getBoundingClientRect(), hr = this.host.getBoundingClientRect();
      hint.style.left = Math.min(r.left - hr.left, hr.width - 360) + 'px';
      let top = r.top - hr.top - hint.offsetHeight - 4;
      if (top < 0) top = r.bottom - hr.top + 4;
      hint.style.top = top + 'px';
    }

    /** F4: başvuruyu $ göreli/mutlak arasında çevir */
    toggleAbsolute() {
      const inp = this.input;
      const v = inp.value;
      if (v[0] !== '=') return;
      const pos = inp.selectionStart - 1;
      for (const r of F.referencedRanges(v.slice(1))) {
        if (pos >= r.s && pos <= r.e) {
          const ref = r.ref;
          // döngü: A1 -> $A$1 -> A$1 -> $A1 -> A1
          const state = (ref.ac1 ? 1 : 0) + (ref.ar1 ? 2 : 0);
          const next = { 0: [true, true], 3: [false, true], 2: [true, false], 1: [false, false] }[state];
          ref.ac1 = ref.ac2 = next[0];
          ref.ar1 = ref.ar2 = next[1];
          const txt = F.refToText(ref);
          inp.value = '=' + v.slice(1, r.s + 1) + txt + v.slice(r.e + 1);
          const np = r.s + 1 + txt.length;
          inp.setSelectionRange(np, np);
          this.onEditorInput();
          return;
        }
      }
    }

    /* ------------------------------------------------------------------ */
    /* Olaylar                                                             */
    /* ------------------------------------------------------------------ */
    bind() {
      const sc = this.scroller;
      sc.addEventListener('scroll', () => { this.render(); this.hideTip(); });
      new ResizeObserver(() => { this.updateSpacer(); this.render(); }).observe(this.host);
      sc.addEventListener('mousedown', (e) => this.onMouseDown(e));
      sc.addEventListener('mousemove', (e) => this.onHover(e));
      sc.addEventListener('dblclick', (e) => this.onDblClick(e));
      sc.addEventListener('contextmenu', (e) => this.onContext(e));
      sc.addEventListener('wheel', (e) => {
        if (e.ctrlKey) {
          e.preventDefault();
          this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
        }
      }, { passive: false });
      const inp = this.input;
      inp.addEventListener('keydown', (e) => this.onKeyDown(e));
      inp.addEventListener('input', () => {
        if (!this.editing) {
          const v = inp.value;
          if (v) { inp.value = ''; this.startEdit(v); }
          return;
        }
        this.onEditorInput();
      });
      inp.addEventListener('compositionstart', () => { if (!this.editing) this.startEdit(''); });
      inp.addEventListener('click', () => { if (this.editing) { this.editing.quick = false; this.editing.point = null; this.updateHint(); } });
      inp.addEventListener('blur', () => setTimeout(() => this.hideAC(), 150));
      document.addEventListener('copy', (e) => this.onCopy(e, false));
      document.addEventListener('cut', (e) => this.onCopy(e, true));
      document.addEventListener('paste', (e) => this.onPaste(e));
      setInterval(() => { if (this.clip && !this.clip.consumed && this.clip.sheet === this.sheet) this.render(); }, 120);
    }

    focus() { if (document.activeElement !== this.input) this.input.focus({ preventScroll: true }); }

    setZoom(z) {
      z = U.clamp(Math.round(z * 100) / 100, 0.5, 2.5);
      const fx = this.lsx, fy = this.lsy;
      this.zoom = z;
      this.updateSpacer();
      this.scroller.scrollLeft = fx * z;
      this.scroller.scrollTop = fy * z;
      if (this.editing) this.startEditRefresh();
      this.render();
      this.app.onZoom && this.app.onZoom(z);
    }
    startEditRefresh() {
      const st = this.styleOf(this.editing.sheet.cells.get(U.key(this.editing.r, this.editing.c)));
      this.input.style.font = this.fontFor(st).replace(/[\d.]+px/, (m) => parseFloat(m) * this.zoom + 'px');
    }

    resizeHit(p) {
      const sh = this.sheet;
      if (p.y < HH && p.x > HW) {
        const h = this.hitTest(p.x, p.y);
        const right = this.screenX(h.c) + sh.colWidth(h.c);
        const left = this.screenX(h.c);
        if (Math.abs(p.x - right) <= 4) return { type: 'col', i: h.c };
        if (Math.abs(p.x - left) <= 4 && h.c > 0) {
          let c = h.c - 1;
          while (c > 0 && sh.colWidth(c) === 0) c--;
          return { type: 'col', i: c };
        }
      }
      if (p.x < HW && p.y > HH) {
        const h = this.hitTest(p.x, p.y);
        const bottom = this.screenY(h.r) + sh.rowHeight(h.r);
        const top = this.screenY(h.r);
        if (Math.abs(p.y - bottom) <= 3) return { type: 'row', i: h.r };
        if (Math.abs(p.y - top) <= 3 && h.r > 0) {
          let r = h.r - 1;
          while (r > 0 && sh.rowHeight(r) === 0) r--;
          return { type: 'row', i: r };
        }
      }
      return null;
    }

    fillHandleHit(p) {
      if (this.editing) return false;
      const rc = this.rangeRect(this.sel);
      return Math.abs(p.x - (rc.x + rc.w)) <= 5 && Math.abs(p.y - (rc.y + rc.h)) <= 5;
    }

    filterBtnHit(p, h) {
      const sh = this.sheet;
      if (!sh.filter || h.area !== 'cell') return null;
      const f = sh.filter.range;
      if (h.r !== f.r1 || h.c < f.c1 || h.c > f.c2) return null;
      const right = this.screenX(h.c) + sh.colWidth(h.c);
      if (p.x >= right - 19 && p.x <= right - 1) return h.c;
      return null;
    }

    onHover(e) {
      if (this.drag) return;
      const p = this.eventPoint(e);
      const rz = this.resizeHit(p);
      const sc = this.scroller;
      if (rz) sc.style.cursor = rz.type === 'col' ? 'col-resize' : 'row-resize';
      else if (this.fillHandleHit(p)) sc.style.cursor = 'crosshair';
      else if (p.y < HH && p.x > HW) sc.style.cursor = 's-resize';
      else if (p.x < HW && p.y > HH) sc.style.cursor = 'e-resize';
      else sc.style.cursor = 'cell';
      // not / hata ipucu
      const h = this.hitTest(p.x, p.y);
      if (h.area === 'cell') {
        const cell = this.sheet.cells.get(U.key(h.r, h.c));
        const v = this.sheet.displayValue(h.r, h.c);
        let html = '';
        if (cell && cell.n) html += '<div class="tip-note">' + U.escapeHtml(cell.n).replace(/\n/g, '<br>') + '</div>';
        if (v && typeof v === 'object' && v.e) html += '<div class="tip-err"><b>' + v.e + '</b> ' + U.escapeHtml(PX.Explain ? PX.Explain.errorShort(v) : v.msg || '') + '</div>';
        if (html && (this._tipKey !== h.r + ':' + h.c)) {
          this._tipKey = h.r + ':' + h.c;
          const rc = this.cellRect(h.r, h.c);
          this.tip.innerHTML = html;
          this.tip.style.left = (rc.x + rc.w + 4) * this.zoom + 'px';
          this.tip.style.top = rc.y * this.zoom + 'px';
          this.tip.classList.remove('hidden');
        } else if (!html) this.hideTip();
      } else this.hideTip();
    }
    hideTip() { this._tipKey = null; this.tip.classList.add('hidden'); }

    onMouseDown(e) {
      if (e.button === 2) return;
      const p = this.eventPoint(e);
      // kaydırma çubuğu tıklamalarını yoksay
      const srect = this.scroller.getBoundingClientRect();
      if (e.clientX - srect.left > this.scroller.clientWidth || e.clientY - srect.top > this.scroller.clientHeight) return;
      if (e.target !== this.scroller && e.target !== this.spacer) return;
      e.preventDefault();
      this.hideTip();
      const sh = this.sheet;
      const h = this.hitTest(p.x, p.y);
      // liste düğmesi
      if (this.listBtn && p.x >= this.listBtn.x && p.x <= this.listBtn.x + this.listBtn.w && p.y >= this.listBtn.y && p.y <= this.listBtn.y + this.listBtn.h) {
        this.app.features.openListDropdown(this.sel.ar, this.sel.ac);
        return;
      }
      const fb = this.filterBtnHit(p, h);
      if (fb !== null && !this.editing) { this.app.features.openFilterMenu(fb, e.clientX, e.clientY); return; }
      // boyutlandırma
      const rz = this.resizeHit(p);
      if (rz) {
        if (this.editing && !this.commitEdit()) return;
        const startSize = rz.type === 'col' ? sh.colWidth(rz.i) : sh.rowHeight(rz.i);
        this.drag = { type: 'resize', rz, start: rz.type === 'col' ? p.x : p.y, startSize };
        this.trackDrag();
        return;
      }
      if (this.fillHandleHit(p)) {
        this.drag = { type: 'fill', src: Object.assign({}, this.sel) };
        this.trackDrag();
        return;
      }
      // formül düzenlerken başvuru ekleme
      if (this.editing && h.area === 'cell' && this.canInsertRef()) {
        const pt = this.editing.point;
        if (e.shiftKey && pt) {
          const rg = U.normRange({ r1: pt.anchor.r, c1: pt.anchor.c, r2: h.r, c2: h.c });
          this.insertRef(rg, pt.anchor);
        } else this.insertRef({ r1: h.r, c1: h.c, r2: h.r, c2: h.c });
        this.drag = { type: 'point', anchor: { r: h.r, c: h.c } };
        this.trackDrag();
        return;
      }
      if (this.editing && !this.commitEdit()) return;
      this.focus();
      if (h.area === 'corner') { this.selectAll(); return; }
      if (h.area === 'colHeader') {
        const c1 = e.shiftKey ? this.sel.ac : h.c;
        this.select(0, c1, sh.rowCount - 1, h.c, 0, c1, true);
        this.drag = { type: 'cols', anchor: c1 };
        this.trackDrag();
        return;
      }
      if (h.area === 'rowHeader') {
        const r1 = e.shiftKey ? this.sel.ar : h.r;
        this.select(r1, 0, h.r, sh.colCount - 1, r1, 0, true);
        this.drag = { type: 'rows', anchor: r1 };
        this.trackDrag();
        return;
      }
      if (e.shiftKey) this.select(this.sel.ar, this.sel.ac, h.r, h.c, this.sel.ar, this.sel.ac, true);
      else {
        const m = sh.mergeAt(h.r, h.c);
        this.select(h.r, h.c, h.r, h.c, m ? m.r1 : h.r, m ? m.c1 : h.c, true);
      }
      this.drag = { type: 'cells', anchor: { r: this.sel.ar, c: this.sel.ac } };
      this.trackDrag();
    }

    trackDrag() {
      const move = (e) => this.onDragMove(e);
      const up = (e) => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        clearInterval(this.autoScroll);
        this.autoScroll = null;
        this.onDragEnd(e);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    }

    onDragMove(e) {
      const d = this.drag;
      if (!d) return;
      this.lastDragEvent = e;
      const p = this.eventPoint(e);
      const sh = this.sheet;
      if (d.type === 'resize') {
        const delta = (d.rz.type === 'col' ? p.x : p.y) - d.start;
        const size = Math.max(d.rz.type === 'col' ? 8 : 8, d.startSize + delta);
        d.size = size;
        if (d.rz.type === 'col') sh.colW[d.rz.i] = size; else sh.rowH[d.rz.i] = size;
        sh.layoutDirty = true;
        this.updateSpacer();
        this.render();
        return;
      }
      // kenarda otomatik kaydırma
      const rect = this.host.getBoundingClientRect();
      const ax = e.clientX < rect.left + HW * this.zoom ? -1 : e.clientX > rect.right - 20 ? 1 : 0;
      const ay = e.clientY < rect.top + HH * this.zoom ? -1 : e.clientY > rect.bottom - 20 ? 1 : 0;
      if ((ax || ay) && !this.autoScroll) {
        this.autoScroll = setInterval(() => {
          const ev = this.lastDragEvent;
          const r2 = this.host.getBoundingClientRect();
          const bx = ev.clientX < r2.left + HW * this.zoom ? -1 : ev.clientX > r2.right - 20 ? 1 : 0;
          const by = ev.clientY < r2.top + HH * this.zoom ? -1 : ev.clientY > r2.bottom - 20 ? 1 : 0;
          this.scroller.scrollLeft += bx * 30;
          this.scroller.scrollTop += by * 30;
          if (bx || by) this.onDragMove(ev);
        }, 40);
      } else if (!ax && !ay && this.autoScroll) { clearInterval(this.autoScroll); this.autoScroll = null; }
      const cx = U.clamp(p.x, HW + 1, this.vw - 1), cy = U.clamp(p.y, HH + 1, this.vh - 1);
      const h = this.hitTest(cx, cy);
      if (d.type === 'cells') this.select(d.anchor.r, d.anchor.c, h.r, h.c, d.anchor.r, d.anchor.c, true);
      else if (d.type === 'cols') this.select(0, d.anchor, sh.rowCount - 1, h.c, 0, d.anchor, true);
      else if (d.type === 'rows') this.select(d.anchor, 0, h.r, sh.colCount - 1, d.anchor, 0, true);
      else if (d.type === 'point') this.insertRef(U.normRange({ r1: d.anchor.r, c1: d.anchor.c, r2: h.r, c2: h.c }), d.anchor);
      else if (d.type === 'fill') {
        const s = d.src;
        let fp;
        const dDown = h.r - s.r2, dUp = s.r1 - h.r, dRight = h.c - s.c2, dLeft = s.c1 - h.c;
        const best = Math.max(dDown, dUp, dRight, dLeft);
        if (best <= 0) fp = null;
        else if (best === dDown) fp = { r1: s.r1, c1: s.c1, r2: h.r, c2: s.c2, dir: 'down' };
        else if (best === dUp) fp = { r1: h.r, c1: s.c1, r2: s.r2, c2: s.c2, dir: 'up' };
        else if (best === dRight) fp = { r1: s.r1, c1: s.c1, r2: s.r2, c2: h.c, dir: 'right' };
        else fp = { r1: s.r1, c1: h.c, r2: s.r2, c2: s.c2, dir: 'left' };
        this.fillPreview = fp;
        this.render();
        if (fp) this.app.ui.statusHint('Bırakınca doldurulacak: ' + U.rangeAddr(fp) + ' · Ctrl basılıyken bırakırsanız kopyalanır');
      }
    }

    onDragEnd(e) {
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (d.type === 'resize' && d.size !== undefined) {
        const sh = this.sheet;
        // geri alınabilir hale getir
        const size = d.size;
        if (d.rz.type === 'col') sh.colW[d.rz.i] = d.startSize; else sh.rowH[d.rz.i] = d.startSize;
        const s = this.sel;
        const sel = d.rz.type === 'col' ? (s.r1 === 0 && s.r2 >= sh.rowCount - 1 && d.rz.i >= s.c1 && d.rz.i <= s.c2 ? [s.c1, s.c2] : [d.rz.i, d.rz.i])
          : s.c1 === 0 && s.c2 >= sh.colCount - 1 && d.rz.i >= s.r1 && d.rz.i <= s.r2 ? [s.r1, s.r2] : [d.rz.i, d.rz.i];
        this.wb.tx('Boyutlandır', () => {
          this.wb.history.recordMeta(sh);
          for (let i = sel[0]; i <= sel[1]; i++) { if (d.rz.type === 'col') sh.colW[i] = size; else sh.rowH[i] = size; }
          sh.invalidate();
        });
      }
      if (d.type === 'fill') {
        const fp = this.fillPreview;
        this.fillPreview = null;
        this.app.ui.statusHint('');
        if (fp) {
          this.app.features.autofill(d.src, fp, e && e.ctrlKey);
          this.select(fp.r1, fp.c1, fp.r2, fp.c2, d.src.r1, d.src.c1, true);
        }
        this.render();
      }
      if (d.type === 'point') this.input.focus();
      else if (!this.editing) this.focus();
    }

    onDblClick(e) {
      const p = this.eventPoint(e);
      const rz = this.resizeHit(p);
      if (rz) { this.app.features.autofit(rz.type, rz.i); return; }
      if (this.fillHandleHit(p)) { this.app.features.fillDownToData(); return; }
      const h = this.hitTest(p.x, p.y);
      if (h.area !== 'cell') return;
      this.startEdit(undefined, { keepCaret: true });
      if (this.editing) this.editing.quick = false;
    }

    onContext(e) {
      e.preventDefault();
      const p = this.eventPoint(e);
      const h = this.hitTest(p.x, p.y);
      if (this.editing && !this.commitEdit()) return;
      const s = this.sel;
      if (h.area === 'cell' && !U.inRange(s, h.r, h.c)) this.select(h.r, h.c, h.r, h.c, h.r, h.c, true);
      if (h.area === 'colHeader' && !(h.c >= s.c1 && h.c <= s.c2 && s.r1 === 0)) this.select(0, h.c, this.sheet.rowCount - 1, h.c, 0, h.c, true);
      if (h.area === 'rowHeader' && !(h.r >= s.r1 && h.r <= s.r2 && s.c1 === 0)) this.select(h.r, 0, h.r, this.sheet.colCount - 1, h.r, 0, true);
      this.app.ui.contextMenu(e.clientX, e.clientY, h.area);
    }

    onKeyDown(e) {
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key;
      const app = this.app;
      if (this.editing) {
        if (this.acState) {
          if (k === 'ArrowDown') { e.preventDefault(); this.acState.idx = (this.acState.idx + 1) % this.acState.items.length; this.renderAC(); return; }
          if (k === 'ArrowUp') { e.preventDefault(); this.acState.idx = (this.acState.idx - 1 + this.acState.items.length) % this.acState.items.length; this.renderAC(); return; }
          if (k === 'Tab' || (k === 'Enter' && !e.altKey)) { e.preventDefault(); this.acceptAC(); return; }
          if (k === 'Escape') { e.preventDefault(); this.hideAC(); return; }
        }
        if (k === 'Enter' && e.altKey) {
          e.preventDefault();
          const inp = this.input, pos = inp.selectionStart;
          inp.value = inp.value.slice(0, pos) + '\n' + inp.value.slice(inp.selectionEnd);
          inp.setSelectionRange(pos + 1, pos + 1);
          this.onEditorInput();
          return;
        }
        if (k === 'Enter') { e.preventDefault(); this.commitEdit(e.shiftKey ? -1 : 1, 0, ctrl); return; }
        if (k === 'Tab') { e.preventDefault(); this.commitEdit(0, e.shiftKey ? -1 : 1); return; }
        if (k === 'Escape') { e.preventDefault(); this.cancelEdit(); return; }
        if (k === 'F4') { e.preventDefault(); this.toggleAbsolute(); return; }
        if (this.editing.quick && k.startsWith('Arrow') && !this.isFormulaEditingPoint()) {
          e.preventDefault();
          const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
          this.commitEdit(...d);
          return;
        }
        if (this.editing.quick && k.startsWith('Arrow') && this.isFormulaEditingPoint()) {
          // ok tuşlarıyla başvuru seçme
          e.preventDefault();
          const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
          const pt = this.editing.point;
          let base = pt ? this._pointCursor : { r: this.editing.r, c: this.editing.c };
          if (!base) base = { r: this.editing.r, c: this.editing.c };
          const nr = U.clamp(base.r + d[0], 0, U.MAX_ROWS - 1), nc = U.clamp(base.c + d[1], 0, U.MAX_COLS - 1);
          if (e.shiftKey && pt) this.insertRef(U.normRange({ r1: pt.anchor.r, c1: pt.anchor.c, r2: nr, c2: nc }), pt.anchor);
          else this.insertRef({ r1: nr, c1: nc, r2: nr, c2: nc });
          this._pointCursor = { r: nr, c: nc };
          this.scrollIntoView(nr, nc);
          return;
        }
        setTimeout(() => this.updateHint(), 0);
        return;
      }
      // düzenleme dışı
      const s = this.sel;
      const shortcut = app.shortcuts && app.shortcuts(e);
      if (shortcut) { e.preventDefault(); return; }
      switch (k) {
        case 'ArrowUp': e.preventDefault(); this.move(-1, 0, e.shiftKey, ctrl); return;
        case 'ArrowDown': e.preventDefault(); this.move(1, 0, e.shiftKey, ctrl); return;
        case 'ArrowLeft': e.preventDefault(); this.move(0, -1, e.shiftKey, ctrl); return;
        case 'ArrowRight': e.preventDefault(); this.move(0, 1, e.shiftKey, ctrl); return;
        case 'Enter': e.preventDefault(); this.advance(e.shiftKey ? -1 : 1, 0); return;
        case 'Tab': e.preventDefault(); this.advance(0, e.shiftKey ? -1 : 1); return;
        case 'Home':
          e.preventDefault();
          if (ctrl) this.select(0, 0); else this.select(s.ar, 0);
          return;
        case 'End':
          if (ctrl) { e.preventDefault(); const ex = this.sheet.extent(); this.select(Math.max(0, ex.r), Math.max(0, ex.c)); }
          return;
        case 'PageDown': case 'PageUp': {
          e.preventDefault();
          const rows = Math.max(1, Math.floor((this.vh - HH) / this.sheet.defRowH) - 1);
          const dr = k === 'PageDown' ? rows : -rows;
          if (e.altKey) this.move(0, k === 'PageDown' ? 8 : -8, e.shiftKey);
          else this.move(dr, 0, e.shiftKey);
          return;
        }
        case 'F2': e.preventDefault(); this.startEdit(undefined, { keepCaret: true }); if (this.editing) this.editing.quick = false; return;
        case 'Delete': case 'Backspace':
          e.preventDefault();
          if (k === 'Backspace' && s.r1 === s.r2 && s.c1 === s.c2) { this.startEdit(''); return; }
          this.wb.tx('Temizle', () => this.wb.clear(this.sheet, s, 'contents'));
          return;
        case 'Escape':
          if (this.clip) { this.clip.consumed = true; this.render(); }
          return;
      }
      if (e.key === ' ' && ctrl) { e.preventDefault(); this.select(0, s.c1, this.sheet.rowCount - 1, s.c2, s.ar, s.ac, true); return; }
      if (e.key === ' ' && e.shiftKey) { e.preventDefault(); this.select(s.r1, 0, s.r2, this.sheet.colCount - 1, s.ar, s.ac, true); return; }
    }

    isFormulaEditingPoint() {
      if (!this.isFormulaEditing()) return false;
      return this.canInsertRef();
    }

    /* ---------- pano ---------- */
    onCopy(e, cut) {
      if (this.editing || !this.isGridFocused()) return;
      e.preventDefault();
      const sh = this.sheet;
      const s = this.sel;
      const ext = sh.usedBounds();
      const rg = { r1: s.r1, c1: s.c1, r2: Math.min(s.r2, Math.max(ext.r, s.r1)), c2: Math.min(s.c2, Math.max(ext.c, s.c1)) };
      const cells = [];
      const lines = [];
      let html = '<table>';
      for (let r = rg.r1; r <= rg.r2; r++) {
        const row = [], txt = [];
        html += '<tr>';
        for (let c = rg.c1; c <= rg.c2; c++) {
          row.push(PX.cloneCell(sh.cells.get(U.key(r, c))));
          const v = sh.displayValue(r, c);
          const cell = sh.cells.get(U.key(r, c));
          const t = Fmt.format(v, cell && cell.st && cell.st.nf).text;
          txt.push(/[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t);
          const st = (cell && cell.st) || {};
          const css = [st.b ? 'font-weight:bold' : '', st.i ? 'font-style:italic' : '', st.fc ? 'color:' + st.fc : '', st.bg ? 'background:' + st.bg : ''].filter(Boolean).join(';');
          html += '<td' + (css ? ' style="' + css + '"' : '') + '>' + U.escapeHtml(t) + '</td>';
        }
        html += '</tr>';
        cells.push(row);
        lines.push(txt.join('\t'));
      }
      html += '</table>';
      const text = lines.join('\r\n');
      e.clipboardData.setData('text/plain', text);
      e.clipboardData.setData('text/html', html);
      this.clip = { sheet: sh, range: rg, cells, cut, text: text.replace(/\r/g, '') };
      this.render();
      this.app.ui.toast(cut ? 'Kesildi — yapıştırmak için hedefi seçip Ctrl+V' : (rg.r2 - rg.r1 + 1) * (rg.c2 - rg.c1 + 1) + ' hücre kopyalandı', 'info', 1500);
    }

    isGridFocused() {
      const a = document.activeElement;
      return a === this.input || a === document.body || (a && this.host.contains(a));
    }

    onPaste(e) {
      if (this.editing || !this.isGridFocused()) return;
      e.preventDefault();
      const text = (e.clipboardData.getData('text/plain') || '').replace(/\r/g, '');
      if (this.clip && !this.clip.consumed && text.replace(/\n$/, '') === this.clip.text) this.pasteInternal('all');
      else this.pasteText(text);
    }

    pasteInternal(mode = 'all', transpose = false) {
      const clip = this.clip;
      if (!clip) return;
      const sh = this.sheet;
      const s = this.sel;
      const rows = clip.cells.length, cols = clip.cells[0].length;
      const outR = transpose ? cols : rows, outC = transpose ? rows : cols;
      // seçim kopyanın katıysa döşe
      const tileR = (s.r2 - s.r1 + 1) % outR === 0 ? (s.r2 - s.r1 + 1) / outR : 1;
      const tileC = (s.c2 - s.c1 + 1) % outC === 0 ? (s.c2 - s.c1 + 1) / outC : 1;
      this.wb.tx(clip.cut ? 'Taşı' : 'Yapıştır', () => {
        if (clip.cut) {
          for (let r = clip.range.r1; r <= clip.range.r2; r++) for (let c = clip.range.c1; c <= clip.range.c2; c++) this.wb.setCell(clip.sheet, r, c, null);
        }
        for (let tr = 0; tr < tileR; tr++) for (let tc = 0; tc < tileC; tc++)
          for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
            const src = clip.cells[i][j];
            const ii = transpose ? j : i, jj = transpose ? i : j;
            const r = s.r1 + tr * outR + ii, c = s.c1 + tc * outC + jj;
            const dr = r - (clip.range.r1 + i), dc = c - (clip.range.c1 + j);
            const cur = PX.cloneCell(sh.cells.get(U.key(r, c))) || {};
            let out;
            if (mode === 'values') {
              const v = clip.sheet.displayValue(clip.range.r1 + i, clip.range.c1 + j);
              out = Object.assign(cur, { v: v && typeof v === 'object' ? v.e : v, f: undefined });
              if (src && src.st && src.st.nf) out.st = Object.assign({}, cur.st, { nf: src.st.nf });
            } else if (mode === 'formats') out = Object.assign(cur, { st: src && src.st ? Object.assign({}, src.st) : undefined });
            else {
              out = PX.cloneCell(src) || {};
              if (out.f !== undefined && !clip.cut) out.f = F.shiftFormula(out.f, dr, dc);
            }
            this.wb.setCell(sh, r, c, out);
          }
      });
      if (clip.cut) clip.consumed = true;
      this.select(s.r1, s.c1, s.r1 + outR * tileR - 1, s.c1 + outC * tileC - 1, s.r1, s.c1, true);
    }

    pasteText(text) {
      if (!text) return;
      const rows = PX.IO.parseDelimited(text.replace(/\n$/, ''), '\t');
      const sh = this.sheet;
      const s = this.sel;
      const single = rows.length === 1 && rows[0].length === 1;
      this.wb.tx('Yapıştır', () => {
        if (single) {
          for (let r = s.r1; r <= Math.min(s.r2, s.r1 + 9999); r++) for (let c = s.c1; c <= Math.min(s.c2, s.c1 + 200); c++) this.wb.input(sh, r, c, rows[0][0]);
        } else rows.forEach((row, i) => row.forEach((t, j) => this.wb.input(sh, s.r1 + i, s.c1 + j, t)));
      });
      if (!single) this.select(s.r1, s.c1, s.r1 + rows.length - 1, s.c1 + Math.max(...rows.map((r) => r.length)) - 1, s.r1, s.c1, true);
    }
  }

  Grid.HW = HW;
  Grid.HH = HH;
  PX.Grid = Grid;
})();
