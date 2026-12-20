/* Paxcel — veri modeli: çalışma kitabı, sayfalar, geri al / yinele */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const F = PX.F;

  const META_KEYS = ['name', 'colW', 'rowH', 'hiddenRows', 'hiddenCols', 'merges', 'freeze', 'condFormats', 'validations', 'filter', 'charts', 'pivots', 'tabColor', 'rowCount', 'colCount', 'gridlines', 'defColW', 'defRowH'];

  function cloneCell(c) {
    if (!c) return null;
    const o = {};
    if (c.v !== undefined) o.v = c.v;
    if (c.f !== undefined) o.f = c.f;
    if (c.st) o.st = Object.assign({}, c.st, c.st.bd ? { bd: Object.assign({}, c.st.bd) } : {});
    if (c.n !== undefined) o.n = c.n;
    if (c.cv !== undefined) o.cv = c.cv;
    return o;
  }

  class Sheet {
    constructor(name) {
      this.id = U.uid();
      this.name = name;
      this.cells = new Map();
      this.spill = new Map();
      this.spillAnchors = new Map();
      this.colW = {};
      this.rowH = {};
      this.defColW = 96;
      this.defRowH = 24;
      this.hiddenRows = [];
      this.hiddenCols = [];
      this.merges = [];
      this.freeze = { r: 0, c: 0 };
      this.condFormats = [];
      this.validations = [];
      this.filter = null;
      this.charts = [];
      this.pivots = [];
      this.tabColor = null;
      this.gridlines = true;
      this.rowCount = 200;
      this.colCount = 30;
      this.filterHidden = new Set();
      this._hr = null;
      this._hc = null;
      this.extentDirty = true;
      this._ext = { r: -1, c: -1 };
      this.layoutDirty = true;
    }

    get hiddenRowSet() { if (!this._hr) this._hr = new Set(this.hiddenRows); return this._hr; }
    get hiddenColSet() { if (!this._hc) this._hc = new Set(this.hiddenCols); return this._hc; }
    invalidate() { this._hr = null; this._hc = null; this.layoutDirty = true; this.extentDirty = true; }

    isRowHidden(r) { return this.hiddenRowSet.has(r) || this.filterHidden.has(r); }
    isColHidden(c) { return this.hiddenColSet.has(c); }
    colWidth(c) { return this.isColHidden(c) ? 0 : this.colW[c] !== undefined ? this.colW[c] : this.defColW; }
    rowHeight(r) { return this.isRowHidden(r) ? 0 : this.rowH[r] !== undefined ? this.rowH[r] : this.defRowH; }

    extent() {
      if (this.extentDirty) {
        let r = -1, c = -1;
        for (const [k, cell] of this.cells) {
          if (cell.f === undefined && (cell.v === null || cell.v === undefined)) continue;
          const kr = U.keyR(k), kc = U.keyC(k);
          if (kr > r) r = kr;
          if (kc > c) c = kc;
        }
        for (const rg of this.spillAnchors.values()) { if (rg.r2 > r) r = rg.r2; if (rg.c2 > c) c = rg.c2; }
        this._ext = { r, c };
        this.extentDirty = false;
      }
      return this._ext;
    }

    /** İçerik olmayan stil hücreleri dahil tüm kullanılan alan */
    usedBounds() {
      let r = -1, c = -1;
      for (const k of this.cells.keys()) { const kr = U.keyR(k), kc = U.keyC(k); if (kr > r) r = kr; if (kc > c) c = kc; }
      return { r, c };
    }

    getCell(r, c) { return this.cells.get(U.key(r, c)); }

    /** Görüntüleme için hücre değeri (taşan değerler dahil) */
    displayValue(r, c) {
      const k = U.key(r, c);
      const cell = this.cells.get(k);
      if (cell) {
        if (cell.f !== undefined) return cell.r;
        if (cell.v !== null && cell.v !== undefined) return cell.v;
      }
      return this.spill.has(k) ? this.spill.get(k) : null;
    }

    layout() {
      if (this.layoutDirty || !this._lay) {
        const rc = this.rowCount, cc = this.colCount;
        const rowY = new Float64Array(rc + 1), colX = new Float64Array(cc + 1);
        for (let r = 0; r < rc; r++) rowY[r + 1] = rowY[r] + this.rowHeight(r);
        for (let c = 0; c < cc; c++) colX[c + 1] = colX[c] + this.colWidth(c);
        this._lay = { rowY, colX };
        this.layoutDirty = false;
      }
      return this._lay;
    }

    mergeAt(r, c) {
      for (const m of this.merges) if (U.inRange(m, r, c)) return m;
      return null;
    }

    metaSnapshot() {
      const o = {};
      for (const k of META_KEYS) o[k] = U.deepClone(this[k]);
      return o;
    }
    restoreMeta(o) {
      for (const k of META_KEYS) this[k] = U.deepClone(o[k]);
      this.invalidate();
    }

    toJSON() {
      const cells = [];
      for (const [k, cell] of this.cells) {
        const c = cloneCell(cell);
        if (!c || (c.v === undefined && c.f === undefined && !c.st && c.n === undefined)) continue;
        c.k = [U.keyR(k), U.keyC(k)];
        cells.push(c);
      }
      return Object.assign({ id: this.id, cells }, this.metaSnapshot());
    }

    static fromJSON(o) {
      const s = new Sheet(o.name);
      if (o.id) s.id = o.id;
      for (const k of META_KEYS) if (o[k] !== undefined) s[k] = U.deepClone(o[k]);
      for (const c of o.cells || []) {
        const [r, cc] = c.k;
        delete c.k;
        s.cells.set(U.key(r, cc), c);
      }
      const ext = s.usedBounds();
      s.rowCount = Math.max(s.rowCount || 0, ext.r + 50, 200);
      s.colCount = Math.max(s.colCount || 0, ext.c + 10, 30);
      s.invalidate();
      return s;
    }
  }

  class History {
    constructor(wb) { this.wb = wb; this.undoStack = []; this.redoStack = []; this.tx = null; this.depth = 0; }
    begin(label) {
      if (this.tx) { this.depth++; return; }
      this.tx = { label, cells: new Map(), metas: new Map(), sheets: new Map(), wb: null, sel: PX.app && PX.app.grid ? PX.app.grid.snapshotSel() : null };
      this.depth = 0;
    }
    recordCell(sheet, k) {
      const tx = this.tx;
      if (!tx || tx.sheets.has(sheet)) return;
      const id = sheet.id + ':' + k;
      if (!tx.cells.has(id)) tx.cells.set(id, { sheet, k, before: cloneCell(sheet.cells.get(k)) });
    }
    recordMeta(sheet) {
      const tx = this.tx;
      if (!tx || tx.sheets.has(sheet) || tx.metas.has(sheet)) return;
      tx.metas.set(sheet, sheet.metaSnapshot());
    }
    recordSheet(sheet) {
      const tx = this.tx;
      if (!tx || tx.sheets.has(sheet)) return;
      const cells = new Map();
      for (const [k, c] of sheet.cells) cells.set(k, cloneCell(c));
      // bu sayfa için önceden kaydedilen hücre değişikliklerini geri sar
      for (const [id, ch] of tx.cells) if (ch.sheet === sheet) { if (ch.before) cells.set(ch.k, ch.before); else cells.delete(ch.k); tx.cells.delete(id); }
      const meta = tx.metas.get(sheet) || sheet.metaSnapshot();
      tx.metas.delete(sheet);
      tx.sheets.set(sheet, { cells, meta });
    }
    recordWorkbook() {
      const tx = this.tx;
      if (!tx || tx.wb) return;
      tx.wb = { sheets: this.wb.sheets.slice(), active: this.wb.active, names: U.deepClone(this.wb.names) };
    }
    end() {
      if (!this.tx) return;
      if (this.depth > 0) { this.depth--; return; }
      const tx = this.tx;
      this.tx = null;
      if (tx.cells.size || tx.metas.size || tx.sheets.size || tx.wb) {
        this.undoStack.push(tx);
        if (this.undoStack.length > 200) this.undoStack.shift();
        this.redoStack = [];
      }
      this.wb.changed(tx.label);
    }
    apply(tx) {
      // tx'yi uygular ve tersini döndürür
      const inv = { label: tx.label, cells: new Map(), metas: new Map(), sheets: new Map(), wb: null, sel: PX.app && PX.app.grid ? PX.app.grid.snapshotSel() : null };
      if (tx.wb) {
        inv.wb = { sheets: this.wb.sheets.slice(), active: this.wb.active, names: U.deepClone(this.wb.names) };
        this.wb.sheets = tx.wb.sheets.slice();
        this.wb.active = Math.min(tx.wb.active, this.wb.sheets.length - 1);
        this.wb.names = U.deepClone(tx.wb.names) || {};
      }
      for (const [sheet, snap] of tx.sheets) {
        const cells = new Map();
        for (const [k, c] of sheet.cells) cells.set(k, cloneCell(c));
        inv.sheets.set(sheet, { cells, meta: sheet.metaSnapshot() });
        sheet.cells = new Map();
        for (const [k, c] of snap.cells) sheet.cells.set(k, cloneCell(c));
        sheet.restoreMeta(snap.meta);
      }
      for (const [sheet, meta] of tx.metas) {
        inv.metas.set(sheet, sheet.metaSnapshot());
        sheet.restoreMeta(meta);
      }
      for (const [id, ch] of tx.cells) {
        inv.cells.set(id, { sheet: ch.sheet, k: ch.k, before: cloneCell(ch.sheet.cells.get(ch.k)) });
        if (ch.before) ch.sheet.cells.set(ch.k, cloneCell(ch.before));
        else ch.sheet.cells.delete(ch.k);
        ch.sheet.extentDirty = true;
      }
      return inv;
    }
    undo() {
      const tx = this.undoStack.pop();
      if (!tx) return false;
      const inv = this.apply(tx);
      inv.sel = tx.sel;
      this.redoStack.push(inv);
      this.wb.changed('undo', tx.sel);
      return tx.label;
    }
    redo() {
      const tx = this.redoStack.pop();
      if (!tx) return false;
      const inv = this.apply(tx);
      inv.sel = tx.sel;
      this.undoStack.push(inv);
      this.wb.changed('redo');
      return tx.label;
    }
  }

  class Workbook {
    constructor() {
      this.sheets = [new Sheet('Sayfa1')];
      this.active = 0;
      this.names = {};
      this.props = { title: 'Adsız', created: new Date().toISOString() };
      this.history = new History(this);
      this.listeners = [];
      this.dirty = false;
    }
    get sheet() { return this.sheets[this.active]; }
    on(fn) { this.listeners.push(fn); }
    changed(label, sel) {
      PX.E.wb = this;
      PX.E.recalc();
      this.dirty = true;
      for (const fn of this.listeners) fn(label, sel);
    }
    tx(label, fn) {
      this.history.begin(label);
      try { return fn(); } finally { this.history.end(); }
    }

    uniqueSheetName(base) {
      let n = 1, name = base;
      const has = (x) => this.sheets.some((s) => s.name.toLowerCase() === x.toLowerCase());
      if (!has(base) && base !== 'Sayfa') return base;
      while (has((name = base + n))) n++;
      return name;
    }

    /* ---------- hücre işlemleri ---------- */
    ensureSize(sheet, r, c) {
      let ch = false;
      if (r >= sheet.rowCount - 1) { sheet.rowCount = Math.min(U.MAX_ROWS, r + 100); ch = true; }
      if (c >= sheet.colCount - 1) { sheet.colCount = Math.min(U.MAX_COLS, c + 10); ch = true; }
      if (ch) sheet.layoutDirty = true;
    }

    setCell(sheet, r, c, data) {
      const k = U.key(r, c);
      this.history.recordCell(sheet, k);
      if (!data || (data.v === undefined && data.f === undefined && !data.st && data.n === undefined)) sheet.cells.delete(k);
      else {
        const o = {};
        if (data.v !== undefined && data.v !== null) o.v = data.v;
        if (data.f !== undefined) o.f = data.f;
        if (data.st && Object.keys(data.st).length) o.st = data.st;
        if (data.n !== undefined && data.n !== '') o.n = data.n;
        if (data.cv !== undefined) o.cv = data.cv;
        if (o.v === undefined && o.f === undefined && !o.st && o.n === undefined) sheet.cells.delete(k);
        else sheet.cells.set(k, o);
        this.ensureSize(sheet, r, c);
      }
      sheet.extentDirty = true;
    }

    /** Kullanıcının yazdığı metni hücreye uygular */
    input(sheet, r, c, text) {
      const old = sheet.cells.get(U.key(r, c)) || {};
      const st = old.st ? Object.assign({}, old.st) : undefined;
      const data = { st, n: old.n };
      if (typeof text === 'string' && text.length > 1 && (text[0] === '=' || (text[0] === '+' && /^\+[A-Za-z(]/.test(text)))) {
        data.f = text.slice(1).trim();
        // =a1+b1 gibi küçük harfli başvuruları büyüt
        data.f = F.rewrite(data.f, {
          ref: (ref) => ref,
          func: (name) => {
            const fk = U.foldKey(name), d = PX.E.funcs[fk];
            if (d && U.foldKey(d.name) === fk) return d.name;
            if (d && d.tr && U.foldKey(d.tr) === fk) return d.tr;
            return name.toUpperCase();
          },
        });
        // formül sonucu tarih ise otomatik biçim
        if (!st || !st.nf) {
          const fn = /^\s*(TODAY|BUGÜN|NOW|ŞİMDİ|DATE|TARİH|EOMONTH|SERİAY|EDATE|SERİTARİH|WORKDAY|İŞGÜNÜ)\s*\(/i.exec(data.f);
          if (fn) data.st = Object.assign({}, st, { nf: /NOW|ŞİMDİ/i.test(fn[1]) ? 'dd.mm.yyyy hh:mm' : 'dd.mm.yyyy' });
        }
      } else {
        const p = PX.Fmt.parseInput(text, st && st.nf);
        data.v = p.v;
        if (p.nf && (!st || !st.nf || st.nf === 'General')) data.st = Object.assign({}, st, { nf: p.nf });
      }
      this.setCell(sheet, r, c, data);
    }

    patchStyle(sheet, rg, patch) {
      for (let r = rg.r1; r <= rg.r2; r++)
        for (let c = rg.c1; c <= rg.c2; c++) {
          const cell = cloneCell(sheet.cells.get(U.key(r, c))) || {};
          const st = Object.assign({}, cell.st);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined) delete st[k];
            else st[k] = v;
          }
          cell.st = st;
          this.setCell(sheet, r, c, cell);
        }
    }

    clear(sheet, rg, what = 'contents') {
      const ext = sheet.usedBounds();
      const r2 = Math.min(rg.r2, ext.r), c2 = Math.min(rg.c2, ext.c);
      for (let r = rg.r1; r <= r2; r++)
        for (let c = rg.c1; c <= c2; c++) {
          const k = U.key(r, c);
          const cell = sheet.cells.get(k);
          if (!cell) continue;
          if (what === 'all') this.setCell(sheet, r, c, null);
          else if (what === 'formats') this.setCell(sheet, r, c, Object.assign(cloneCell(cell), { st: undefined }));
          else if (what === 'notes') this.setCell(sheet, r, c, Object.assign(cloneCell(cell), { n: undefined }));
          else { const o = cloneCell(cell); delete o.v; delete o.f; delete o.cv; this.setCell(sheet, r, c, o); }
        }
    }

    /* ---------- yapı değişiklikleri ---------- */
    shiftRange(rg, axis, at, n) {
      const k1 = axis === 'r' ? 'r1' : 'c1', k2 = axis === 'r' ? 'r2' : 'c2';
      const o = Object.assign({}, rg);
      if (n > 0) {
        if (o[k1] >= at) o[k1] += n;
        if (o[k2] >= at) o[k2] += n;
      } else {
        const cnt = -n, end = at + cnt - 1;
        const a = o[k1], b = o[k2];
        o[k1] = a < at ? a : a > end ? a - cnt : at;
        o[k2] = b < at ? b : b > end ? b - cnt : at - 1;
        if (o[k2] < o[k1]) return null;
      }
      return o;
    }

    insertDelete(sheet, axis, at, n) {
      // n > 0 ekle, n < 0 sil
      const label = (n > 0 ? 'Ekle' : 'Sil') + (axis === 'r' ? ' satır' : ' sütun');
      this.tx(label, () => {
        this.history.recordSheet(sheet);
        const cnt = Math.abs(n), end = at + cnt - 1;
        const newCells = new Map();
        for (const [k, cell] of sheet.cells) {
          let r = U.keyR(k), c = U.keyC(k);
          const p = axis === 'r' ? r : c;
          if (n < 0 && p >= at && p <= end) continue;
          if (p >= at) { if (axis === 'r') r += n; else c += n; }
          if (r < 0 || c < 0) continue;
          newCells.set(U.key(r, c), cell);
        }
        sheet.cells = newCells;
        // diğer sayfalardaki formüller
        for (const sh of this.sheets) {
          for (const [k, cell] of sh.cells) {
            if (cell.f === undefined) continue;
            const nf = F.adjustFormula(cell.f, sh.name, sheet.name, axis, at, n);
            if (nf !== cell.f) {
              if (sh !== sheet) this.history.recordCell(sh, k);
              sh.cells.set(k, Object.assign(cloneCell(cell), { f: nf }));
            }
          }
        }
        // boyutlar
        const shiftMap = (obj) => {
          const out = {};
          for (const [kk, v] of Object.entries(obj)) {
            const i = +kk;
            if (n < 0 && i >= at && i <= end) continue;
            out[i >= at ? i + n : i] = v;
          }
          return out;
        };
        const shiftList = (arr) => arr.filter((i) => !(n < 0 && i >= at && i <= end)).map((i) => (i >= at ? i + n : i));
        if (axis === 'r') { sheet.rowH = shiftMap(sheet.rowH); sheet.hiddenRows = shiftList(sheet.hiddenRows); sheet.rowCount = Math.max(50, sheet.rowCount + n); }
        else { sheet.colW = shiftMap(sheet.colW); sheet.hiddenCols = shiftList(sheet.hiddenCols); sheet.colCount = Math.max(10, sheet.colCount + n); }
        const sr = (rg) => this.shiftRange(rg, axis, at, n);
        sheet.merges = sheet.merges.map(sr).filter((m) => m && (m.r2 > m.r1 || m.c2 > m.c1));
        sheet.condFormats = sheet.condFormats.map((cf) => { const r = sr(cf.range); return r ? Object.assign({}, cf, { range: r }) : null; }).filter(Boolean);
        sheet.validations = sheet.validations.map((v) => { const r = sr(v.range); return r ? Object.assign({}, v, { range: r }) : null; }).filter(Boolean);
        if (sheet.filter) { const r = sr(sheet.filter.range); sheet.filter = r ? Object.assign({}, sheet.filter, { range: r }) : null; }
        for (const sh of this.sheets)
          for (const ch of sh.charts)
            if ((ch.sheet || sh.name) === sheet.name) { const r = sr(ch.range); if (r) ch.range = r; }
        if (sheet.filter && axis === 'c' && sheet.filter.criteria) {
          const crit = {};
          for (const [kk, v] of Object.entries(sheet.filter.criteria)) { const i = +kk; if (n < 0 && i >= at && i <= end) continue; crit[i >= at ? i + n : i] = v; }
          sheet.filter.criteria = crit;
        }
        sheet.invalidate();
      });
    }

    addSheet(name, at) {
      const s = new Sheet(this.uniqueSheetName(name || 'Sayfa' + (this.sheets.length + 1)));
      this.tx('Sayfa ekle', () => {
        this.history.recordWorkbook();
        this.sheets.splice(at === undefined ? this.sheets.length : at, 0, s);
        this.active = this.sheets.indexOf(s);
      });
      return s;
    }

    removeSheet(idx) {
      if (this.sheets.length <= 1) return false;
      this.tx('Sayfayı sil', () => {
        this.history.recordWorkbook();
        this.sheets.splice(idx, 1);
        this.active = Math.min(this.active, this.sheets.length - 1);
      });
      return true;
    }

    renameSheet(sheet, name) {
      name = name.trim().replace(/[\\/?*[\]:]/g, '');
      if (!name || name === sheet.name) return false;
      if (this.sheets.some((s) => s !== sheet && s.name.toLowerCase() === name.toLowerCase())) return false;
      const old = sheet.name;
      this.tx('Sayfayı yeniden adlandır', () => {
        this.history.recordMeta(sheet);
        for (const sh of this.sheets)
          for (const [k, cell] of sh.cells) {
            if (cell.f === undefined || !cell.f.toLowerCase().includes(old.toLowerCase())) continue;
            const nf = F.renameSheetInFormula(cell.f, old, name);
            if (nf !== cell.f) { this.history.recordCell(sh, k); sh.cells.set(k, Object.assign(cloneCell(cell), { f: nf })); }
          }
        for (const sh of this.sheets) for (const ch of sh.charts) if (ch.sheet === old) { this.history.recordMeta(sh); ch.sheet = name; }
        sheet.name = name;
      });
      return true;
    }

    moveSheet(from, to) {
      this.tx('Sayfayı taşı', () => {
        this.history.recordWorkbook();
        const [s] = this.sheets.splice(from, 1);
        this.sheets.splice(to, 0, s);
        this.active = this.sheets.indexOf(s);
      });
    }

    duplicateSheet(idx) {
      const src = this.sheets[idx];
      const s = Sheet.fromJSON(JSON.parse(JSON.stringify(src.toJSON())));
      s.id = U.uid();
      s.name = this.uniqueSheetName(src.name + ' (2)');
      s.charts.forEach((c) => (c.id = U.uid()));
      this.tx('Sayfayı çoğalt', () => {
        this.history.recordWorkbook();
        this.sheets.splice(idx + 1, 0, s);
        this.active = idx + 1;
      });
    }

    toJSON() {
      return { sheets: this.sheets.map((s) => s.toJSON()), active: this.active, names: this.names, props: this.props };
    }

    static fromJSON(o) {
      const wb = new Workbook();
      wb.sheets = o.sheets.map(Sheet.fromJSON);
      if (!wb.sheets.length) wb.sheets = [new Sheet('Sayfa1')];
      wb.active = Math.min(o.active || 0, wb.sheets.length - 1);
      wb.names = o.names || {};
      wb.props = Object.assign(wb.props, o.props || {});
      return wb;
    }
  }

  PX.Sheet = Sheet;
  PX.Workbook = Workbook;
  PX.cloneCell = cloneCell;
})();
