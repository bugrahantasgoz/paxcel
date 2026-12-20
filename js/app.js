/* Paxcel — uygulama: başlatma, komutlar, kısayollar, dosya işlemleri, otomatik kayıt, şablonlar */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const Fmt = PX.Fmt;
  const IO = PX.IO;

  const app = {
    wb: null, grid: null, ui: null, charts: null, features: PX.Features, formulaBar: null,
    fileHandle: null, fileName: null, showFormulas: false, painter: null,

    /* ======================= Başlatma ======================= */
    async init() {
      PX.app = app;
      PX.Features.app = app;
      PX.Pivot.app = app;
      const savedTheme = localStorage.getItem('px-theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = savedTheme || (prefersDark ? 'dark' : 'light');
      Fmt.settings.locale = localStorage.getItem('px-locale') || 'tr';

      this.ui = new PX.UI(this);
      this.setWorkbook(new PX.Workbook(), { silent: true });
      this.grid = new PX.Grid(this, document.getElementById('grid-host'));
      this.charts = new PX.Charts(this);
      this.ui.buildRibbon();
      this.ui.buildFormulaBar();
      this.bindGlobal();
      this.grid.on('select', () => this.onSelect());
      this.afterLoad();

      // dosya ile açıldıysa (masaüstü uygulaması ya da PWA dosya ilişkilendirmesi)
      let launched = false;
      if (window.paxDesktop) {
        launched = await this.initDesktop();
      }
      if ('launchQueue' in window) {
        window.launchQueue.setConsumer(async (params) => {
          if (!params.files || !params.files.length) return;
          launched = true;
          const h = params.files[0];
          const file = await h.getFile();
          await this.loadFile(file, h);
        });
      }
      // çökme / kapanma sonrası kurtarma
      setTimeout(() => { if (!launched) this.offerRecovery(); }, 300);
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
      document.getElementById('app').classList.remove('loading');
      this.grid.focus();
    },

    setWorkbook(wb, opts = {}) {
      this.wb = wb;
      PX.E.wb = wb;
      wb.on((label, sel) => this.onChange(label, sel));
      PX.E.recalc();
      wb.dirty = false;
      if (!opts.silent && this.grid) this.afterLoad();
    },

    afterLoad() {
      const wb = this.wb;
      this.ui.statusHint('');
      for (const sh of wb.sheets) { PX.Features.applyFilters(sh); sh.invalidate(); }
      if (this.charts) this.charts.rebuildAll();
      this.grid.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
      this.grid.scroller.scrollTop = 0;
      this.grid.scroller.scrollLeft = 0;
      this.grid.updateSpacer();
      this.grid.render();
      this.ui.buildTabs();
      this.onSelect();
      this.updateTitle();
    },

    onChange(label, sel) {
      const sh = this.wb.sheet;
      if (sel && sel.sheet !== undefined && sel.sheet !== this.wb.active && this.wb.sheets[sel.sheet]) this.wb.active = sel.sheet;
      if (this.wb.active >= this.wb.sheets.length) this.wb.active = this.wb.sheets.length - 1;
      for (const s of this.wb.sheets) if (s.filter) PX.Features.applyFilters(s);
      void sh;
      this.grid.updateSpacer();
      if (sel && sel.sel) { const s = sel.sel; this.grid.select(s.r1, s.c1, s.r2, s.c2, s.ar, s.ac); }
      this.grid.render();
      this.charts.refresh();
      this.ui.buildTabs();
      this.onSelect();
      this.updateTitle();
      this.scheduleAutosave();
    },

    onSelect() {
      this.ui.updateNameBox();
      this.formulaBar && this.formulaBar.sync();
      this.ui.updateStatus();
      this.ui.syncRibbon();
      this.schedulePanel();
    },

    schedulePanel() {
      clearTimeout(this._panelT);
      this._panelT = setTimeout(() => this.ui.updatePanel(), 60);
    },

    onEditStart() { document.getElementById('fx-input').classList.add('editing'); this.schedulePanel(); },
    onEditEnd() { document.getElementById('fx-input').classList.remove('editing'); this.formulaBar.sync(); this.schedulePanel(); },
    onZoom(z) { document.getElementById('zoom-val').textContent = Math.round(z * 100) + '%'; document.getElementById('zoom-range').value = Math.round(z * 100); },

    showSheet(i) {
      if (i < 0 || i >= this.wb.sheets.length) return;
      if (this.grid.editing && !this.grid.isFormulaEditing()) this.grid.commitEdit();
      this.wb.active = i;
      const sh = this.wb.sheet;
      sh.invalidate();
      PX.Features.applyFilters(sh);
      this.grid.updateSpacer();
      if (!this.grid.editing) {
        this.grid.scroller.scrollTop = 0;
        this.grid.scroller.scrollLeft = 0;
        this.grid.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
      }
      this.grid.render();
      this.ui.buildTabs();
      this.onSelect();
    },

    updateTitle() {
      const name = this.fileName || this.wb.props.title || 'Adsız';
      document.title = (this.wb.dirty ? '• ' : '') + name + ' — Paxcel';
      const el = document.getElementById('doc-title');
      if (el && document.activeElement !== el) el.value = name.replace(/\.paxcel$/i, '');
      document.getElementById('save-state').textContent = this.wb.dirty ? 'Kaydedilmedi' : this.fileHandle || this.fileName ? 'Kaydedildi' : '';
      if (window.paxDesktop) window.paxDesktop.setDirty(this.wb.dirty);
    },

    /* ======================= Biçim yardımcıları ======================= */
    sel() { return this.grid.sel; },
    selRange() {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      // tüm satır/sütun seçimlerinde kullanılan alanla sınırla (performans)
      const ext = sh.usedBounds();
      return { r1: s.r1, c1: s.c1, r2: s.r2 >= sh.rowCount - 1 ? Math.max(s.r1, ext.r) : s.r2, c2: s.c2 >= sh.colCount - 1 ? Math.max(s.c1, ext.c) : s.c2 };
    },

    style(patch) {
      const sh = this.wb.sheet;
      const rg = this.selRange();
      this.wb.tx('Biçim', () => this.wb.patchStyle(sh, rg, patch));
    },

    toggleStyle(k) {
      const s = this.grid.sel;
      const cell = this.wb.sheet.cells.get(U.key(s.ar, s.ac));
      const on = cell && cell.st && cell.st[k];
      this.style({ [k]: on ? null : true });
    },

    toggleValue(k, v) {
      const s = this.grid.sel;
      const cell = this.wb.sheet.cells.get(U.key(s.ar, s.ac));
      const on = cell && cell.st && cell.st[k] === v;
      this.style({ [k]: on ? null : v });
    },

    borders(mode) {
      const sh = this.wb.sheet;
      const rg = this.selRange();
      const line = mode === 'thickOuter' ? 'medium|#202124' : 'thin|#5f6368';
      this.wb.tx('Kenarlık', () => {
        for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
          const cell = PX.cloneCell(sh.cells.get(U.key(r, c))) || {};
          const st = Object.assign({}, cell.st);
          let bd = Object.assign({}, st.bd);
          if (mode === 'none') bd = {};
          else if (mode === 'all') bd = { t: line, b: line, l: line, r: line };
          else if (mode === 'outer' || mode === 'thickOuter') {
            if (r === rg.r1) bd.t = line;
            if (r === rg.r2) bd.b = line;
            if (c === rg.c1) bd.l = line;
            if (c === rg.c2) bd.r = line;
          } else if (mode === 'bottom' && r === rg.r2) bd.b = line;
          else if (mode === 'doubleBottom' && r === rg.r2) bd.b = 'medium|#202124';
          else if (mode === 'top' && r === rg.r1) bd.t = line;
          else if (mode === 'left' && c === rg.c1) bd.l = line;
          else if (mode === 'right' && c === rg.c2) bd.r = line;
          if (Object.keys(bd).length) st.bd = bd; else delete st.bd;
          cell.st = st;
          this.wb.setCell(sh, r, c, cell);
        }
      });
    },

    changeDecimals(delta) {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      const cell = sh.cells.get(U.key(s.ar, s.ac));
      let code = (cell && cell.st && cell.st.nf) || 'General';
      const v = sh.displayValue(s.ar, s.ac);
      if (code === 'General' || code === '@') {
        const dec = typeof v === 'number' && !Number.isInteger(v) ? Math.min(9, (String(v).split('.')[1] || '').length) : 0;
        code = dec ? '0.' + '0'.repeat(dec) : '0';
      }
      code = code.split(';').map((sec) => {
        if (delta > 0) return /\.0+/.test(sec) ? sec.replace(/(\.0+)/, '$10') : sec.replace(/0(?![^"]*"[^"]*$)(?!.*0)/, '0.0');
        return sec.replace(/\.(0+)/, (m, z) => (z.length > 1 ? '.' + z.slice(1) : ''));
      }).join(';');
      this.style({ nf: code });
    },

    autoFunc(name) {
      const g = this.grid;
      const sh = this.wb.sheet;
      const s = g.sel;
      const tr = Fmt.settings.locale === 'tr';
      const meta = PX.E.meta.find((m) => m.name === name);
      const fn = tr && meta ? meta.tr : name;
      if (s.r1 !== s.r2 || s.c1 !== s.c2) {
        // seçimin altına her sütun için
        const rg = this.selRange();
        this.wb.tx('Otomatik ' + fn, () => {
          for (let c = rg.c1; c <= rg.c2; c++) {
            let any = false;
            for (let r = rg.r1; r <= rg.r2; r++) if (typeof sh.displayValue(r, c) === 'number') { any = true; break; }
            if (any) this.wb.input(sh, rg.r2 + 1, c, '=' + fn + '(' + U.addr(rg.r1, c) + ':' + U.addr(rg.r2, c) + ')');
          }
        });
        g.select(rg.r2 + 1, rg.c1, rg.r2 + 1, rg.c2);
        return;
      }
      // tek hücre: üstteki (yoksa soldaki) sayı bloğunu bul
      const isNum = (r, c) => r >= 0 && c >= 0 && typeof sh.displayValue(r, c) === 'number';
      let ref = null;
      if (isNum(s.ar - 1, s.ac)) {
        let r = s.ar - 1;
        while (r - 1 >= 0 && (isNum(r - 1, s.ac) || (sh.displayValue(r - 1, s.ac) === null && isNum(r - 2, s.ac)))) r--;
        ref = U.addr(r, s.ac) + ':' + U.addr(s.ar - 1, s.ac);
      } else if (isNum(s.ar, s.ac - 1)) {
        let c = s.ac - 1;
        while (c - 1 >= 0 && isNum(s.ar, c - 1)) c--;
        ref = U.addr(s.ar, c) + ':' + U.addr(s.ar, s.ac - 1);
      }
      g.startEdit('=' + fn + '(' + (ref || ''));
      if (ref) {
        const inp = g.input;
        inp.value = '=' + fn + '(' + ref + ')';
        inp.setSelectionRange(fn.length + 2, inp.value.length - 1);
        g.onEditorInput();
      }
      if (g.editing) g.editing.quick = false;
    },

    insertFunctionText(name) {
      const g = this.grid;
      if (g.editing && g.isFormulaEditing()) {
        const inp = g.input, pos = inp.selectionStart;
        inp.value = inp.value.slice(0, pos) + name + '(' + inp.value.slice(inp.selectionEnd);
        inp.setSelectionRange(pos + name.length + 1, pos + name.length + 1);
        g.onEditorInput();
        inp.focus();
        return;
      }
      if (g.editing) g.commitEdit();
      g.startEdit('=' + name + '(');
      if (g.editing) g.editing.quick = true;
    },

    clear(what) {
      const sh = this.wb.sheet;
      const rg = this.selRange();
      this.wb.tx('Temizle', () => this.wb.clear(sh, rg, what));
    },

    insertDelete(axis, del) {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      const at = axis === 'r' ? s.r1 : s.c1;
      const n = axis === 'r' ? s.r2 - s.r1 + 1 : s.c2 - s.c1 + 1;
      const capped = Math.min(n, axis === 'r' ? 10000 : 500);
      this.wb.insertDelete(sh, axis, at, del ? -capped : capped);
      const what = axis === 'r' ? 'satır' : 'sütun';
      this.ui.toast(capped + ' ' + what + (del ? ' silindi' : ' eklendi'), 'info', 1500);
    },

    insertDate(now) {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      this.wb.tx('Tarih ekle', () => {
        const old = sh.cells.get(U.key(s.ar, s.ac));
        const st = Object.assign({}, old && old.st, { nf: now ? 'hh:mm' : 'dd.mm.yyyy' });
        const v = now ? U.nowSerial() % 1 : U.todaySerial();
        this.wb.setCell(sh, s.ar, s.ac, Object.assign(PX.cloneCell(old) || {}, { v, f: undefined, st }));
      });
    },

    /* --- biçim boyacısı --- */
    startPainter() {
      if (this.painter) { this.painter = null; this.ui.syncRibbon(); document.body.classList.remove('painting'); return; }
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      const rows = [];
      for (let r = s.r1; r <= Math.min(s.r2, s.r1 + 199); r++) {
        const row = [];
        for (let c = s.c1; c <= Math.min(s.c2, s.c1 + 49); c++) { const cell = sh.cells.get(U.key(r, c)); row.push(cell && cell.st ? U.deepClone(cell.st) : null); }
        rows.push(row);
      }
      this.painter = { rows };
      const host = this.grid.host;
      const up = (ev) => {
        if (!this.painter) { document.removeEventListener("mouseup", up); return; }
        if (!host.contains(ev.target)) return;
        document.removeEventListener("mouseup", up);
        setTimeout(() => this.applyPainter(), 0);
      };
      document.addEventListener("mouseup", up);
      document.body.classList.add('painting');
      this.ui.syncRibbon();
      this.ui.statusHint('Biçim boyacısı: biçimi uygulamak istediğiniz hücreleri seçin (Esc ile iptal)');
    },

    applyPainter() {
      const p = this.painter;
      if (!p) return;
      this.painter = null;
      document.body.classList.remove('painting');
      this.ui.statusHint('');
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const pr = p.rows.length, pc = p.rows[0].length;
      const r2 = Math.max(s.r2, s.r1 + pr - 1), c2 = Math.max(s.c2, s.c1 + pc - 1);
      this.wb.tx('Biçim boyacısı', () => {
        for (let r = s.r1; r <= Math.min(r2, s.r1 + 9999); r++) for (let c = s.c1; c <= Math.min(c2, s.c1 + 200); c++) {
          const st = p.rows[(r - s.r1) % pr][(c - s.c1) % pc];
          const cell = PX.cloneCell(sh.cells.get(U.key(r, c))) || {};
          cell.st = st ? U.deepClone(st) : undefined;
          this.wb.setCell(sh, r, c, cell);
        }
      });
      this.ui.syncRibbon();
    },

    /* --- pano --- */
    clipboardCmd(kind) {
      this.grid.focus();
      try {
        if (!document.execCommand(kind)) throw new Error();
      } catch (e) {
        this.ui.toast('Tarayıcı izin vermedi; Ctrl+' + (kind === 'copy' ? 'C' : 'X') + ' kullanın', 'warn');
      }
    },

    async pasteCmd(mode, transpose) {
      const g = this.grid;
      g.focus();
      let text = null;
      try { text = navigator.clipboard && navigator.clipboard.readText ? await navigator.clipboard.readText() : null; } catch (e) { text = null; }
      const norm = text === null ? null : text.replace(/\r/g, '').replace(/\n$/, '');
      const internal = g.clip && !g.clip.consumed && (norm === null || norm === g.clip.text);
      if (internal) { g.pasteInternal(mode || 'all', !!transpose); return; }
      if (text === null) { this.ui.toast('Panoya erişilemedi; Ctrl+V kullanın', 'warn'); return; }
      if (mode === 'formats') { this.ui.toast('Biçim yapıştırma yalnızca Paxcel içinden kopyalanan hücrelerde çalışır', 'info'); return; }
      g.pasteText(text);
    },

    /* --- hızlı analiz --- */
    quickTotals() {
      const sh = this.wb.sheet;
      const rg = PX.Features.targetRange();
      const header = PX.Features.looksLikeHeader(sh, rg);
      const r0 = rg.r1 + (header ? 1 : 0);
      const at = rg.r2 + 1;
      const tr = Fmt.settings.locale === 'tr';
      this.wb.tx('Toplam satırı', () => {
        let labeled = false;
        for (let c = rg.c1; c <= rg.c2; c++) {
          let num = false;
          for (let r = r0; r <= rg.r2; r++) if (typeof sh.displayValue(r, c) === 'number') { num = true; break; }
          if (num) {
            this.wb.input(sh, at, c, '=' + (tr ? 'TOPLA' : 'SUM') + '(' + U.addr(r0, c) + ':' + U.addr(rg.r2, c) + ')');
            const src = sh.cells.get(U.key(r0, c));
            this.wb.patchStyle(sh, { r1: at, c1: c, r2: at, c2: c }, { b: true, nf: src && src.st && src.st.nf, bd: { t: 'thin|#5f6368' } });
          } else if (!labeled) {
            this.wb.input(sh, at, c, 'Toplam');
            this.wb.patchStyle(sh, { r1: at, c1: c, r2: at, c2: c }, { b: true, bd: { t: 'thin|#5f6368' } });
            labeled = true;
          }
        }
      });
      this.grid.select(at, rg.c1, at, rg.c2);
    },

    quickCF(type) {
      const sh = this.wb.sheet;
      const s = this.selRange();
      const rule = { range: s, type };
      if (type === 'top') Object.assign(rule, { v1: '10', style: { bg: '#e6f4ea', fc: '#137333' } });
      if (type === 'dup') Object.assign(rule, { style: { bg: '#fce8e6', fc: '#c5221f' } });
      PX.CF.add(rule);
      void sh;
    },

    filterByValue() {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const v = sh.displayValue(s.ar, s.ac);
      const cell = sh.cells.get(U.key(s.ar, s.ac));
      const text = Fmt.format(v, cell && cell.st && cell.st.nf).text;
      if (!sh.filter || !U.inRange(sh.filter.range, s.ar, s.ac)) {
        if (sh.filter) PX.Features.toggleFilter();
        const rg = PX.Features.currentRegion(sh, s.ar, s.ac);
        this.wb.tx('Filtre', () => { this.wb.history.recordMeta(sh); sh.filter = { range: rg, criteria: {} }; });
      }
      PX.Features.setFilterCriteria(s.ac, { type: 'values', values: [text] });
      this.ui.toast('"' + text + '" değerine göre filtrelendi', 'info');
    },

    toggleDark() {
      const dark = document.documentElement.dataset.theme !== 'dark';
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      localStorage.setItem('px-theme', dark ? 'dark' : 'light');
      this.grid.readTheme();
      this.grid.render();
      this.charts.rebuildAll();
      this.syncDesktopTheme();
    },

    toggleLocale() {
      const tr = Fmt.settings.locale === 'tr';
      Fmt.settings.locale = tr ? 'en' : 'tr';
      localStorage.setItem('px-locale', Fmt.settings.locale);
      this.grid.render();
      this.onSelect();
      this.ui.toast(tr ? 'Sayı biçimi: İngilizce (1,234.56) — fonksiyon önerileri İngilizce' : 'Sayı biçimi: Türkçe (1.234,56) — fonksiyon önerileri Türkçe', 'info', 3500);
    },

    /* ======================= Komutlar ======================= */
    commands() {
      const F = PX.Features;
      const ui = this.ui;
      const c = (label, icon, run, keys, kw) => ({ label, icon, run, keys, kw });
      return {
        new: c('Yeni çalışma kitabı', 'file-plus', () => this.newFile(), 'Ctrl+N', 'boş'),
        open: c('Dosya aç (.paxcel, .xlsx, .csv)', 'folder-open', () => this.openDialog(), 'Ctrl+O', 'excel'),
        save: c('Kaydet', 'save', () => this.save(), 'Ctrl+S'),
        saveAs: c('Farklı kaydet', 'save-all', () => this.save(true), 'Ctrl+Shift+S'),
        exportXlsx: c('Excel olarak kaydet (.xlsx)', 'file-spreadsheet', () => this.exportXlsx(), '', 'dışa aktar xlsx'),
        exportCsv: c('CSV olarak kaydet', 'file-text', () => this.exportCsv(), '', 'dışa aktar'),
        importCsv: c('CSV içe aktar', 'file-down', () => this.openDialog(), '', 'metin'),
        print: c('Yazdır / PDF', 'printer', () => this.print(), 'Ctrl+P', 'pdf'),
        templates: c('Şablondan başla', 'layout-template', () => this.templatesDialog(), '', 'bütçe stok not'),
        undo: c('Geri al', 'undo-2', () => this.undo(), 'Ctrl+Z'),
        redo: c('Yinele', 'redo-2', () => this.redo(), 'Ctrl+Y'),
        copy: c('Kopyala', 'copy', () => this.clipboardCmd('copy'), 'Ctrl+C'),
        cut: c('Kes', 'scissors', () => this.clipboardCmd('cut'), 'Ctrl+X'),
        paste: c('Yapıştır', 'clipboard-paste', () => this.pasteCmd('all'), 'Ctrl+V'),
        pasteValues: c('Yalnızca değerleri yapıştır', 'clipboard-type', () => this.pasteCmd('values'), 'Ctrl+Shift+V'),
        pasteFormats: c('Yalnızca biçimleri yapıştır', 'paintbrush', () => this.pasteCmd('formats')),
        pasteTranspose: c('Satır/sütun değiştirerek yapıştır', 'flip-horizontal-2', () => this.pasteCmd('all', true), '', 'transpoze devrik'),
        formatPainter: c('Biçim boyacısı', 'paintbrush', () => this.startPainter()),
        bold: c('Kalın', 'bold', () => this.toggleStyle('b'), 'Ctrl+B'),
        italic: c('İtalik', 'italic', () => this.toggleStyle('i'), 'Ctrl+I'),
        underline: c('Altı çizili', 'underline', () => this.toggleStyle('u'), 'Ctrl+U'),
        strike: c('Üstü çizili', 'strikethrough', () => this.toggleStyle('s'), 'Ctrl+5'),
        alignLeft: c('Sola hizala', 'align-left', () => this.toggleValue('ha', 'left')),
        alignCenter: c('Ortala', 'align-center', () => this.toggleValue('ha', 'center')),
        alignRight: c('Sağa hizala', 'align-right', () => this.toggleValue('ha', 'right')),
        vTop: c('Üste hizala', 'arrow-up-to-line', () => this.toggleValue('va', 'top')),
        vMiddle: c('Dikey ortala', 'fold-vertical', () => this.toggleValue('va', 'middle')),
        vBottom: c('Alta hizala', 'arrow-down-to-line', () => this.toggleValue('va', 'bottom')),
        wrap: c('Metni kaydır', 'wrap-text', () => this.toggleStyle('wrap')),
        merge: c('Birleştir ve ortala', 'merge', () => F.toggleMerge()),
        fmtCurrency: c('Para birimi biçimi (₺)', 'turkish-lira', () => this.style({ nf: '#,##0.00 "₺"' }), '', 'tl lira'),
        fmtPercent: c('Yüzde biçimi', 'percent', () => this.style({ nf: '0%' }), 'Ctrl+Shift+5'),
        fmtThousands: c('Binlik ayırıcı', 'hash', () => this.style({ nf: '#,##0.00' })),
        fmtDate: c('Tarih biçimi', 'calendar', () => this.style({ nf: 'dd.mm.yyyy' })),
        decInc: c('Ondalık artır', 'decimals-arrow-right', () => this.changeDecimals(1)),
        decDec: c('Ondalık azalt', 'decimals-arrow-left', () => this.changeDecimals(-1)),
        cellFormat: c('Hücre biçimi…', 'hash', () => ui.customFormatDialog(), 'Ctrl+1', 'sayı biçimi'),
        condFormat: c('Koşullu biçimlendirme', 'swatch-book', () => ui.condFormatDialog(), '', 'renk kural'),
        formatTable: c('Tablo olarak biçimlendir', 'table', () => F.formatAsTable(), 'Ctrl+T'),
        insertRow: c('Satır ekle', 'between-horizontal-start', () => this.insertDelete('r', false)),
        deleteRow: c('Satır sil', 'between-horizontal-end', () => this.insertDelete('r', true)),
        insertCol: c('Sütun ekle', 'between-vertical-start', () => this.insertDelete('c', false)),
        deleteCol: c('Sütun sil', 'between-vertical-end', () => this.insertDelete('c', true)),
        autosum: c('Otomatik toplam', 'sigma', () => this.autoFunc('SUM'), 'Alt+=', 'topla'),
        sortAsc: c('A → Z sırala', 'arrow-down-a-z', () => F.quickSort(true), '', 'artan'),
        sortDesc: c('Z → A sırala', 'arrow-down-z-a', () => F.quickSort(false), '', 'azalan'),
        sortCustom: c('Özel sıralama (çok düzeyli)', 'arrow-up-down', () => ui.sortDialog()),
        filter: c('Filtre aç/kapat', 'filter', () => F.toggleFilter(), 'Ctrl+Shift+L'),
        filterByValue: c('Bu değere göre filtrele', 'filter', () => this.filterByValue()),
        find: c('Bul', 'search', () => ui.findDialog(false), 'Ctrl+F', 'ara'),
        replace: c('Değiştir', 'replace', () => ui.findDialog(true), 'Ctrl+H'),
        chartColumn: c('Sütun grafiği ekle', 'chart-column', () => this.charts.insert('column'), '', 'grafik'),
        chartBar: c('Çubuk grafiği ekle', 'chart-bar', () => this.charts.insert('bar'), '', 'grafik'),
        chartLine: c('Çizgi grafiği ekle', 'chart-line', () => this.charts.insert('line'), '', 'grafik'),
        chartArea: c('Alan grafiği ekle', 'chart-area', () => this.charts.insert('area'), '', 'grafik'),
        chartPie: c('Pasta grafiği ekle', 'chart-pie', () => this.charts.insert('pie'), '', 'grafik daire'),
        chartScatter: c('Dağılım grafiği ekle', 'chart-scatter', () => this.charts.insert('scatter'), '', 'grafik'),
        pivot: c('Özet tablo oluştur', 'table-2', () => PX.Pivot.dialog(), '', 'pivot'),
        refreshPivots: c('Özet tabloları yenile', 'refresh-cw', () => PX.Pivot.refreshAll(), '', 'pivot'),
        insertFunction: c('Fonksiyon ekle', 'square-function', () => ui.functionDialog(), 'Shift+F3', 'formül'),
        wizard: c('Formül sihirbazı', 'wand-sparkles', () => ui.wizardDialog(), '', 'düşeyara eğer etopla yardım'),
        note: c('Not ekle / düzenle', 'sticky-note', () => ui.noteDialog(), 'Shift+F2', 'yorum'),
        insertToday: c('Bugünün tarihini ekle', 'calendar', () => this.insertDate(false), 'Ctrl+;'),
        insertNow: c('Şu anki saati ekle', 'clock', () => this.insertDate(true), 'Ctrl+Shift+;'),
        evalFormula: c('Formülü adım adım çöz', 'list-tree', () => { if (!ui.panelOpen) this.run('togglePanel'); ui.updatePanel(); }),
        traceDeps: c('Bağımlıları göster', 'waypoints', () => { if (!ui.panelOpen) this.run('togglePanel'); ui.updatePanel(); }),
        showFormulas: c('Formülleri göster / gizle', 'code', () => { this.showFormulas = !this.showFormulas; this.grid.render(); ui.syncRibbon(); }, 'Ctrl+`'),
        names: c('Adlandırılmış aralıklar', 'tag', () => ui.namesDialog()),
        dedupe: c('Yinelenenleri kaldır', 'copy-minus', () => ui.dedupeDialog(), '', 'tekrar'),
        validation: c('Veri doğrulama / açılır liste', 'list-checks', () => ui.validationDialog(), '', 'dropdown'),
        splitText: c('Metni sütunlara böl', 'columns-3', () => ui.splitDialog(), '', 'ayır'),
        trim: c('Boşlukları temizle', 'remove-formatting', () => F.trimSpaces(), '', 'kırp'),
        toNumber: c('Metni sayıya çevir', 'binary', () => F.textToNumber()),
        removeEmpty: c('Boş satırları sil', 'rows-3', () => F.removeEmptyRows()),
        upper: c('BÜYÜK HARFE çevir', 'case-upper', () => F.toUpper()),
        lower: c('küçük harfe çevir', 'case-lower', () => F.toLower()),
        proper: c('Kelime Başlarını Büyüt', 'case-sensitive', () => F.toProper()),
        fillBlanks: c('Boş hücreleri üsttekiyle doldur', 'arrow-down-to-dot', () => F.fillBlanksFromAbove()),
        fillDown: c('Aşağı doldur', 'arrow-down', () => F.fillDirection('down'), 'Ctrl+D'),
        fillRight: c('Sağa doldur', 'arrow-right', () => F.fillDirection('right'), 'Ctrl+R'),
        freezeRow: c('İlk satırı dondur', 'panel-top', () => F.freeze('row')),
        freezeCol: c('İlk sütunu dondur', 'panel-left', () => F.freeze('col')),
        freezeSel: c('Seçime göre dondur', 'grid-2x2', () => F.freeze('sel')),
        unfreeze: c('Bölmeleri çöz', 'square', () => F.freeze('none')),
        gridlines: c('Kılavuz çizgilerini göster/gizle', 'grid-3x3', () => { const sh = this.wb.sheet; this.wb.tx('Kılavuz çizgileri', () => { this.wb.history.recordMeta(sh); sh.gridlines = !sh.gridlines; }); }),
        togglePanel: c('Akıllı paneli aç/kapat', 'panel-right', () => { ui.panelOpen = !ui.panelOpen; localStorage.setItem('px-panel', ui.panelOpen ? '1' : '0'); ui.updatePanel(); ui.syncRibbon(); setTimeout(() => this.grid.render(), 0); }, 'F1'),
        darkMode: c('Karanlık / aydınlık mod', 'moon', () => this.toggleDark(), '', 'tema gece'),
        zoomIn: c('Yakınlaştır', 'zoom-in', () => this.grid.setZoom(this.grid.zoom + 0.1)),
        zoomOut: c('Uzaklaştır', 'zoom-out', () => this.grid.setZoom(this.grid.zoom - 0.1)),
        zoom100: c('Yakınlaştırma %100', 'scan', () => this.grid.setZoom(1)),
        locale: c('Sayı biçimi dili: TR/EN', 'languages', () => this.toggleLocale(), '', 'ondalık virgül'),
        shortcuts: c('Klavye kısayolları', 'keyboard', () => ui.shortcutsDialog()),
        palette: c('Komut ara', 'command', () => ui.palette(), 'Ctrl+K'),
        totals: c('Toplam satırı ekle', 'sigma', () => this.quickTotals()),
        qaBars: c('Veri çubukları ekle', 'chart-bar', () => this.quickCF('bar')),
        qaScale: c('Renk skalası ekle', 'palette', () => this.quickCF('scale')),
        qaTop: c('En yüksek 10 değeri vurgula', 'trophy', () => this.quickCF('top')),
        qaDup: c('Yinelenen değerleri vurgula', 'copy', () => this.quickCF('dup')),
        selectAll: c('Tümünü seç', 'square-dashed-mouse-pointer', () => this.grid.selectAll(), 'Ctrl+A'),
        about: c('Paxcel hakkında', 'info', () => this.about()),
      };
    },

    run(id, ...a) {
      if (!this._cmds) this._cmds = this.commands();
      const c = this._cmds[id];
      if (!c) { console.warn('Bilinmeyen komut', id); return; }
      if (this.grid.editing && !['palette', 'insertFunction', 'togglePanel', 'wizard'].includes(id)) {
        if (!this.grid.commitEdit()) return;
      }
      try { c.run(...a); } catch (e) { console.error(e); this.ui.toast('Hata: ' + e.message, 'error', 5000); }
    },

    commandList() {
      if (!this._cmds) this._cmds = this.commands();
      return Object.entries(this._cmds).map(([id, c]) => Object.assign({ id }, c, { run: () => this.run(id) }));
    },

    undo() {
      if (this.grid.editing) this.grid.cancelEdit();
      const l = this.wb.history.undo();
      this.ui.toast(l ? 'Geri alındı: ' + l : 'Geri alınacak işlem yok', 'info', 1200);
    },
    redo() {
      const l = this.wb.history.redo();
      this.ui.toast(l ? 'Yinelendi: ' + l : 'Yinelenecek işlem yok', 'info', 1200);
    },

    /** Izgara odaklıyken klavye kısayolları (true dönerse işlendi) */
    shortcuts(e) {
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const map = [];
      if (ctrl && !e.shiftKey && !e.altKey) map.push(['s', 'save'], ['o', 'open'], ['n', 'new'], ['z', 'undo'], ['y', 'redo'], ['b', 'bold'], ['i', 'italic'], ['u', 'underline'], ['5', 'strike'], ['f', 'find'], ['h', 'replace'], ['k', 'palette'], ['d', 'fillDown'], ['r', 'fillRight'], ['a', 'selectAll'], [';', 'insertToday'], ['1', 'cellFormat'], ['t', 'formatTable'], ['p', 'print'], ['`', 'showFormulas'], ['"', 'showFormulas']);
      if (ctrl && e.shiftKey) map.push(['s', 'saveAs'], ['l', 'filter'], ['v', 'pasteValues'], ['z', 'redo'], ['%', 'fmtPercent'], ['5', 'fmtPercent'], [':', 'insertNow'], [';', 'insertNow']);
      if (e.altKey && !ctrl && (e.key === '=' || e.key === '0' && e.shiftKey)) { this.run('autosum'); return true; }
      if (!ctrl && e.key === 'F1') { this.run('togglePanel'); return true; }
      if (!ctrl && e.shiftKey && e.key === 'F3') { this.run('insertFunction'); return true; }
      if (!ctrl && e.shiftKey && e.key === 'F2') { this.run('note'); return true; }
      if (e.key === 'Escape' && this.painter) { this.painter = null; document.body.classList.remove('painting'); this.ui.statusHint(''); this.ui.syncRibbon(); return true; }
      if (ctrl && e.key === 'Enter' && !this.grid.editing) return false;
      for (const [key, id] of map) if (k === key) { this.run(id); return true; }
      return false;
    },

    bindGlobal() {
      // ızgara dışındayken de çalışan kısayollar
      document.addEventListener('keydown', (e) => {
        if (e.target === this.grid.input) return;
        if (document.querySelector('.modal-wrap')) return;
        const ctrl = e.ctrlKey || e.metaKey;
        const k = e.key.toLowerCase();
        if (ctrl && ['s', 'o', 'k', 'p'].includes(k) && !e.altKey) {
          e.preventDefault();
          this.run({ s: e.shiftKey ? 'saveAs' : 'save', o: 'open', k: 'palette', p: 'print' }[k]);
        }
      });
      // sürükle-bırak ile dosya açma
      const app = document.getElementById('app');
      app.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('drop-hover'); } });
      app.addEventListener('dragleave', (e) => { if (!e.relatedTarget || !app.contains(e.relatedTarget)) document.body.classList.remove('drop-hover'); });
      app.addEventListener('drop', (e) => {
        document.body.classList.remove('drop-hover');
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        e.preventDefault();
        this.loadFile(f, null);
      });
      window.addEventListener('beforeunload', (e) => {
        if (window.paxDesktop) return; // masaüstünde kapanma sorusunu ana süreç sorar
        if (this.wb.dirty) { this.autosaveNow(); e.preventDefault(); e.returnValue = ''; }
      });
      // başlık (dosya adı) düzenleme
      const title = document.getElementById('doc-title');
      title.onchange = () => { const v = title.value.trim() || 'Adsız'; this.wb.props.title = v; this.fileName = this.fileHandle ? this.fileName : null; this.updateTitle(); };
      title.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') { title.blur(); this.grid.focus(); } };
      // yakınlaştırma kontrolü
      const zr = document.getElementById('zoom-range');
      zr.oninput = () => this.grid.setZoom(+zr.value / 100);
      document.getElementById('zoom-out').onclick = () => this.run('zoomOut');
      document.getElementById('zoom-in').onclick = () => this.run('zoomIn');
      document.getElementById('undo-btn').onclick = () => this.run('undo');
      document.getElementById('redo-btn').onclick = () => this.run('redo');
      document.getElementById('save-btn').onclick = () => this.run('save');
      document.getElementById('theme-btn').onclick = () => this.run('darkMode');
      document.getElementById('help-btn').onclick = () => this.run('shortcuts');
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (ev) => {
        if (localStorage.getItem('px-theme')) return;
        document.documentElement.dataset.theme = ev.matches ? 'dark' : 'light';
        this.grid.readTheme(); this.grid.render(); this.charts.rebuildAll(); this.syncDesktopTheme();
      });
    },

    /* ======================= Masaüstü uygulaması ======================= */
    async initDesktop() {
      const D = window.paxDesktop;
      document.documentElement.classList.add('desktop', 'desktop-' + D.platform);
      this.syncDesktopTheme();
      D.onCloseRequest(async (mode) => {
        if (mode === 'save') {
          await this.save(false);
          if (this.wb.dirty) return; // kaydetme iptal edildi: pencere açık kalır
        }
        await IO.kvSet('autosave', null);
        D.closeNow();
      });
      const f = await D.launchFile();
      if (!f) return false;
      if (f.error) { this.ui.toast('Dosya açılamadı: ' + f.error, 'error', 6000); return false; }
      await this.loadDesktopFile(f);
      return true;
    },

    loadDesktopFile(f) {
      return this.loadFile(new File([f.data], f.name), { desktopPath: f.path, name: f.name });
    },

    syncDesktopTheme() {
      if (!window.paxDesktop) return;
      const cs = getComputedStyle(document.getElementById('topbar'));
      const hex = (c) => '#' + (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('');
      window.paxDesktop.setTheme(hex(cs.backgroundColor), hex(cs.color));
    },

    /* ======================= Dosya işlemleri ======================= */
    async confirmDiscard() {
      if (!this.wb.dirty) return true;
      return this.ui.confirm('Kaydedilmemiş değişiklikler var. Yine de devam edilsin mi?');
    },

    async newFile() {
      if (!(await this.confirmDiscard())) return;
      this.fileHandle = null;
      this.fileName = null;
      this.setWorkbook(new PX.Workbook());
      IO.kvSet('autosave', null);
    },

    async openDialog() {
      if (window.paxDesktop) {
        try {
          const r = await window.paxDesktop.openDialog();
          if (r) await this.loadDesktopFile(r);
        } catch (e) { this.ui.toast('Dosya açılamadı: ' + e.message, 'error'); }
        return;
      }
      if (window.showOpenFilePicker) {
        try {
          const [h] = await window.showOpenFilePicker({
            types: [{ description: 'Tablolar', accept: { 'application/x-paxcel': ['.paxcel'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx', '.xlsm'], 'application/vnd.ms-excel': ['.xls'], 'application/vnd.oasis.opendocument.spreadsheet': ['.ods'], 'text/csv': ['.csv', '.tsv', '.txt'] } }],
          });
          const f = await h.getFile();
          await this.loadFile(f, h);
        } catch (e) { if (e.name !== 'AbortError') this.ui.toast('Dosya açılamadı: ' + e.message, 'error'); }
        return;
      }
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.paxcel,.xlsx,.xlsm,.xls,.ods,.csv,.tsv,.txt';
      inp.onchange = () => { if (inp.files[0]) this.loadFile(inp.files[0], null); };
      inp.click();
    },

    async loadFile(file, handle) {
      if (!(await this.confirmDiscard())) return;
      this.ui.toast('"' + file.name + '" açılıyor…', 'info', 1500);
      try {
        const wb = await IO.openFile(file);
        const isPax = /\.paxcel$/i.test(file.name);
        // yalnızca .paxcel dosyalarının üzerine kaydet; Excel dosyası açılınca ilk kayıt .paxcel olarak sorulur
        this.fileHandle = isPax ? handle : null;
        this.fileName = isPax ? file.name : null;
        this.setWorkbook(wb);
        const unsupported = wb.props.unsupported;
        this.ui.toast(file.name + ' açıldı' + (isPax ? '' : ' — kaydederken .paxcel olarak saklanır, Excel olarak da dışa aktarabilirsiniz') + (unsupported ? ' (' + unsupported + ')' : ''), 'ok', 4500);
      } catch (e) {
        console.error(e);
        this.ui.toast('Dosya açılamadı: ' + e.message, 'error', 6000);
      }
    },

    baseName() { return (this.wb.props.title || 'Adsız').replace(/[\\/:*?"<>|]+/g, '_'); },

    async save(as) {
      if (this.grid.editing) this.grid.commitEdit();
      try {
        const blob = await IO.toPaxcel(this.wb);
        const name = this.fileName || this.baseName() + '.' + IO.EXT;
        const h = await IO.saveBlob(blob, name, IO.TYPES.paxcel, as ? null : this.fileHandle);
        if (h === null && IO.hasPicker) return; // iptal
        if (h) { this.fileHandle = h; this.fileName = h.name; this.wb.props.title = h.name.replace(/\.paxcel$/i, ''); }
        else this.fileName = name;
        this.wb.dirty = false;
        this.updateTitle();
        IO.kvSet('autosave', null);
        this.ui.toast('Kaydedildi: ' + (this.fileName || name), 'ok', 2000);
      } catch (e) {
        console.error(e);
        this.ui.toast('Kaydedilemedi: ' + e.message, 'error', 5000);
      }
    },

    async exportXlsx() {
      if (this.grid.editing) this.grid.commitEdit();
      try {
        const { blob, warnings } = IO.toXlsx(this.wb);
        const h = await IO.saveBlob(blob, this.baseName() + '.xlsx', IO.TYPES.xlsx, null);
        if (h === null && IO.hasPicker) return;
        this.ui.toast('Excel dosyası oluşturuldu' + (warnings && warnings.length ? '. Not: ' + warnings.join(' ') : ''), warnings && warnings.length ? 'warn' : 'ok', warnings && warnings.length ? 7000 : 2500);
      } catch (e) {
        console.error(e);
        this.ui.toast('Excel dosyası oluşturulamadı: ' + e.message, 'error', 6000);
      }
    },

    async exportCsv() {
      const csv = IO.toCSV(this.wb.sheet, Fmt.settings.locale === 'tr' ? ';' : ',');
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      const h = await IO.saveBlob(blob, this.baseName() + ' - ' + this.wb.sheet.name + '.csv', IO.TYPES.csv, null);
      if (h === null && IO.hasPicker) return;
      this.ui.toast('CSV kaydedildi (yalnızca etkin sayfa)', 'ok');
    },

    print() {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const multi = s.r1 !== s.r2 || s.c1 !== s.c2;
      const ext = sh.usedBounds();
      const rg = multi ? this.selRange() : { r1: 0, c1: 0, r2: ext.r, c2: ext.c };
      if (rg.r2 < 0 || rg.c2 < 0) { this.ui.toast('Yazdırılacak veri yok', 'info'); return; }
      let html = `<h1>${U.escapeHtml(this.wb.props.title || '')} — ${U.escapeHtml(sh.name)}</h1><table>`;
      const skip = new Set();
      for (let r = rg.r1; r <= rg.r2; r++) {
        if (sh.isRowHidden(r)) continue;
        html += '<tr>';
        for (let c = rg.c1; c <= rg.c2; c++) {
          if (sh.isColHidden(c) || skip.has(r + ':' + c)) continue;
          const cell = sh.cells.get(U.key(r, c));
          const st = (cell && cell.st) || {};
          const v = sh.displayValue(r, c);
          const f = Fmt.format(v, st.nf);
          const m = sh.mergeAt(r, c);
          let span = '';
          if (m && m.r1 === r && m.c1 === c) {
            span = ` rowspan="${m.r2 - m.r1 + 1}" colspan="${m.c2 - m.c1 + 1}"`;
            for (let rr = m.r1; rr <= m.r2; rr++) for (let cc = m.c1; cc <= m.c2; cc++) if (rr !== r || cc !== c) skip.add(rr + ':' + cc);
          }
          const bd = (side, css) => { const d = st.bd && st.bd[side]; return d ? `border-${css}:${String(d).split('|')[0] === 'medium' ? 2 : 1}px solid ${String(d).split('|')[1] || '#000'};` : ''; };
          const css = [st.b ? 'font-weight:bold' : '', st.i ? 'font-style:italic' : '', st.u ? 'text-decoration:underline' : '', st.bg ? 'background:' + st.bg : '', f.color || st.fc ? 'color:' + (f.color || st.fc) : '',
            'text-align:' + (st.ha || (typeof v === 'number' ? 'right' : 'left')), st.fs ? 'font-size:' + st.fs + 'pt' : '', st.wrap ? 'white-space:pre-wrap' : '', bd('t', 'top') + bd('b', 'bottom') + bd('l', 'left') + bd('r', 'right')].filter(Boolean).join(';');
          html += `<td${span} style="${css}">${U.escapeHtml(f.text)}</td>`;
        }
        html += '</tr>';
      }
      html += '</table>';
      // grafikleri resim olarak ekle
      for (const ch of sh.charts) {
        const v = this.charts.views.get(ch.id);
        if (v) html += `<img class="print-chart" src="${v.chart.toBase64Image('image/png', 1)}">`;
      }
      const area = document.getElementById('print-area');
      area.innerHTML = html;
      area.classList.toggle('no-grid', !sh.gridlines);
      setTimeout(() => { window.print(); setTimeout(() => (area.innerHTML = ''), 500); }, 50);
    },

    /* ======================= Otomatik kayıt / kurtarma ======================= */
    scheduleAutosave() {
      clearTimeout(this._asT);
      this._asT = setTimeout(() => this.autosaveNow(), 1500);
    },

    autosaveNow() {
      if (!this.wb.dirty) return;
      try {
        IO.kvSet('autosave', { saved: Date.now(), fileName: this.fileName, json: JSON.stringify(this.wb.toJSON()) });
      } catch (e) { console.warn('Otomatik kayıt başarısız', e); }
    },

    async offerRecovery() {
      let rec;
      try { rec = await IO.kvGet('autosave'); } catch (e) { rec = null; }
      if (!rec || !rec.json) { this.welcome(); return; }
      const when = new Date(rec.saved).toLocaleString('tr-TR');
      const ok = await this.ui.modal('Kaydedilmemiş çalışma bulundu', `<p>${PX.icon('life-buoy')} Son oturumdan kaydedilmemiş bir çalışma var (<b>${U.escapeHtml(rec.fileName || 'Adsız')}</b>, ${when}). Geri yüklensin mi?</p>`,
        [{ label: 'Hayır, sil' }, { label: 'Geri yükle', primary: true, run: () => true }]);
      if (ok === true) {
        try {
          const wb = PX.Workbook.fromJSON(JSON.parse(rec.json));
          this.fileName = rec.fileName;
          this.setWorkbook(wb);
          this.wb.dirty = true;
          this.updateTitle();
          this.ui.toast('Çalışma geri yüklendi — kaydetmeyi unutmayın (Ctrl+S)', 'ok', 4000);
        } catch (e) { this.ui.toast('Geri yükleme başarısız: ' + e.message, 'error'); }
      } else if (ok === 0) IO.kvSet('autosave', null);
    },

    welcome() {
      if (localStorage.getItem('px-welcomed')) return;
      localStorage.setItem('px-welcomed', '1');
      this.ui.modal('Paxcel\'e hoş geldiniz', `<div class="welcome">
        <p>Excel kadar güçlü, ondan daha kolay bir tablo uygulaması. Birkaç ipucu:</p>
        <ul>
          <li>${PX.icon('languages')}<span>Formülleri <b>Türkçe ya da İngilizce</b> yazın: <code>=TOPLA(A1:A10)</code> = <code>=SUM(A1:A10)</code></span></li>
          <li>${PX.icon('sparkles')}<span>Sağdaki <b>akıllı panel</b> her formülü sade Türkçeyle açıklar, hataların nedenini ve çözümünü gösterir.</span></li>
          <li>${PX.icon('wand-sparkles')}<span><b>Formül sihirbazı</b> DÜŞEYARA, ETOPLA, EĞER gibi formülleri sorularla yazar.</span></li>
          <li>${PX.icon('command')}<span><kbd>Ctrl</kbd>+<kbd>K</kbd> ile her komutu adıyla bulun.</span></li>
          <li>${PX.icon('file-spreadsheet')}<span>Excel dosyalarını açın; çalışmalarınız <b>.paxcel</b> olarak kaydedilir, istediğinizde Excel'e aktarın.</span></li>
        </ul></div>`, [{ label: 'Boş sayfayla başla' }, { label: 'Örnek şablon aç', primary: true, run: () => true }]).then((r) => { if (r === true) this.templatesDialog(); });
    },

    about() {
      this.ui.modal('Paxcel hakkında', `<p><b>Paxcel</b> — Windows'ta masaüstü uygulaması olarak ya da tarayıcıda çalışan, verilerinizi hiçbir sunucuya göndermeyen tablo uygulaması.</p><p class="muted">Dosya biçimi: .${IO.EXT} (sıkıştırılmış JSON). Excel (.xlsx/.xls/.ods) ve CSV açar; Excel ve CSV olarak dışa aktarır.</p>`, [{ label: 'Tamam', primary: true }]);
    },

    /* ======================= Şablonlar ======================= */
    templatesDialog() {
      const T = PX.Templates;
      const body = `<div class="tpl-grid">${T.list.map((t) => `<button class="tpl" data-id="${t.id}">${PX.icon(t.icon)}<b>${U.escapeHtml(t.title)}</b><small>${U.escapeHtml(t.desc)}</small></button>`).join('')}</div>`;
      this.ui.modal('Şablondan başla', body, [{ label: 'Vazgeç' }], {
        cls: 'wide',
        onOpen: (el, close) => el.querySelectorAll('.tpl').forEach((b) => (b.onclick = async () => {
          close(null);
          if (!(await this.confirmDiscard())) return;
          const wb = T.build(b.dataset.id);
          this.fileHandle = null;
          this.fileName = null;
          this.setWorkbook(wb);
        })),
      });
    },
  };

  PX.App = app;
  window.addEventListener('DOMContentLoaded', () => app.init().catch((e) => {
    console.error(e);
    document.getElementById('app').classList.remove('loading');
    document.body.insertAdjacentHTML('afterbegin', '<div class="fatal">Paxcel başlatılamadı: ' + U.escapeHtml(e.message) + '</div>');
  }));
})();
