/* Paxcel — arayüz: şerit, formül çubuğu, sekmeler, durum çubuğu, akıllı panel, diyaloglar */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const Fmt = PX.Fmt;
  const esc = U.escapeHtml;

  const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`;
  function refreshIcons(root) { if (window.lucide) window.lucide.createIcons({ root: root || document, attrs: { 'stroke-width': 1.75 } }); }

  const COLORS = ['#000000', '#434343', '#666666', '#999999', '#cccccc', '#efefef', '#ffffff',
    '#d93025', '#e8710a', '#f9ab00', '#188038', '#1a73e8', '#4f46e5', '#9334e6',
    '#fce8e6', '#feefe3', '#fef7e0', '#e6f4ea', '#e8f0fe', '#eef2ff', '#f3e8fd',
    '#f28b82', '#fbbc04', '#fff475', '#ccff90', '#a7ffeb', '#aecbfa', '#d7aefb'];
  const FONTS = ['Calibri', 'Arial', 'Segoe UI', 'Times New Roman', 'Georgia', 'Verdana', 'Courier New', 'Tahoma', 'Trebuchet MS'];
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48];

  class UI {
    constructor(app) {
      this.app = app;
      this.tab = 'home';
      this.panelOpen = localStorage.getItem('px-panel') !== '0';
    }

    get grid() { return this.app.grid; }
    get wb() { return this.app.wb; }
    get sheet() { return this.app.wb.sheet; }
    cmd(id, ...a) { return this.app.run(id, ...a); }

    /* ======================= Şerit ======================= */
    ribbonDef() {
      const b = (id, ic, label, opts = {}) => ({ t: 'btn', id, icon: ic, label, ...opts });
      return {
        file: [
          { g: 'Dosya', items: [b('new', 'file-plus', 'Yeni', { big: true }), b('open', 'folder-open', 'Aç', { big: true }), b('save', 'save', 'Kaydet', { big: true }), b('saveAs', 'save-all', 'Farklı kaydet')] },
          { g: 'Dışa aktar', items: [b('exportXlsx', 'file-spreadsheet', 'Excel (.xlsx)', { big: true }), b('exportCsv', 'file-text', 'CSV'), b('print', 'printer', 'Yazdır / PDF')] },
          { g: 'Başla', items: [b('templates', 'layout-template', 'Şablonlar', { big: true }), b('importCsv', 'file-down', 'CSV içe aktar')] },
        ],
        home: [
          { g: 'Pano', items: [b('paste', 'clipboard-paste', 'Yapıştır', { big: true, menu: 'pasteMenu' }), b('cut', 'scissors', '', { tip: 'Kes (Ctrl+X)' }), b('copy', 'copy', '', { tip: 'Kopyala (Ctrl+C)' }), b('formatPainter', 'paintbrush', '', { tip: 'Biçim boyacısı: biçimi kopyala, sonra hedefe tıkla' })] },
          { g: 'Yazı tipi', items: [{ t: 'font' }, { t: 'size' }, { t: 'br' },
            b('bold', 'bold', '', { tip: 'Kalın (Ctrl+B)', toggle: 'b' }), b('italic', 'italic', '', { tip: 'İtalik (Ctrl+I)', toggle: 'i' }), b('underline', 'underline', '', { tip: 'Altı çizili (Ctrl+U)', toggle: 'u' }), b('strike', 'strikethrough', '', { tip: 'Üstü çizili', toggle: 's' }),
            { t: 'color', id: 'fc', icon: 'baseline', tip: 'Yazı rengi' }, { t: 'color', id: 'bg', icon: 'paint-bucket', tip: 'Dolgu rengi' }, b('borders', 'grid-3x3', '', { tip: 'Kenarlıklar', menu: 'borderMenu' })] },
          { g: 'Hizalama', items: [b('alignLeft', 'align-left', '', { tip: 'Sola hizala', toggleV: ['ha', 'left'] }), b('alignCenter', 'align-center', '', { tip: 'Ortala', toggleV: ['ha', 'center'] }), b('alignRight', 'align-right', '', { tip: 'Sağa hizala', toggleV: ['ha', 'right'] }), b('wrap', 'wrap-text', '', { tip: 'Metni kaydır', toggle: 'wrap' }), { t: 'br' },
            b('vTop', 'arrow-up-to-line', '', { tip: 'Üste hizala', toggleV: ['va', 'top'] }), b('vMiddle', 'fold-vertical', '', { tip: 'Ortaya hizala', toggleV: ['va', 'middle'] }), b('vBottom', 'arrow-down-to-line', '', { tip: 'Alta hizala', toggleV: ['va', 'bottom'] }), b('merge', 'merge', '', { tip: 'Birleştir ve ortala' })] },
          { g: 'Sayı', items: [{ t: 'nf' }, { t: 'br' }, b('fmtCurrency', 'turkish-lira', '', { tip: 'Para birimi (₺)' }), b('fmtPercent', 'percent', '', { tip: 'Yüzde' }), b('fmtThousands', 'hash', '', { tip: 'Binlik ayırıcı' }), b('decInc', 'decimals-arrow-right', '', { tip: 'Ondalık artır' }), b('decDec', 'decimals-arrow-left', '', { tip: 'Ondalık azalt' })] },
          { g: 'Stiller', items: [b('condFormat', 'swatch-book', 'Koşullu biçim', { big: true }), b('formatTable', 'table', 'Tablo yap', { big: true })] },
          { g: 'Hücreler', items: [b('insertRow', 'between-horizontal-start', 'Satır ekle'), b('deleteRow', 'between-horizontal-end', 'Satır sil'), { t: 'br' }, b('insertCol', 'between-vertical-start', 'Sütun ekle'), b('deleteCol', 'between-vertical-end', 'Sütun sil')] },
          { g: 'Düzenleme', items: [b('autosum', 'sigma', 'Topla', { big: true, menu: 'sumMenu' }), b('sortAsc', 'arrow-down-a-z', '', { tip: 'A→Z sırala' }), b('sortDesc', 'arrow-down-z-a', '', { tip: 'Z→A sırala' }), b('filter', 'filter', '', { tip: 'Filtre (Ctrl+Shift+L)' }), { t: 'br' }, b('find', 'search', '', { tip: 'Bul ve değiştir (Ctrl+F)' }), b('clearMenu', 'eraser', '', { tip: 'Temizle', menu: 'clearMenu' })] },
        ],
        insert: [
          { g: 'Grafikler', items: [b('chartColumn', 'chart-column', 'Sütun', { big: true }), b('chartLine', 'chart-line', 'Çizgi', { big: true }), b('chartPie', 'chart-pie', 'Pasta', { big: true }), b('chartBar', 'chart-bar', 'Çubuk'), b('chartArea', 'chart-area', 'Alan'), b('chartScatter', 'chart-scatter', 'Dağılım')] },
          { g: 'Analiz', items: [b('pivot', 'table-2', 'Özet tablo', { big: true }), b('formatTable', 'table', 'Tablo', { big: true })] },
          { g: 'Ekle', items: [b('insertFunction', 'square-function', 'Fonksiyon', { big: true }), b('note', 'sticky-note', 'Not'), b('insertToday', 'calendar', 'Bugünün tarihi'), b('insertNow', 'clock', 'Şu anki saat')] },
        ],
        formulas: [
          { g: 'Kolay formül', items: [b('wizard', 'wand-sparkles', 'Formül sihirbazı', { big: true }), b('insertFunction', 'square-function', 'Fonksiyon ekle', { big: true })] },
          { g: 'Kütüphane', items: [{ t: 'cat', cat: 'Matematik', icon: 'calculator' }, { t: 'cat', cat: 'Koşullu', icon: 'list-filter' }, { t: 'cat', cat: 'Mantıksal', icon: 'git-branch' }, { t: 'br' }, { t: 'cat', cat: 'Arama', icon: 'search' }, { t: 'cat', cat: 'Metin', icon: 'type' }, { t: 'cat', cat: 'Tarih', icon: 'calendar-days' }, { t: 'br' }, { t: 'cat', cat: 'İstatistik', icon: 'chart-bar-big' }, { t: 'cat', cat: 'Finans', icon: 'landmark' }, { t: 'cat', cat: 'Dizi', icon: 'brackets' }] },
          { g: 'Denetim', items: [b('evalFormula', 'list-tree', 'Adım adım çöz', { big: true }), b('traceDeps', 'waypoints', 'Bağımlılar'), b('showFormulas', 'code', 'Formülleri göster')] },
          { g: 'Adlar', items: [b('names', 'tag', 'Adlandırılmış aralıklar', { big: true })] },
        ],
        data: [
          { g: 'Sırala ve filtrele', items: [b('sortAsc', 'arrow-down-a-z', 'A → Z'), b('sortDesc', 'arrow-down-z-a', 'Z → A'), b('sortCustom', 'arrow-up-down', 'Özel sıralama'), b('filter', 'filter', 'Filtre', { big: true })] },
          { g: 'Veri araçları', items: [b('dedupe', 'copy-minus', 'Yinelenenleri kaldır', { big: true }), b('validation', 'list-checks', 'Veri doğrulama', { big: true }), b('splitText', 'columns-3', 'Sütunlara böl', { big: true })] },
          { g: 'Analiz', items: [b('pivot', 'table-2', 'Özet tablo', { big: true }), b('refreshPivots', 'refresh-cw', 'Özetleri yenile'), b('names', 'tag', 'Adlar')] },
          { g: 'Tek tıkla temizlik', items: [b('trim', 'remove-formatting', 'Boşlukları temizle'), b('toNumber', 'binary', 'Metni sayıya çevir'), b('removeEmpty', 'rows-3', 'Boş satırları sil'), { t: 'br' }, b('upper', 'case-upper', 'BÜYÜK'), b('lower', 'case-lower', 'küçük'), b('proper', 'case-sensitive', 'Başlık'), b('fillBlanks', 'arrow-down-to-dot', 'Boşları doldur')] },
        ],
        view: [
          { g: 'Dondur', items: [b('freezeRow', 'panel-top', 'İlk satır', { big: true }), b('freezeCol', 'panel-left', 'İlk sütun', { big: true }), b('freezeSel', 'grid-2x2', 'Seçime göre'), b('unfreeze', 'square', 'Çöz')] },
          { g: 'Göster', items: [b('gridlines', 'grid-3x3', 'Kılavuz çizgileri'), b('togglePanel', 'panel-right', 'Akıllı panel', { big: true }), b('darkMode', 'moon', 'Karanlık mod', { big: true })] },
          { g: 'Yakınlaştır', items: [b('zoomIn', 'zoom-in', 'Büyüt'), b('zoomOut', 'zoom-out', 'Küçült'), b('zoom100', 'scan', '%100')] },
          { g: 'Ayarlar', items: [b('locale', 'languages', 'Sayı biçimi: TR/EN', { big: true }), b('shortcuts', 'keyboard', 'Kısayollar', { big: true }), b('palette', 'command', 'Komut ara', { big: true })] },
        ],
      };
    }

    buildRibbon() {
      const tabs = [['file', 'Dosya'], ['home', 'Giriş'], ['insert', 'Ekle'], ['formulas', 'Formüller'], ['data', 'Veri'], ['view', 'Görünüm']];
      const tabEl = document.getElementById('ribbon-tabs');
      tabEl.innerHTML = tabs.map(([id, l]) => `<button class="rtab${id === this.tab ? ' active' : ''}" data-tab="${id}">${l}</button>`).join('') +
        `<div class="rtab-spacer"></div><button class="search-cmd" data-cmd="palette">${icon('search')}<span>Ne yapmak istersiniz? (Ctrl+K)</span></button>`;
      tabEl.onclick = (e) => {
        const t = e.target.closest('[data-tab]');
        if (t) { this.tab = t.dataset.tab; this.buildRibbon(); }
        const c = e.target.closest('[data-cmd]');
        if (c) this.cmd(c.dataset.cmd);
      };
      const def = this.ribbonDef()[this.tab];
      const body = document.getElementById('ribbon-body');
      body.innerHTML = def.map((grp) => `<div class="rgroup"><div class="rgroup-items">${this.renderItems(grp.items)}</div><div class="rgroup-label">${grp.g}</div></div>`).join('');
      body.onclick = (e) => this.onRibbonClick(e);
      body.onchange = (e) => this.onRibbonChange(e);
      body.onmousedown = (e) => { if (!e.target.closest('select,input')) e.preventDefault(); };
      // dar ekranda şerit fare tekerleğiyle yatay kayar
      body.onwheel = (e) => { if (body.scrollWidth > body.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); body.scrollLeft += e.deltaY; } };
      refreshIcons(document.getElementById('ribbon'));
      this.syncRibbon();
    }

    renderItems(items) {
      let html = '<div class="rcol">';
      let col = [];
      const flush = () => { html += '<div class="rrow">' + col.join('') + '</div>'; col = []; };
      for (const it of items) {
        if (it.t === 'br') { flush(); continue; }
        if (it.t === 'btn') {
          if (it.big) { if (col.length) flush(); html += '</div><button class="rbtn big" data-cmd="' + it.id + '" title="' + esc(it.tip || it.label) + '">' + icon(it.icon) + '<span>' + esc(it.label) + (it.menu ? ' ▾' : '') + '</span></button><div class="rcol">'; continue; }
          col.push(`<button class="rbtn${it.label ? ' labeled' : ''}" data-cmd="${it.id}" ${it.toggle ? 'data-toggle="' + it.toggle + '"' : ''} ${it.toggleV ? 'data-tv="' + it.toggleV.join(':') + '"' : ''} title="${esc(it.tip || it.label)}">${icon(it.icon)}${it.label ? '<span>' + esc(it.label) + '</span>' : ''}</button>`);
        } else if (it.t === 'font') col.push(`<select class="rsel font-sel" data-prop="ff" title="Yazı tipi">${FONTS.map((f) => `<option>${f}</option>`).join('')}</select>`);
        else if (it.t === 'size') col.push(`<select class="rsel size-sel" data-prop="fs" title="Yazı boyutu">${SIZES.map((s) => `<option>${s}</option>`).join('')}</select>`);
        else if (it.t === 'nf') col.push(`<select class="rsel nf-sel" data-prop="nf" title="Sayı biçimi">${Fmt.PRESETS.map((p) => `<option value="${esc(p.code)}">${esc(p.label)}</option>`).join('')}<option value="__custom">Özel…</option></select>`);
        else if (it.t === 'color') col.push(`<button class="rbtn color-btn" data-color="${it.id}" title="${esc(it.tip)}">${icon(it.icon)}<span class="color-bar" data-bar="${it.id}"></span></button>`);
        else if (it.t === 'cat') col.push(`<button class="rbtn labeled" data-cat="${esc(it.cat)}" title="${esc(it.cat)} fonksiyonları">${icon(it.icon)}<span>${esc(it.cat)} ▾</span></button>`);
      }
      flush();
      html += '</div>';
      return html;
    }

    onRibbonClick(e) {
      const col = e.target.closest('[data-color]');
      if (col) { this.colorMenu(col.dataset.color, col); return; }
      const cat = e.target.closest('[data-cat]');
      if (cat) { this.categoryMenu(cat.dataset.cat, cat); return; }
      const c = e.target.closest('[data-cmd]');
      if (!c) return;
      const def = Object.values(this.ribbonDef()).flat().flatMap((g) => g.items).find((x) => x.id === c.dataset.cmd && x.menu);
      if (def && def.menu) { this[def.menu](c); return; }
      this.cmd(c.dataset.cmd);
    }

    onRibbonChange(e) {
      const sel = e.target.closest('select[data-prop]');
      if (!sel) return;
      const prop = sel.dataset.prop;
      let v = sel.value;
      if (prop === 'nf' && v === '__custom') { this.customFormatDialog(); return; }
      if (prop === 'fs') v = +v;
      if (prop === 'nf' && v === 'General') v = null;
      this.app.style({ [prop]: v });
      this.grid.focus();
    }

    syncRibbon() {
      const g = this.grid;
      if (!g) return;
      const cell = this.sheet.cells.get(U.key(g.sel.ar, g.sel.ac));
      const st = (cell && cell.st) || {};
      document.querySelectorAll('#ribbon [data-toggle]').forEach((el) => el.classList.toggle('on', !!st[el.dataset.toggle]));
      document.querySelectorAll('#ribbon [data-tv]').forEach((el) => { const [k, v] = el.dataset.tv.split(':'); el.classList.toggle('on', st[k] === v); });
      const f = document.querySelector('#ribbon .font-sel');
      if (f) f.value = st.ff || 'Calibri';
      const s = document.querySelector('#ribbon .size-sel');
      if (s) s.value = st.fs || 11;
      const n = document.querySelector('#ribbon .nf-sel');
      if (n) {
        const code = st.nf || 'General';
        if (![...n.options].some((o) => o.value === code)) { const o = document.createElement('option'); o.value = code; o.textContent = code; o.dataset.dyn = '1'; n.insertBefore(o, n.lastElementChild); }
        n.value = code;
      }
      document.querySelectorAll('#ribbon [data-bar]').forEach((el) => { el.style.background = el.dataset.bar === 'fc' ? this.lastFc || '#d93025' : this.lastBg || '#fef7e0'; });
      const gl = document.querySelector('#ribbon [data-cmd="gridlines"]');
      if (gl) gl.classList.toggle('on', this.sheet.gridlines);
      const sf = document.querySelector('#ribbon [data-cmd="showFormulas"]');
      if (sf) sf.classList.toggle('on', !!this.app.showFormulas);
      const pn = document.querySelector('#ribbon [data-cmd="togglePanel"]');
      if (pn) pn.classList.toggle('on', this.panelOpen);
      const fp = document.querySelector('#ribbon [data-cmd="formatPainter"]');
      if (fp) fp.classList.toggle('on', !!this.app.painter);
    }

    colorMenu(prop, anchor) {
      const r = anchor.getBoundingClientRect();
      const html = `<div class="color-grid">${COLORS.map((c) => `<button class="swatch" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>
        <div class="color-row"><button class="btn small" data-c="">${icon('ban')} Renk yok</button><label class="btn small">Özel <input type="color" class="color-input"></label></div>`;
      const pop = this.popup(html, r.left, r.bottom + 4, 'color-pop');
      const apply = (c) => {
        if (prop === 'fc') this.lastFc = c || null; else this.lastBg = c || null;
        this.app.style({ [prop]: c || null });
        this.closePopup();
        this.grid.focus();
      };
      pop.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => apply(b.dataset.c)));
      pop.querySelector('.color-input').onchange = (e) => apply(e.target.value);
    }

    borderMenu(anchor) {
      const r = anchor.getBoundingClientRect();
      const items = [['all', 'grid-3x3', 'Tüm kenarlıklar'], ['outer', 'square', 'Dış kenarlık'], ['thickOuter', 'square-dashed', 'Kalın dış kenarlık'], ['bottom', 'panel-bottom', 'Alt kenarlık'], ['top', 'panel-top', 'Üst kenarlık'], ['left', 'panel-left', 'Sol kenarlık'], ['right', 'panel-right', 'Sağ kenarlık'], ['doubleBottom', 'minus', 'Kalın alt kenarlık'], ['none', 'square-x', 'Kenarlık yok']];
      this.menu(items.map(([id, ic, l]) => ({ icon: ic, label: l, run: () => this.app.borders(id) })), r.left, r.bottom + 4);
    }

    pasteMenu(anchor) {
      const r = anchor.getBoundingClientRect();
      this.menu([
        { icon: 'clipboard-paste', label: 'Yapıştır (Ctrl+V)', run: () => this.cmd('paste') },
        { icon: 'clipboard-type', label: 'Yalnızca değerleri yapıştır', run: () => this.cmd('pasteValues') },
        { icon: 'paintbrush', label: 'Yalnızca biçimleri yapıştır', run: () => this.cmd('pasteFormats') },
        { icon: 'flip-horizontal-2', label: 'Satır/sütun değiştirerek yapıştır', run: () => this.cmd('pasteTranspose') },
      ], r.left, r.bottom + 4);
    }

    sumMenu(anchor) {
      const r = anchor.getBoundingClientRect();
      const f = (n, label) => ({ icon: 'sigma', label, run: () => this.app.autoFunc(n) });
      this.menu([f('SUM', 'Topla'), f('AVERAGE', 'Ortalama'), f('COUNT', 'Say'), f('MAX', 'En büyük'), f('MIN', 'En küçük'), '-', { icon: 'square-function', label: 'Diğer fonksiyonlar…', run: () => this.cmd('insertFunction') }], r.left, r.bottom + 4);
    }

    clearMenu(anchor) {
      const r = anchor.getBoundingClientRect();
      const c = (what, label, ic) => ({ icon: ic, label, run: () => this.app.clear(what) });
      this.menu([c('all', 'Tümünü temizle', 'eraser'), c('contents', 'İçerikleri temizle (Delete)', 'delete'), c('formats', 'Biçimleri temizle', 'remove-formatting'), c('notes', 'Notları temizle', 'sticky-note')], r.left, r.bottom + 4);
    }

    categoryMenu(cat, anchor) {
      const r = anchor.getBoundingClientRect();
      const list = PX.E.meta.filter((m) => m.cat === cat);
      const tr = Fmt.settings.locale === 'tr';
      this.menu(list.map((m) => ({ label: (tr ? m.tr : m.name) + '  <span class="muted">' + esc(m.desc.slice(0, 48)) + (m.desc.length > 48 ? '…' : '') + '</span>', html: true, run: () => this.app.insertFunctionText(tr ? m.tr : m.name) })), r.left, r.bottom + 4, 'tall');
    }

    /* ======================= Formül çubuğu ======================= */
    buildFormulaBar() {
      const nb = document.getElementById('name-box');
      const fx = document.getElementById('fx-input');
      const self = this;
      this.app.formulaBar = {
        sync() {
          const g = self.grid;
          if (g.editing) { if (document.activeElement !== fx) fx.value = g.input.value; if (g.input.value[0] === '=') self.app.schedulePanel(); return; }
          fx.value = g.cellEditText(self.sheet, g.sel.ar, g.sel.ac);
        },
      };
      nb.onkeydown = (e) => {
        if (e.key !== 'Enter') { if (e.key === 'Escape') { nb.blur(); this.grid.focus(); } return; }
        e.preventDefault();
        this.goTo(nb.value);
      };
      nb.onfocus = () => nb.select();
      fx.onfocus = () => {
        const g = this.grid;
        if (!g.editing) {
          g.startEdit(undefined, { keepCaret: true });
          if (g.editing) g.editing.quick = false;
          fx.focus();
        }
      };
      fx.oninput = () => {
        const g = this.grid;
        if (!g.editing) return;
        g.input.value = fx.value;
        g.input.setSelectionRange(fx.selectionStart, fx.selectionStart);
        g.onEditorInput();
      };
      fx.onkeydown = (e) => {
        const g = this.grid;
        if (e.key === 'Enter' && !e.altKey) { e.preventDefault(); g.input.value = fx.value; g.commitEdit(1, 0); g.focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); g.cancelEdit(); g.focus(); }
        else if (e.key === 'Tab') { e.preventDefault(); g.input.value = fx.value; g.commitEdit(0, 1); g.focus(); }
      };
      document.getElementById('fx-btn').onclick = () => this.cmd('insertFunction');
      document.getElementById('fx-explain').onclick = () => { if (!this.panelOpen) this.cmd('togglePanel'); };
    }

    goTo(text) {
      const t = text.trim();
      const name = this.wb.names[t.toLowerCase()];
      let ref = name ? name.ref : t;
      let sheetName = null;
      const m = /^(?:'([^']+)'|([^!]+))!(.+)$/.exec(ref.replace(/^=/, ''));
      if (m) { sheetName = m[1] || m[2]; ref = m[3]; }
      const rg = U.parseRange(ref.replace(/\$/g, ''));
      if (!rg) { this.toast('"' + t + '" geçerli bir adres değil (ör. B5 veya A1:C10)', 'error'); return; }
      if (sheetName) { const i = this.wb.sheets.findIndex((s) => s.name.toLowerCase() === sheetName.toLowerCase()); if (i >= 0) this.app.showSheet(i); }
      this.grid.select(rg.r1, rg.c1, rg.r2, rg.c2);
      this.grid.focus();
    }

    updateNameBox() {
      const s = this.grid.sel;
      const sh = this.sheet;
      let t;
      if (s.r1 === 0 && s.r2 >= sh.rowCount - 1 && s.c1 === 0 && s.c2 >= sh.colCount - 1) t = 'Tümü';
      else if (s.r1 === 0 && s.r2 >= sh.rowCount - 1) t = U.colName(s.c1) + ':' + U.colName(s.c2);
      else if (s.c1 === 0 && s.c2 >= sh.colCount - 1) t = s.r1 + 1 + ':' + (s.r2 + 1);
      else if (s.r1 === s.r2 && s.c1 === s.c2) t = U.addr(s.ar, s.ac);
      else t = U.rangeAddr(s);
      const nb = document.getElementById('name-box');
      if (document.activeElement !== nb) nb.value = t;
    }

    /* ======================= Sayfa sekmeleri ======================= */
    buildTabs() {
      const el = document.getElementById('sheet-tabs');
      const wb = this.wb;
      el.innerHTML = `<button class="tab-add" title="Yeni sayfa">${icon('plus')}</button>` + wb.sheets.map((s, i) =>
        `<div class="stab${i === wb.active ? ' active' : ''}" data-i="${i}" draggable="true" style="${s.tabColor ? '--tab-color:' + s.tabColor : ''}">${esc(s.name)}</div>`).join('');
      refreshIcons(el);
      el.querySelector('.tab-add').onclick = () => { wb.addSheet(); this.app.showSheet(wb.active); };
      el.querySelectorAll('.stab').forEach((t) => {
        const i = +t.dataset.i;
        t.onclick = () => this.app.showSheet(i);
        t.ondblclick = () => this.renameTab(t, i);
        t.oncontextmenu = (e) => { e.preventDefault(); this.app.showSheet(i); this.tabMenu(i, e.clientX, e.clientY); };
        t.ondragstart = (e) => e.dataTransfer.setData('text/plain', String(i));
        t.ondragover = (e) => e.preventDefault();
        t.ondrop = (e) => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); if (from !== i) { wb.moveSheet(from, i); this.app.showSheet(wb.active); } };
      });
    }

    renameTab(t, i) {
      const sh = this.wb.sheets[i];
      t.contentEditable = 'true';
      t.focus();
      document.getSelection().selectAllChildren(t);
      const done = (ok) => {
        t.contentEditable = 'false';
        t.onblur = t.onkeydown = null;
        if (ok && !this.wb.renameSheet(sh, t.textContent)) { if (t.textContent.trim() !== sh.name) this.toast('Bu ad kullanılamaz (boş ya da başka bir sayfada var).', 'error'); }
        this.buildTabs();
        this.grid.focus();
      };
      t.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') done(false); };
      t.onblur = () => done(true);
    }

    tabMenu(i, x, y) {
      const wb = this.wb;
      this.menu([
        { icon: 'pencil', label: 'Yeniden adlandır', run: () => this.renameTab(document.querySelector(`.stab[data-i="${i}"]`), i) },
        { icon: 'copy', label: 'Çoğalt', run: () => { wb.duplicateSheet(i); this.app.showSheet(wb.active); } },
        { icon: 'palette', label: 'Sekme rengi', run: () => this.tabColorMenu(i, x, y) },
        { icon: 'arrow-left', label: 'Sola taşı', disabled: i === 0, run: () => { wb.moveSheet(i, i - 1); this.app.showSheet(wb.active); } },
        { icon: 'arrow-right', label: 'Sağa taşı', disabled: i === wb.sheets.length - 1, run: () => { wb.moveSheet(i, i + 1); this.app.showSheet(wb.active); } },
        '-',
        { icon: 'trash-2', label: 'Sil', danger: true, disabled: wb.sheets.length < 2, run: async () => { if (await this.confirm('"' + wb.sheets[i].name + '" sayfası silinsin mi? (Ctrl+Z ile geri alabilirsiniz)')) { wb.removeSheet(i); this.app.showSheet(wb.active); } } },
      ], x, y - 10, 'up');
    }

    tabColorMenu(i, x, y) {
      const html = `<div class="color-grid">${COLORS.slice(7, 14).map((c) => `<button class="swatch" data-c="${c}" style="background:${c}"></button>`).join('')}<button class="swatch none" data-c="">✕</button></div>`;
      const pop = this.popup(html, x, y - 80, 'color-pop');
      pop.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => {
        const sh = this.wb.sheets[i];
        this.wb.tx('Sekme rengi', () => { this.wb.history.recordMeta(sh); sh.tabColor = b.dataset.c || null; });
        this.closePopup();
        this.buildTabs();
      }));
    }

    /* ======================= Durum çubuğu ======================= */
    updateStatus() {
      const s = this.grid.sel;
      const sh = this.sheet;
      const el = document.getElementById('status-stats');
      const ext = sh.extent();
      let n = 0, cnt = 0, sum = 0, min = Infinity, max = -Infinity;
      const multi = s.r1 !== s.r2 || s.c1 !== s.c2;
      if (multi) {
        const r2 = Math.min(s.r2, ext.r), c2 = Math.min(s.c2, ext.c);
        for (let r = s.r1; r <= r2; r++) {
          if (sh.isRowHidden(r)) continue;
          for (let c = s.c1; c <= c2; c++) {
            const v = sh.displayValue(r, c);
            if (v === null || v === '') continue;
            cnt++;
            if (typeof v === 'number') { n++; sum += v; if (v < min) min = v; if (v > max) max = v; }
          }
        }
      }
      if (!multi || !cnt) { el.innerHTML = ''; return; }
      const nf = (sh.cells.get(U.key(s.ar, s.ac)) || {}).st;
      const isDate = nf && nf.nf && Fmt.isDateFormat(nf.nf);
      const f = (v) => Fmt.format(Number(v.toPrecision(12)), nf && nf.nf ? nf.nf : 'General').text;
      const items = !n ? [['Say', String(cnt)]] : isDate ? [['Say', String(cnt)], ['En erken', f(min)], ['En geç', f(max)], ['Fark', Math.round(max - min) + ' gün']] : [['Toplam', f(sum)], ['Ortalama', f(sum / n)], ['Say', String(cnt)], ['En küçük', f(min)], ['En büyük', f(max)]];
      el.innerHTML = items.map(([k, v]) => `<button class="stat" title="Kopyalamak için tıklayın">${k}: <b>${esc(v)}</b></button>`).join('');
      el.querySelectorAll('.stat').forEach((b) => (b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(b.querySelector('b').textContent); this.toast('Panoya kopyalandı: ' + b.querySelector('b').textContent, 'info', 1200); }));
    }

    statusHint(t) { document.getElementById('status-hint').textContent = t || ''; }

    /* ======================= Akıllı panel ======================= */
    updatePanel() {
      const panel = document.getElementById('side-panel');
      document.body.classList.toggle('panel-open', this.panelOpen);
      if (!this.panelOpen) return;
      const g = this.grid;
      const sh = this.sheet;
      const s = g.sel;
      const cell = sh.cells.get(U.key(s.ar, s.ac));
      const v = sh.displayValue(s.ar, s.ac);
      let html = `<div class="sp-head"><span>${icon('sparkles')} Akıllı panel</span><button class="icon-btn" data-act="close" title="Kapat">${icon('x')}</button></div>`;
      html += `<div class="sp-cell"><span class="sp-addr">${U.addr(s.ar, s.ac)}</span>`;
      const editing = g.editing && g.input.value[0] === '=';
      const formula = editing ? g.autoClose(g.input.value).slice(1) : cell && cell.f;
      if (formula !== undefined && formula !== null) {
        html += `<code class="sp-formula">=${esc(formula)}</code></div>`;
        const ex = PX.Explain.explainFormula(formula, { sheet: sh, r: s.ar, c: s.ac });
        html += '<div class="sp-sec"><h4>' + icon('message-square-text') + ' Bu formül ne yapıyor?</h4>';
        html += ex.error ? `<p class="sp-err">${esc(ex.error)}</p>` : `<p class="sp-explain">${ex.html}</p>`;
        html += '</div>';
        if (!editing) {
          html += `<div class="sp-sec"><h4>${icon('equal')} Sonuç</h4><p class="sp-result">${esc(Fmt.format(v, cell.st && cell.st.nf).text || '(boş)')}</p></div>`;
          const steps = PX.Explain.steps(formula, { sheet: sh, r: s.ar, c: s.ac });
          if (steps.length > 1) {
            html += `<div class="sp-sec"><h4>${icon('list-tree')} Adım adım</h4><ol class="sp-steps">` +
              steps.map((st) => `<li><code>${esc(st.expr)}</code> → <b>${esc(typeof st.value === 'string' && st.value.startsWith('[') ? st.value : Fmt.format(st.value).text || '(boş)')}</b></li>`).join('') + '</ol></div>';
          }
        }
      } else {
        html += `<span class="sp-val">${v === null ? '<i>boş</i>' : esc(Fmt.format(v, cell && cell.st && cell.st.nf).text)}</span>`;
        if (typeof v === 'number' && cell && cell.st && Fmt.isDateFormat(cell.st.nf)) html += `<span class="muted"> · ${Fmt.DAYS_TR[U.serialParts(v).dow]}</span>`;
        if (typeof v === 'string' && /^\s*-?[\d.,]+\s*$/.test(v)) html += `<div class="sp-warn">${icon('triangle-alert')} Bu değer sayı gibi görünüyor ama <b>metin</b> olarak saklanıyor; hesaplamalara katılmaz. <button class="link" data-act="toNumber">Sayıya çevir</button></div>`;
        if (typeof v === 'string' && v !== v.trim()) html += `<div class="sp-warn">${icon('triangle-alert')} Başında/sonunda boşluk var; aramalarda eşleşmeyi bozabilir. <button class="link" data-act="trim">Temizle</button></div>`;
        html += '</div>';
      }
      if (v && typeof v === 'object' && v.e) {
        const h = PX.Explain.errorHelp(v);
        html += `<div class="sp-sec sp-errbox"><h4>${icon('circle-alert')} ${esc(h.code)} — ${esc(h.title)}</h4><p>${esc(h.why)}</p><ul>${h.fix.map((f) => '<li>' + esc(f) + '</li>').join('')}</ul></div>`;
      }
      if (cell && cell.f !== undefined && !editing) {
        const deps = PX.Explain.dependents(sh, s.ar, s.ac);
        if (deps.length) html += `<div class="sp-sec"><h4>${icon('waypoints')} Bu hücreyi kullananlar</h4><div class="chips">${deps.slice(0, 12).map((d) => `<button class="chip" data-go="${esc(d.sheet.name)}!${U.addr(d.r, d.c)}">${d.sheet !== sh ? esc(d.sheet.name) + '!' : ''}${U.addr(d.r, d.c)}</button>`).join('')}</div></div>`;
      }
      const multi = s.r1 !== s.r2 || s.c1 !== s.c2;
      if (multi && !editing) {
        html += `<div class="sp-sec"><h4>${icon('zap')} Hızlı analiz · ${U.rangeAddr(s)}</h4><div class="qa-grid">
          <button data-run="chartColumn">${icon('chart-column')}Grafik</button>
          <button data-run="totals">${icon('sigma')}Toplam satırı</button>
          <button data-run="qaBars">${icon('chart-bar')}Veri çubuğu</button>
          <button data-run="qaScale">${icon('palette')}Renk skalası</button>
          <button data-run="qaTop">${icon('trophy')}En yüksek 10</button>
          <button data-run="qaDup">${icon('copy')}Yinelenenleri boya</button>
          <button data-run="formatTable">${icon('table')}Tablo yap</button>
          <button data-run="pivot">${icon('table-2')}Özet tablo</button>
        </div></div>`;
      }
      if (!formula && !multi) {
        html += `<div class="sp-sec"><h4>${icon('lightbulb')} İpuçları</h4><ul class="tips">
          <li><b>=</b> yazıp fonksiyon adını Türkçe ya da İngilizce yazın; öneri listesinden <kbd>Tab</kbd> ile seçin.</li>
          <li>Formül yazarken hücrelere tıklayarak başvuru ekleyin, <kbd>F4</kbd> ile <code>$</code> ekleyin.</li>
          <li>Zor formüller için <button class="link" data-run="wizard">Formül sihirbazı</button>'nı kullanın.</li>
          <li><kbd>Ctrl</kbd>+<kbd>K</kbd> ile her komutu adıyla arayın.</li>
          <li>Tutamacı sürükleyerek seri doldurun: 1, 2… · Ocak, Şubat… · Ürün 1, Ürün 2…</li></ul></div>`;
      }
      panel.innerHTML = html;
      refreshIcons(panel);
      panel.onclick = (e) => {
        const a = e.target.closest('[data-act]');
        if (a) {
          if (a.dataset.act === 'close') this.cmd('togglePanel');
          if (a.dataset.act === 'toNumber') this.cmd('toNumber');
          if (a.dataset.act === 'trim') this.cmd('trim');
        }
        const r = e.target.closest('[data-run]');
        if (r) this.cmd(r.dataset.run);
        const go = e.target.closest('[data-go]');
        if (go) this.goTo(go.dataset.go);
      };
    }

    /* ======================= Genel bileşenler ======================= */
    toast(msg, type = 'info', ms = 3000) {
      const box = document.getElementById('toasts');
      const t = document.createElement('div');
      t.className = 'toast ' + type;
      const ic = { ok: 'circle-check', error: 'circle-x', warn: 'triangle-alert', info: 'info' }[type] || 'info';
      t.innerHTML = icon(ic) + '<span>' + esc(msg) + '</span>';
      box.appendChild(t);
      refreshIcons(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
    }

    popup(html, x, y, cls = '') {
      this.closePopup();
      const p = document.createElement('div');
      p.className = 'popup ' + cls;
      p.innerHTML = html;
      document.body.appendChild(p);
      refreshIcons(p);
      const w = p.offsetWidth, h = p.offsetHeight;
      p.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 8)) + 'px';
      p.style.top = Math.max(4, Math.min(y, window.innerHeight - h - 8)) + 'px';
      this._popup = p;
      setTimeout(() => {
        this._outside = (e) => { if (!p.contains(e.target)) this.closePopup(); };
        document.addEventListener('mousedown', this._outside);
      }, 0);
      this._esc = (e) => { if (e.key === 'Escape') { this.closePopup(); this.grid.focus(); } };
      document.addEventListener('keydown', this._esc);
      return p;
    }

    closePopup() {
      if (this._popup) { this._popup.remove(); this._popup = null; }
      if (this._outside) document.removeEventListener('mousedown', this._outside);
      if (this._esc) document.removeEventListener('keydown', this._esc);
      this._outside = this._esc = null;
    }

    menu(items, x, y, cls = '') {
      const html = '<div class="menu">' + items.map((it, i) => it === '-' ? '<div class="menu-sep"></div>' :
        `<button class="menu-item${it.danger ? ' danger' : ''}" data-i="${i}" ${it.disabled ? 'disabled' : ''}>${it.icon ? icon(it.icon) : '<span class="mi-pad"></span>'}<span>${it.html ? it.label : esc(it.label)}</span>${it.keys ? '<kbd>' + esc(it.keys) + '</kbd>' : ''}</button>`).join('') + '</div>';
      const p = this.popup(html, x, y, 'menu-pop ' + cls);
      p.querySelectorAll('.menu-item').forEach((b) => (b.onclick = () => { const it = items[+b.dataset.i]; this.closePopup(); it.run(); if (!document.querySelector('.modal')) this.grid.focus(); }));
      return p;
    }

    contextMenu(x, y, area) {
      const run = (id) => () => this.cmd(id);
      const common = [
        { icon: 'scissors', label: 'Kes', keys: 'Ctrl+X', run: run('cut') },
        { icon: 'copy', label: 'Kopyala', keys: 'Ctrl+C', run: run('copy') },
        { icon: 'clipboard-paste', label: 'Yapıştır', keys: 'Ctrl+V', run: run('paste') },
        { icon: 'clipboard-type', label: 'Yalnızca değerleri yapıştır', run: run('pasteValues'), disabled: !this.grid.clip },
        '-',
      ];
      let items;
      if (area === 'colHeader') items = common.concat([
        { icon: 'between-vertical-start', label: 'Sola sütun ekle', run: run('insertCol') },
        { icon: 'between-vertical-end', label: 'Sütunu sil', run: run('deleteCol') },
        { icon: 'eye-off', label: 'Gizle', run: () => PX.Features.hide('c') },
        { icon: 'eye', label: 'Göster', run: () => PX.Features.hide('c', true) },
        { icon: 'move-horizontal', label: 'Genişliği otomatik sığdır', run: () => PX.Features.autofit('col', this.grid.sel.c1) },
        { icon: 'ruler', label: 'Sütun genişliği…', run: () => this.sizeDialog('col') },
        '-', { icon: 'arrow-down-a-z', label: 'A → Z sırala', run: run('sortAsc') }, { icon: 'arrow-down-z-a', label: 'Z → A sırala', run: run('sortDesc') },
      ]);
      else if (area === 'rowHeader') items = common.concat([
        { icon: 'between-horizontal-start', label: 'Üste satır ekle', run: run('insertRow') },
        { icon: 'between-horizontal-end', label: 'Satırı sil', run: run('deleteRow') },
        { icon: 'eye-off', label: 'Gizle', run: () => PX.Features.hide('r') },
        { icon: 'eye', label: 'Göster', run: () => PX.Features.hide('r', true) },
        { icon: 'ruler', label: 'Satır yüksekliği…', run: () => this.sizeDialog('row') },
      ]);
      else items = common.concat([
        { icon: 'between-horizontal-start', label: 'Satır ekle', run: run('insertRow') },
        { icon: 'between-vertical-start', label: 'Sütun ekle', run: run('insertCol') },
        { icon: 'between-horizontal-end', label: 'Satırı sil', run: run('deleteRow') },
        { icon: 'between-vertical-end', label: 'Sütunu sil', run: run('deleteCol') },
        { icon: 'eraser', label: 'İçerikleri temizle', keys: 'Delete', run: () => this.app.clear('contents') },
        '-',
        { icon: 'arrow-down-a-z', label: 'A → Z sırala', run: run('sortAsc') },
        { icon: 'filter', label: 'Bu değere göre filtrele', run: run('filterByValue') },
        { icon: 'sticky-note', label: 'Not ekle / düzenle', run: run('note') },
        { icon: 'list-checks', label: 'Açılır liste / doğrulama', run: run('validation') },
        { icon: 'swatch-book', label: 'Koşullu biçim', run: run('condFormat') },
        { icon: 'chart-column', label: 'Grafik oluştur', run: run('chartColumn') },
        '-',
        { icon: 'hash', label: 'Hücre biçimi…', run: () => this.customFormatDialog() },
      ]);
      this.menu(items, x, y);
    }

    modal(title, body, buttons = [], opts = {}) {
      return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.className = 'modal-wrap';
        wrap.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close title="Kapat">${icon('x')}</button></div><div class="modal-body">${body}</div>${buttons.length ? '<div class="modal-foot">' + buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}" data-b="${i}">${esc(b.label)}</button>`).join('') + '</div>' : ''}</div>`;
        document.body.appendChild(wrap);
        refreshIcons(wrap);
        const el = wrap.querySelector('.modal');
        const close = (val) => { wrap.remove(); document.removeEventListener('keydown', key); resolve(val); if (!opts.keepFocus) setTimeout(() => this.grid.focus(), 0); };
        const key = (e) => {
          if (e.key === 'Escape') { e.preventDefault(); close(null); }
          if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA' && !e.target.closest('.no-enter')) {
            const pi = buttons.findIndex((b) => b.primary);
            if (pi >= 0) { e.preventDefault(); const r = buttons[pi].run ? buttons[pi].run(el) : pi; if (r !== false) close(r === undefined ? pi : r); }
          }
        };
        document.addEventListener('keydown', key);
        wrap.querySelector('[data-close]').onclick = () => close(null);
        wrap.onmousedown = (e) => { if (e.target === wrap) close(null); };
        wrap.querySelectorAll('[data-b]').forEach((b) => (b.onclick = () => {
          const bt = buttons[+b.dataset.b];
          const r = bt.run ? bt.run(el) : +b.dataset.b;
          if (r !== false) close(r === undefined ? +b.dataset.b : r);
        }));
        if (opts.onOpen) opts.onOpen(el, close);
        const f = el.querySelector('[autofocus], input, select, textarea');
        if (f) setTimeout(() => { f.focus(); if (f.select) f.select(); }, 30);
      });
    }

    async confirm(msg) {
      const r = await this.modal('Onay', `<p>${esc(msg)}</p>`, [{ label: 'Vazgeç' }, { label: 'Evet', primary: true, run: () => true }]);
      return r === true;
    }

    async prompt(title, label, value = '') {
      return this.modal(title, `<label class="field"><span>${esc(label)}</span><input class="inp" value="${esc(value)}" autofocus></label>`,
        [{ label: 'Vazgeç' }, { label: 'Tamam', primary: true, run: (el) => el.querySelector('input').value }]);
    }

    /** Diyalog içinden ızgarada aralık seçtirme */
    pickRange(input) {
      const wrap = input.closest('.modal-wrap');
      wrap.classList.add('picking');
      const bar = document.createElement('div');
      bar.className = 'pick-bar';
      bar.innerHTML = `${icon('mouse-pointer-click')}<span>Tabloda aralığı seçin: <b class="pick-addr">${esc(input.value || '')}</b></span><button class="btn primary">Tamam</button>`;
      document.body.appendChild(bar);
      refreshIcons(bar);
      const upd = () => { const s = this.grid.sel; bar.querySelector('.pick-addr').textContent = (this.sheet !== this._pickSheet ? PX.F.quoteSheet(this.sheet.name) + '!' : '') + U.rangeAddr(s); };
      this._pickSheet = this.sheet;
      this.grid.on('select', upd);
      const done = () => {
        input.value = bar.querySelector('.pick-addr').textContent;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        bar.remove();
        wrap.classList.remove('picking');
        this.grid.listeners.select = this.grid.listeners.select.filter((f) => f !== upd);
        document.removeEventListener('keydown', key, true);
        input.focus();
      };
      const key = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(); } };
      document.addEventListener('keydown', key, true);
      bar.querySelector('button').onclick = done;
      this.grid.focus();
    }

    rangeField(label, value, name, hint) {
      return `<label class="field"><span>${esc(label)}</span><div class="range-field"><input class="inp" name="${name}" value="${esc(value || '')}" placeholder="ör. A2:A100"><button class="icon-btn pick" type="button" title="Tablodan seç">${icon('mouse-pointer-click')}</button></div>${hint ? '<small>' + hint + '</small>' : ''}</label>`;
    }

    bindPickers(el) {
      el.querySelectorAll('.pick').forEach((b) => (b.onclick = () => this.pickRange(b.previousElementSibling)));
    }

    /* ======================= Diyaloglar ======================= */
    customFormatDialog() {
      const g = this.grid;
      const cell = this.sheet.cells.get(U.key(g.sel.ar, g.sel.ac));
      const cur = (cell && cell.st && cell.st.nf) || 'General';
      const v = this.sheet.displayValue(g.sel.ar, g.sel.ac);
      const sample = typeof v === 'number' ? v : 1234.5678;
      const presets = Fmt.PRESETS.concat([
        { label: 'Telefon', code: '0 (###) ### ## ##' }, { label: 'Negatif kırmızı', code: '#,##0.00;[Red]-#,##0.00' },
        { label: 'Ay ve yıl', code: 'mmmm yyyy' }, { label: 'Gün adı', code: 'dddd' }, { label: 'Süre (saat)', code: '[h]:mm' },
        { label: 'Binler (K)', code: '#,##0.0,"K"' }, { label: 'Milyon (M)', code: '#,##0.0,,"M"' },
      ]);
      const body = `<div class="fmt-dialog"><div class="fmt-list">${presets.map((p) => `<button class="fmt-item" data-code="${esc(p.code)}"><span>${esc(p.label)}</span><small>${esc(Fmt.format(sample, p.code).text)}</small></button>`).join('')}</div>
        <div class="fmt-edit"><label class="field"><span>Biçim kodu</span><input class="inp" id="fmt-code" value="${esc(cur)}"></label>
        <div class="fmt-preview">Önizleme: <b id="fmt-prev"></b></div>
        <small class="muted">0 = rakam · # = isteğe bağlı rakam · , = binlik · % = yüzde · "metin" · dd.mm.yyyy tarih · [Red] renk · ; ile pozitif;negatif;sıfır bölümleri</small></div></div>`;
      this.modal('Hücre biçimi', body, [{ label: 'Vazgeç' }, { label: 'Uygula', primary: true, run: (el) => { const c = el.querySelector('#fmt-code').value.trim(); this.app.style({ nf: c && c !== 'General' ? c : null }); } }], {
        cls: 'wide',
        onOpen: (el) => {
          const inp = el.querySelector('#fmt-code'), prev = el.querySelector('#fmt-prev');
          const upd = () => { try { prev.textContent = Fmt.format(sample, inp.value || 'General').text; } catch (e) { prev.textContent = '—'; } };
          inp.oninput = upd;
          upd();
          el.querySelectorAll('.fmt-item').forEach((b) => (b.onclick = () => { inp.value = b.dataset.code; upd(); }));
        },
      });
    }

    sizeDialog(type) {
      const g = this.grid, sh = this.sheet;
      const cur = type === 'col' ? sh.colWidth(g.sel.c1) : sh.rowHeight(g.sel.r1);
      this.prompt(type === 'col' ? 'Sütun genişliği' : 'Satır yüksekliği', 'Piksel', String(Math.round(cur))).then((v) => {
        const n = parseFloat(v);
        if (!n || n < 1) return;
        const s = g.sel;
        this.wb.tx('Boyut', () => {
          this.wb.history.recordMeta(sh);
          if (type === 'col') for (let c = s.c1; c <= s.c2; c++) sh.colW[c] = n;
          else for (let r = s.r1; r <= s.r2; r++) sh.rowH[r] = n;
          sh.invalidate();
        });
      });
    }

    findDialog(replace) {
      let hits = [], idx = -1;
      const body = `<div class="find-dialog"><label class="field"><span>Aranan</span><input class="inp" id="f-q" autofocus></label>
        <label class="field ${replace ? '' : 'hidden'}" id="f-rw"><span>Yeni değer</span><input class="inp" id="f-r"></label>
        <div class="checks"><label><input type="checkbox" id="f-case"> Büyük/küçük harf duyarlı</label><label><input type="checkbox" id="f-whole"> Hücrenin tamamı</label><label><input type="checkbox" id="f-all"> Tüm sayfalarda</label><label><input type="checkbox" id="f-form"> Formüllerde ara</label></div>
        <div class="find-res" id="f-res"></div></div>`;
      this.modal(replace ? 'Bul ve değiştir' : 'Bul', body, [
        { label: replace ? 'Bul' : 'Değiştir modu', run: (el) => { if (!replace) { el.querySelector('#f-rw').classList.remove('hidden'); replace = true; return false; } return false; } },
        { label: 'Tümünü değiştir', run: (el) => {
          if (!replace) { el.querySelector('#f-rw').classList.remove('hidden'); replace = true; return false; }
          const n = PX.Features.replaceAll(el.querySelector('#f-q').value, el.querySelector('#f-r').value, opts(el));
          this.toast(n + ' hücrede değiştirildi', 'ok');
          return false;
        } },
        { label: 'Sonraki', primary: true, run: (el) => {
          if (!hits.length) hits = PX.Features.findAll(el.querySelector('#f-q').value, opts(el));
          if (!hits.length) { el.querySelector('#f-res').textContent = 'Bulunamadı'; return false; }
          idx = (idx + 1) % hits.length;
          const h = hits[idx];
          const si = this.wb.sheets.indexOf(h.sheet);
          if (si !== this.wb.active) this.app.showSheet(si);
          this.grid.select(h.r, h.c);
          el.querySelector('#f-res').textContent = `${idx + 1} / ${hits.length} — ${h.sheet.name}!${U.addr(h.r, h.c)}: ${h.text.slice(0, 60)}`;
          return false;
        } },
      ], { keepFocus: true, onOpen: (el) => el.querySelectorAll('input').forEach((i) => (i.oninput = i.onchange = () => { hits = []; idx = -1; })) });
      const opts = (el) => ({ matchCase: el.querySelector('#f-case').checked, whole: el.querySelector('#f-whole').checked, allSheets: el.querySelector('#f-all').checked, inFormulas: el.querySelector('#f-form').checked });
    }

    functionDialog() {
      const tr = Fmt.settings.locale === 'tr';
      const cats = [...new Set(PX.E.meta.map((m) => m.cat))];
      const body = `<div class="fn-dialog"><input class="inp" id="fn-q" placeholder="Ne yapmak istiyorsunuz? ör. topla, ara, tarih farkı, büyük harf…" autofocus>
        <div class="fn-cats"><button class="chip active" data-cat="">Tümü</button>${cats.map((c) => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="fn-list" id="fn-list"></div><div class="fn-detail" id="fn-detail"></div></div>`;
      let sel = null, cat = '';
      const synonyms = { ara: ['VLOOKUP', 'XLOOKUP', 'MATCH', 'INDEX', 'SEARCH', 'FIND'], bul: ['VLOOKUP', 'XLOOKUP', 'FIND', 'SEARCH', 'MATCH'], getir: ['XLOOKUP', 'VLOOKUP', 'INDEX'], topla: ['SUM', 'SUMIF', 'SUMIFS', 'SUMPRODUCT'], say: ['COUNT', 'COUNTA', 'COUNTIF', 'COUNTIFS', 'COUNTBLANK'], koşul: ['IF', 'IFS', 'SUMIF', 'COUNTIF', 'AVERAGEIF'], tarih: ['TODAY', 'DATE', 'DATEDIF', 'EDATE', 'EOMONTH', 'NETWORKDAYS', 'YEAR', 'MONTH', 'DAY'], fark: ['DATEDIF', 'DAYS', 'NETWORKDAYS'], yaş: ['DATEDIF'], birleştir: ['TEXTJOIN', 'CONCAT', 'CONCATENATE'], ortalama: ['AVERAGE', 'AVERAGEIF', 'AVERAGEIFS', 'MEDIAN'], yuvarla: ['ROUND', 'ROUNDUP', 'ROUNDDOWN', 'MROUND'], kredi: ['PMT', 'NPER', 'RATE'], taksit: ['PMT'], faiz: ['PMT', 'RATE', 'FV', 'PV'], benzersiz: ['UNIQUE'], tekrar: ['UNIQUE', 'COUNTIF'], filtre: ['FILTER'], sırala: ['SORT', 'SORTBY', 'RANK'], hata: ['IFERROR', 'IFNA', 'ISERROR'], boşluk: ['TRIM', 'CLEAN'], harf: ['UPPER', 'LOWER', 'PROPER'], böl: ['TEXTSPLIT', 'TEXTBEFORE', 'TEXTAFTER', 'MID'] };
      const render = (el) => {
        const q = U.foldKey(el.querySelector('#fn-q').value.trim());
        let list = PX.E.meta.filter((m) => !cat || m.cat === cat);
        if (q) {
          const syn = new Set();
          for (const [k, arr] of Object.entries(synonyms)) if (U.foldKey(k).startsWith(q) || q.startsWith(U.foldKey(k))) arr.forEach((x) => syn.add(x));
          list = list.filter((m) => syn.has(m.name) || U.foldKey(m.name).includes(q) || U.foldKey(m.tr || '').includes(q) || U.foldKey(m.desc).includes(q));
          list.sort((a, b) => (syn.has(b.name) ? 1 : 0) - (syn.has(a.name) ? 1 : 0));
        }
        el.querySelector('#fn-list').innerHTML = list.map((m) => `<button class="fn-item${sel === m ? ' active' : ''}" data-n="${m.name}"><b>${esc(tr ? m.tr : m.name)}</b><span class="muted">${esc(tr ? m.name : m.tr || '')}</span><small>${esc(m.desc)}</small></button>`).join('') || '<p class="muted">Sonuç yok</p>';
        el.querySelectorAll('.fn-item').forEach((b) => {
          b.onclick = () => { sel = PX.E.meta.find((m) => m.name === b.dataset.n); render(el); };
          b.ondblclick = () => { sel = PX.E.meta.find((m) => m.name === b.dataset.n); el.querySelector('[data-b="1"]').click(); };
        });
        const d = el.querySelector('#fn-detail');
        d.innerHTML = sel ? `<h4>${esc(tr ? sel.tr : sel.name)}(${esc(sel.args)})</h4><p>${esc(sel.desc)}</p><p class="muted">İngilizce adı: ${esc(sel.name)} · Kategori: ${esc(sel.cat)}</p>` : '<p class="muted">Bir fonksiyon seçin. Çift tıklayarak ekleyebilirsiniz.</p>';
      };
      this.modal('Fonksiyon ekle', body, [{ label: 'Vazgeç' }, { label: 'Ekle', primary: true, run: () => { if (!sel) return false; setTimeout(() => this.app.insertFunctionText(tr ? sel.tr : sel.name), 10); } }], {
        cls: 'wide',
        keepFocus: true,
        onOpen: (el) => {
          el.querySelector('#fn-q').oninput = () => render(el);
          el.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { cat = b.dataset.cat; el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('active', x === b)); render(el); }));
          render(el);
        },
      });
    }

    /** Formül sihirbazı: yaygın ihtiyaçları adım adım formüle dönüştürür */
    wizardDialog() {
      const g = this.grid;
      const sh = this.sheet;
      const rg = PX.Features.currentRegion(sh, g.sel.ar, g.sel.ac);
      const tasks = [
        { id: 'lookup', icon: 'search', title: 'Başka tablodan değer getir', desc: 'Ürün koduna göre fiyatı getirmek gibi (DÜŞEYARA / ÇAPRAZARA)' },
        { id: 'sumif', icon: 'sigma', title: 'Koşula göre topla', desc: '"İstanbul" satışlarının toplamı gibi' },
        { id: 'countif', icon: 'hash', title: 'Koşula göre say', desc: 'Kaç kişi 50\'nin üstünde aldı?' },
        { id: 'if', icon: 'git-branch', title: 'Eğer … ise … değilse …', desc: 'Not 50\'den büyükse "Geçti", değilse "Kaldı"' },
        { id: 'datediff', icon: 'calendar-range', title: 'İki tarih arasındaki fark', desc: 'Yaş, kıdem, gün sayısı' },
        { id: 'join', icon: 'link', title: 'Metinleri birleştir', desc: 'Ad + Soyad → "Ad Soyad"' },
        { id: 'percent', icon: 'percent', title: 'Yüzde / değişim hesapla', desc: 'Artış oranı, toplam içindeki pay' },
        { id: 'loan', icon: 'landmark', title: 'Kredi taksiti hesapla', desc: 'Tutar, faiz ve vadeye göre aylık taksit' },
      ];
      const body = `<div class="wiz"><div class="wiz-tasks">${tasks.map((t) => `<button class="wiz-task" data-t="${t.id}">${icon(t.icon)}<div><b>${esc(t.title)}</b><small>${esc(t.desc)}</small></div></button>`).join('')}</div><div class="wiz-form" id="wiz-form"><p class="muted">Soldan ne yapmak istediğinizi seçin. Paxcel formülü sizin için yazar ve ne yaptığını açıklar.</p></div></div>`;
      const colsOf = (c) => {
        const head = sh.displayValue(rg.r1, c);
        return typeof head === 'string' && rg.r2 > rg.r1 ? U.addr(rg.r1 + 1, c, true, true) + ':' + U.addr(rg.r2, c, true, true) : '';
      };
      const curCol = colsOf(g.sel.ac);
      const forms = {
        lookup: () => this.rangeField('Aranan değer (hücre)', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 1)), 'a', 'Örn. ürün kodunun yazılı olduğu hücre') + this.rangeField('Nerede aranacak? (sütun)', curCol, 'b', 'Kodların bulunduğu sütun') + this.rangeField('Hangi sütundan değer getirilecek?', '', 'c', 'Fiyatların bulunduğu sütun (aynı uzunlukta)') + '<label class="field"><span>Bulunamazsa gösterilecek</span><input class="inp" name="d" value="Bulunamadı"></label>',
        sumif: () => this.rangeField('Toplanacak sütun', curCol, 'a') + this.rangeField('Koşulun bakılacağı sütun', '', 'b') + '<label class="field"><span>Koşul</span><input class="inp" name="c" placeholder="İstanbul   ya da   >100   ya da   <>İptal"></label>',
        countif: () => this.rangeField('Sayılacak aralık', curCol, 'a') + '<label class="field"><span>Koşul</span><input class="inp" name="b" placeholder=">50   ya da   Evet   ya da   *ankara*"></label>',
        if: () => this.rangeField('Kontrol edilecek hücre', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 1)), 'a') + `<label class="field"><span>Koşul</span><div class="row"><select class="inp" name="op"><option value=">">büyükse</option><option value=">=">büyük veya eşitse</option><option value="<">küçükse</option><option value="<=">küçük veya eşitse</option><option value="=">eşitse</option><option value="<>">eşit değilse</option></select><input class="inp" name="b" placeholder="50"></div></label><label class="field"><span>Koşul doğruysa</span><input class="inp" name="c" value="Geçti"></label><label class="field"><span>Değilse</span><input class="inp" name="d" value="Kaldı"></label>`,
        datediff: () => this.rangeField('Başlangıç tarihi', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 1)), 'a') + this.rangeField('Bitiş tarihi (boşsa bugün)', '', 'b') + '<label class="field"><span>Birim</span><select class="inp" name="c"><option value="Y">Yıl (yaş, kıdem)</option><option value="M">Ay</option><option value="D">Gün</option><option value="NW">İş günü</option></select></label>',
        join: () => this.rangeField('Birleştirilecek hücreler', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 2)) + ':' + U.addr(g.sel.ar, Math.max(0, g.sel.ac - 1)), 'a') + '<label class="field"><span>Ayırıcı</span><input class="inp" name="b" value=" "></label>',
        percent: () => '<label class="field"><span>Hesap</span><select class="inp" name="m"><option value="chg">Değişim oranı (yeni − eski) / eski</option><option value="share">Toplam içindeki pay</option><option value="of">Bir sayının yüzdesi</option></select></label>' + this.rangeField('Birinci değer (eski / parça / sayı)', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 2)), 'a') + this.rangeField('İkinci değer (yeni / toplam aralığı / yüzde)', U.addr(g.sel.ar, Math.max(0, g.sel.ac - 1)), 'b'),
        loan: () => '<label class="field"><span>Kredi tutarı</span><input class="inp" name="a" value="100000"></label><label class="field"><span>Aylık faiz (%)</span><input class="inp" name="b" value="3"></label><label class="field"><span>Vade (ay)</span><input class="inp" name="c" value="12"></label><small class="muted">Hücre adresi de yazabilirsiniz (ör. B2).</small>',
      };
      const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
      const numOrRef = (s) => (/^[A-Za-z]{1,3}\d+$|^\$?[A-Za-z]{1,3}\$?\d+$/.test(s.trim()) ? s.trim() : String(Fmt.parseInput(s).v ?? 0).replace('.', '.'));
      const build = (t, f) => {
        const v = (n) => (f.querySelector(`[name="${n}"]`) || {}).value || '';
        switch (t) {
          case 'lookup': return `=ÇAPRAZARA(${v('a')};${v('b')};${v('c')};${q(v('d'))})`;
          case 'sumif': return `=ETOPLA(${v('b')};${q(v('c'))};${v('a')})`;
          case 'countif': return `=EĞERSAY(${v('a')};${q(v('b'))})`;
          case 'if': { const b = v('b'); const bb = typeof Fmt.parseInput(b).v === 'number' ? b : q(b); return `=EĞER(${v('a')}${v('op')}${bb};${q(v('c'))};${q(v('d'))})`; }
          case 'datediff': { const end = v('b') || 'BUGÜN()'; return v('c') === 'NW' ? `=TAMİŞGÜNÜ(${v('a')};${end})` : `=ETARİHLİ(${v('a')};${end};"${v('c')}")`; }
          case 'join': return `=METİNBİRLEŞTİR(${q(v('b'))};DOĞRU;${v('a')})`;
          case 'percent': return v('m') === 'chg' ? `=(${v('b')}-${v('a')})/${v('a')}` : v('m') === 'share' ? `=${v('a')}/TOPLA(${v('b')})` : `=${v('a')}*${v('b')}/100`;
          case 'loan': return `=DEVRESEL_ÖDEME(${numOrRef(v('b'))}/100;${numOrRef(v('c'))};-${numOrRef(v('a'))})`;
        }
        return '';
      };
      let task = null;
      this.modal('Formül sihirbazı', body, [{ label: 'Vazgeç' }, {
        label: 'Formülü hücreye yaz', primary: true, run: (el) => {
          if (!task) return false;
          const f = build(task, el.querySelector('#wiz-form'));
          const s = this.grid.sel;
          this.wb.tx('Formül sihirbazı', () => {
            this.wb.input(this.sheet, s.ar, s.ac, f);
            if (task === 'percent') this.wb.patchStyle(this.sheet, { r1: s.ar, c1: s.ac, r2: s.ar, c2: s.ac }, { nf: '0.0%' });
            if (task === 'loan') this.wb.patchStyle(this.sheet, { r1: s.ar, c1: s.ac, r2: s.ar, c2: s.ac }, { nf: '#,##0.00 "₺"' });
          });
          this.toast('Formül ' + U.addr(s.ar, s.ac) + ' hücresine yazıldı. Aşağı sürükleyerek diğer satırlara kopyalayabilirsiniz.', 'ok', 4000);
        },
      }], {
        cls: 'wide',
        onOpen: (el) => {
          el.querySelectorAll('.wiz-task').forEach((b) => (b.onclick = () => {
            task = b.dataset.t;
            el.querySelectorAll('.wiz-task').forEach((x) => x.classList.toggle('active', x === b));
            const form = el.querySelector('#wiz-form');
            form.innerHTML = forms[task]() + `<div class="wiz-out"><span>Oluşacak formül (${U.addr(g.sel.ar, g.sel.ac)}):</span><code id="wiz-code"></code><p id="wiz-exp" class="sp-explain"></p></div>`;
            refreshIcons(form);
            this.bindPickers(form);
            const upd = () => {
              const f = build(task, form);
              form.querySelector('#wiz-code').textContent = f;
              const ex = PX.Explain.explainFormula(f.slice(1), { sheet: sh, r: g.sel.ar, c: g.sel.ac });
              form.querySelector('#wiz-exp').innerHTML = ex.html || '';
            };
            form.oninput = form.onchange = upd;
            upd();
          }));
        },
      });
    }

    condFormatDialog() {
      const s = this.grid.sel;
      const types = PX.CF.TYPES;
      const styles = [['Açık kırmızı', '#fce8e6', '#c5221f'], ['Açık yeşil', '#e6f4ea', '#137333'], ['Açık sarı', '#fef7e0', '#b06000'], ['Açık mavi', '#e8f0fe', '#1967d2'], ['Kalın kırmızı yazı', '', '#d93025']];
      const existing = this.sheet.condFormats;
      const body = `<div class="cf-dialog">${this.rangeField('Uygulanacak aralık', U.rangeAddr(PX.Features.targetRange()), 'rg')}
        <label class="field"><span>Kural</span><select class="inp" name="type">${types.map((t) => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}</select></label>
        <div class="row" id="cf-vals"><input class="inp" name="v1" placeholder="değer"><input class="inp hidden" name="v2" placeholder="ve"></div>
        <label class="field" id="cf-style"><span>Biçim</span><select class="inp" name="style">${styles.map((st, i) => `<option value="${i}">${st[0]}</option>`).join('')}</select></label>
        ${existing.length ? `<div class="cf-existing"><h4>Bu sayfadaki kurallar</h4>${existing.map((r, i) => `<div class="cf-rule"><span>${esc(U.rangeAddr(r.range))} · ${esc((types.find((t) => t.id === r.type) || {}).label || r.type)} ${r.v1 ? esc(r.v1) : ''}</span><button class="icon-btn" data-del="${i}" title="Sil">${icon('trash-2')}</button></div>`).join('')}</div>` : ''}</div>`;
      this.modal('Koşullu biçimlendirme', body, [{ label: 'Kapat' }, {
        label: 'Kural ekle', primary: true, run: (el) => {
          const rg = U.parseRange(el.querySelector('[name=rg]').value.replace(/\$/g, '').replace(/^.*!/, ''));
          if (!rg) { this.toast('Aralık geçersiz', 'error'); return false; }
          const type = el.querySelector('[name=type]').value;
          const st = styles[+el.querySelector('[name=style]').value];
          PX.CF.add({ range: rg, type, v1: el.querySelector('[name=v1]').value, v2: el.querySelector('[name=v2]').value, style: { bg: st[1] || undefined, fc: st[2], b: !st[1] } });
          this.toast('Kural eklendi', 'ok');
        },
      }], {
        onOpen: (el) => {
          this.bindPickers(el);
          const sync = () => {
            const t = types.find((x) => x.id === el.querySelector('[name=type]').value);
            el.querySelector('[name=v1]').classList.toggle('hidden', t.args < 1);
            el.querySelector('[name=v2]').classList.toggle('hidden', t.args < 2);
            el.querySelector('#cf-style').classList.toggle('hidden', !!t.visual);
            el.querySelector('[name=v1]').placeholder = t.id === 'formula' ? '=$C2>100' : t.id === 'top' || t.id === 'bottom' ? '10' : 'değer';
          };
          el.querySelector('[name=type]').onchange = sync;
          sync();
          el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
            const sh = this.sheet;
            this.wb.tx('Kuralı sil', () => { this.wb.history.recordMeta(sh); sh.condFormats.splice(+b.dataset.del, 1); });
            b.closest('.cf-rule').remove();
          }));
        },
      });
      void s;
    }

    validationDialog() {
      const rg = this.grid.sel;
      const cur = PX.Features.validationAt(this.sheet, rg.ar, rg.ac);
      const body = `${this.rangeField('Aralık', U.rangeAddr(rg), 'rg')}
        <label class="field"><span>İzin verilen</span><select class="inp" name="type">
          <option value="list">Açılır liste</option><option value="number">Sayı</option><option value="integer">Tam sayı</option>
          <option value="date">Tarih</option><option value="length">Metin uzunluğu</option><option value="none">Kısıtlama yok (kaldır)</option></select></label>
        <div id="v-list"><label class="field"><span>Liste öğeleri (virgülle ayırın) ya da kaynak aralık</span><input class="inp" name="list" placeholder="Evet, Hayır, Belki   veya   =$F$2:$F$10"></label></div>
        <div id="v-range" class="row hidden"><label class="field"><span>En az</span><input class="inp" name="min"></label><label class="field"><span>En çok</span><input class="inp" name="max"></label></div>
        <label class="field"><span>Hata mesajı (isteğe bağlı)</span><input class="inp" name="msg" placeholder="Lütfen listeden seçin"></label>`;
      this.modal('Veri doğrulama / açılır liste', body, [{ label: 'Vazgeç' }, {
        label: 'Uygula', primary: true, run: (el) => {
          const sh = this.sheet;
          const r = U.parseRange(el.querySelector('[name=rg]').value.replace(/\$/g, ''));
          if (!r) { this.toast('Aralık geçersiz', 'error'); return false; }
          const type = el.querySelector('[name=type]').value;
          const listText = el.querySelector('[name=list]').value.trim();
          this.wb.tx('Veri doğrulama', () => {
            this.wb.history.recordMeta(sh);
            sh.validations = sh.validations.filter((v) => !(v.range.r1 >= r.r1 && v.range.r2 <= r.r2 && v.range.c1 >= r.c1 && v.range.c2 <= r.c2));
            if (type !== 'none') {
              const v = { range: r, type, msg: el.querySelector('[name=msg]').value, min: el.querySelector('[name=min]').value, max: el.querySelector('[name=max]').value };
              if (type === 'list') { if (listText.startsWith('=')) v.source = listText; else v.list = listText.split(/[,;]/).map((x) => x.trim()).filter(Boolean); }
              sh.validations.push(v);
            }
          });
          this.toast(type === 'none' ? 'Doğrulama kaldırıldı' : 'Doğrulama uygulandı', 'ok');
        },
      }], {
        onOpen: (el) => {
          this.bindPickers(el);
          const t = el.querySelector('[name=type]');
          const sync = () => { el.querySelector('#v-list').classList.toggle('hidden', t.value !== 'list'); el.querySelector('#v-range').classList.toggle('hidden', t.value === 'list' || t.value === 'none'); };
          if (cur) {
            t.value = cur.type;
            el.querySelector('[name=list]').value = cur.source || (cur.list || []).join(', ');
            el.querySelector('[name=min]').value = cur.min || '';
            el.querySelector('[name=max]').value = cur.max || '';
            el.querySelector('[name=msg]').value = cur.msg || '';
          }
          t.onchange = sync;
          sync();
        },
      });
    }

    sortDialog() {
      const sh = this.sheet;
      const rg = PX.Features.targetRange();
      const header = PX.Features.looksLikeHeader(sh, rg);
      const colOpts = (hdr) => {
        let o = '';
        for (let c = rg.c1; c <= rg.c2; c++) {
          const h = hdr ? Fmt.format(sh.displayValue(rg.r1, c)).text : '';
          o += `<option value="${c}">${esc(U.colName(c) + (h ? ' — ' + h : ''))}</option>`;
        }
        return o;
      };
      const level = (i, hdr) => `<div class="row sort-level"><span class="muted">${i ? 'Sonra' : 'Önce'}</span><select class="inp" name="col">${colOpts(hdr)}</select><select class="inp" name="dir"><option value="1">Artan (A→Z, 0→9)</option><option value="0">Azalan (Z→A, 9→0)</option></select></div>`;
      const body = `<p class="muted">Aralık: <b>${U.rangeAddr(rg)}</b></p><label class="checkline"><input type="checkbox" name="hdr" ${header ? 'checked' : ''}> İlk satır başlık</label><div id="levels">${level(0, header)}</div><button class="btn small" id="add-level">${icon('plus')} Düzey ekle</button>`;
      this.modal('Özel sıralama', body, [{ label: 'Vazgeç' }, {
        label: 'Sırala', primary: true, run: (el) => {
          const keys = [...el.querySelectorAll('.sort-level')].map((l) => ({ col: +l.querySelector('[name=col]').value, asc: l.querySelector('[name=dir]').value === '1' }));
          PX.Features.sort(rg, keys, el.querySelector('[name=hdr]').checked);
        },
      }], {
        onOpen: (el) => {
          el.querySelector('#add-level').onclick = () => { const n = el.querySelectorAll('.sort-level').length; el.querySelector('#levels').insertAdjacentHTML('beforeend', level(n, el.querySelector('[name=hdr]').checked)); };
          el.querySelector('[name=hdr]').onchange = (e) => el.querySelectorAll('.sort-level [name=col]').forEach((s) => { const v = s.value; s.innerHTML = colOpts(e.target.checked); s.value = v; });
        },
      });
    }

    dedupeDialog() {
      const sh = this.sheet;
      const rg = PX.Features.targetRange();
      const header = PX.Features.looksLikeHeader(sh, rg);
      let cols = '';
      for (let c = rg.c1; c <= rg.c2; c++) cols += `<label class="checkline"><input type="checkbox" value="${c}" checked> ${esc(U.colName(c))}${header ? ' — ' + esc(Fmt.format(sh.displayValue(rg.r1, c)).text) : ''}</label>`;
      const body = `<p class="muted">Aralık: <b>${U.rangeAddr(rg)}</b>. Seçilen sütunların hepsi aynı olan satırlardan yalnızca ilki kalır.</p><label class="checkline"><input type="checkbox" name="hdr" ${header ? 'checked' : ''}> İlk satır başlık</label><div class="col-checks">${cols}</div>`;
      this.modal('Yinelenenleri kaldır', body, [{ label: 'Vazgeç' }, {
        label: 'Kaldır', primary: true, run: (el) => {
          const cs = [...el.querySelectorAll('.col-checks input:checked')].map((i) => +i.value);
          if (!cs.length) return false;
          const n = PX.Features.removeDuplicates(rg, cs, el.querySelector('[name=hdr]').checked);
          this.toast(n ? n + ' yinelenen satır kaldırıldı' : 'Yinelenen satır bulunamadı', n ? 'ok' : 'info');
        },
      }]);
    }

    splitDialog() {
      const body = `<p class="muted">Seçili sütundaki metinler, ayırıcıya göre yan sütunlara bölünür.</p><div class="row chips">
        <label class="chip"><input type="radio" name="d" value="," checked> Virgül</label><label class="chip"><input type="radio" name="d" value=";"> Noktalı virgül</label>
        <label class="chip"><input type="radio" name="d" value=" "> Boşluk</label><label class="chip"><input type="radio" name="d" value="-"> Tire</label>
        <label class="chip"><input type="radio" name="d" value="/"> Eğik çizgi</label><label class="chip"><input type="radio" name="d" value="other"> Diğer <input class="inp tiny" name="other"></label></div>`;
      this.modal('Metni sütunlara böl', body, [{ label: 'Vazgeç' }, {
        label: 'Böl', primary: true, run: (el) => {
          let d = el.querySelector('[name=d]:checked').value;
          if (d === 'other') d = el.querySelector('[name=other]').value;
          if (!d) return false;
          PX.Features.splitColumn(d);
        },
      }]);
    }

    namesDialog() {
      const wb = this.wb;
      const list = () => Object.values(wb.names).map((n) => `<div class="cf-rule"><span><b>${esc(n.name)}</b> → ${esc(n.ref)}</span><button class="icon-btn" data-del="${esc(n.name.toLowerCase())}">${icon('trash-2')}</button></div>`).join('') || '<p class="muted">Henüz ad yok.</p>';
      const s = this.grid.sel;
      const body = `<p class="muted">Bir aralığa ad verin, formüllerde adres yerine adı kullanın: <code>=TOPLA(Satışlar)</code></p>
        <div class="row"><input class="inp" name="n" placeholder="Ad (ör. Satışlar)">${this.rangeField('', PX.F.quoteSheet(this.sheet.name) + '!' + U.addr(s.r1, s.c1, true, true) + ':' + U.addr(s.r2, s.c2, true, true), 'ref')}</div><div class="names-list">${list()}</div>`;
      this.modal('Adlandırılmış aralıklar', body, [{ label: 'Kapat' }, {
        label: 'Ad ekle', primary: true, run: (el) => {
          const n = el.querySelector('[name=n]').value.trim();
          if (!/^[A-Za-z_\u00C0-\u024F][\w.\u00C0-\u024F]*$/.test(n) || /^[A-Za-z]{1,3}\d+$/.test(n)) { this.toast('Geçersiz ad (harfle başlamalı, boşluk içermemeli, hücre adresine benzememeli)', 'error'); return false; }
          wb.tx('Ad tanımla', () => { wb.history.recordWorkbook(); wb.names = Object.assign({}, wb.names, { [n.toLowerCase()]: { name: n, ref: el.querySelector('[name=ref]').value.replace(/^=/, '') } }); });
          el.querySelector('.names-list').innerHTML = list();
          refreshIcons(el);
          return false;
        },
      }], {
        onOpen: (el) => {
          this.bindPickers(el);
          el.querySelector('.names-list').onclick = (e) => {
            const d = e.target.closest('[data-del]');
            if (!d) return;
            wb.tx('Adı sil', () => { wb.history.recordWorkbook(); const o = Object.assign({}, wb.names); delete o[d.dataset.del]; wb.names = o; });
            el.querySelector('.names-list').innerHTML = list();
            refreshIcons(el);
          };
        },
      });
    }

    noteDialog() {
      const s = this.grid.sel;
      const sh = this.sheet;
      const cell = sh.cells.get(U.key(s.ar, s.ac));
      this.modal('Not — ' + U.addr(s.ar, s.ac), `<textarea class="inp" rows="5" autofocus>${esc((cell && cell.n) || '')}</textarea>`, [{ label: 'Vazgeç' }, { label: 'Kaydet', primary: true, run: (el) => {
        const t = el.querySelector('textarea').value;
        this.wb.tx('Not', () => this.wb.setCell(sh, s.ar, s.ac, Object.assign(PX.cloneCell(cell) || {}, { n: t || undefined })));
      } }]);
    }

    shortcutsDialog() {
      const rows = [['Ctrl+K', 'Komut ara (her şeyi adıyla bulun)'], ['Ctrl+S', 'Kaydet (.paxcel)'], ['Ctrl+O', 'Aç (.paxcel, .xlsx, .csv)'], ['Ctrl+Z / Ctrl+Y', 'Geri al / Yinele'], ['Ctrl+C / X / V', 'Kopyala / Kes / Yapıştır'], ['Ctrl+Shift+V', 'Yalnızca değerleri yapıştır'], ['Ctrl+B / I / U', 'Kalın / İtalik / Altı çizili'], ['Ctrl+F / Ctrl+H', 'Bul / Değiştir'], ['Ctrl+D / Ctrl+R', 'Aşağı / sağa doldur'], ['Ctrl+Enter', 'Seçimin tamamına yaz'], ['Alt+Enter', 'Hücre içinde yeni satır'], ['Alt+=', 'Otomatik toplam'], ['Ctrl+;', 'Bugünün tarihi'], ['Ctrl+Shift+L', 'Filtre aç/kapat'], ['F2', 'Hücreyi düzenle'], ['F4 (düzenlerken)', '$ ekle: A1 → $A$1 → A$1 → $A1'], ['Ctrl+Ok tuşları', 'Veri bloğunun kenarına git'], ['Shift+Ok tuşları', 'Seçimi genişlet'], ['Ctrl+Boşluk / Shift+Boşluk', 'Sütunu / satırı seç'], ['Ctrl+A', 'Tümünü seç'], ['Ctrl+Fare tekerleği', 'Yakınlaştır'], ['Ctrl+1', 'Hücre biçimi']];
      this.modal('Klavye kısayolları', '<table class="kbd-table">' + rows.map(([k, d]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(d)}</td></tr>`).join('') + '</table>', [{ label: 'Tamam', primary: true }]);
    }

    /* ======================= Komut paleti ======================= */
    palette() {
      const cmds = this.app.commandList();
      const body = `<input class="inp palette-q" placeholder="Komut, fonksiyon ya da hücre adresi yazın… (ör. filtre, dondur, B20, düşeyara)" autofocus><div class="palette-list"></div>`;
      let idx = 0, items = [];
      this.modal('', body, [], {
        cls: 'palette',
        onOpen: (el, close) => {
          const q = el.querySelector('.palette-q'), list = el.querySelector('.palette-list');
          const render = () => {
            const t = U.foldKey(q.value.trim());
            items = [];
            if (/^[A-Za-z]{1,3}\d+(:[A-Za-z]{1,3}\d+)?$/.test(q.value.trim())) items.push({ label: q.value.trim().toUpperCase() + ' hücresine git', icon: 'locate', run: () => this.goTo(q.value) });
            for (const c of cmds) if (!t || U.foldKey(c.label + ' ' + (c.kw || '')).includes(t)) items.push(c);
            if (t.length >= 2) for (const m of PX.E.meta) if (U.foldKey(m.name).includes(t) || U.foldKey(m.tr || '').includes(t) || U.foldKey(m.desc).includes(t)) items.push({ label: (m.tr || m.name) + ' fonksiyonunu ekle', sub: m.desc, icon: 'square-function', run: () => this.app.insertFunctionText(Fmt.settings.locale === 'tr' ? m.tr : m.name) });
            items = items.slice(0, 40);
            idx = Math.min(idx, items.length - 1);
            list.innerHTML = items.map((c, i) => `<button class="pal-item${i === idx ? ' active' : ''}" data-i="${i}">${icon(c.icon || 'chevron-right')}<span>${esc(c.label)}${c.sub ? '<small>' + esc(c.sub) + '</small>' : ''}</span>${c.keys ? '<kbd>' + esc(c.keys) + '</kbd>' : ''}</button>`).join('') || '<p class="muted">Sonuç yok</p>';
            refreshIcons(list);
            list.querySelectorAll('.pal-item').forEach((b) => (b.onclick = () => { close(null); setTimeout(() => items[+b.dataset.i].run(), 0); }));
            const a = list.querySelector('.active');
            if (a) a.scrollIntoView({ block: 'nearest' });
          };
          q.oninput = () => { idx = 0; render(); };
          q.onkeydown = (e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(items.length - 1, idx + 1); render(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); render(); }
            if (e.key === 'Enter' && items[idx]) { e.preventDefault(); e.stopPropagation(); const it = items[idx]; close(null); setTimeout(() => it.run(), 0); }
          };
          render();
        },
      });
    }
  }

  PX.UI = UI;
  PX.refreshIcons = refreshIcons;
  PX.icon = icon;
})();
