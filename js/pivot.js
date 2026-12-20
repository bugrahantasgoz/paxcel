/* Paxcel — özet tablo (pivot) sihirbazı: sürükle-bırak yerine basit seçimler + canlı önizleme */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const Fmt = PX.Fmt;
  const esc = U.escapeHtml;

  const AGGS = [
    { id: 'sum', label: 'Toplam' }, { id: 'count', label: 'Sayı (adet)' }, { id: 'avg', label: 'Ortalama' },
    { id: 'min', label: 'En küçük' }, { id: 'max', label: 'En büyük' }, { id: 'distinct', label: 'Benzersiz sayısı' },
  ];

  const Pivot = {
    app: null,
    AGGS,

    /** Kaynak tablodan özet hesapla: {rowKeys, colKeys, cells Map, rowTot, colTot, grand} */
    compute(def) {
      const sh = this.app.wb.sheets.find((s) => s.name === def.src);
      if (!sh) return { error: 'Kaynak sayfa bulunamadı: ' + def.src };
      const rg = def.range;
      const key = (v) => (v === null || v === undefined || v === '' ? '(boş)' : typeof v === 'object' && v.e ? v.e : v);
      const groups = new Map();
      const rowKeys = new Map(), colKeys = new Map();
      const acc = () => ({ sum: 0, n: 0, cnt: 0, min: Infinity, max: -Infinity, set: new Set() });
      const add = (a, v) => {
        a.cnt++;
        if (typeof v === 'number') { a.sum += v; a.n++; if (v < a.min) a.min = v; if (v > a.max) a.max = v; }
        if (v !== null && v !== '') a.set.add(typeof v === 'object' ? JSON.stringify(v) : v);
      };
      const rowTot = new Map(), colTot = new Map(), grand = acc();
      for (let r = rg.r1 + 1; r <= rg.r2; r++) {
        const rk = key(sh.displayValue(r, def.rows));
        const ck = def.cols === null || def.cols === undefined ? '' : key(sh.displayValue(r, def.cols));
        const v = sh.displayValue(r, def.val);
        // tamamen boş satırları atla
        if (rk === '(boş)' && (v === null || v === '')) continue;
        rowKeys.set(rk, true);
        colKeys.set(ck, true);
        const k = JSON.stringify([rk, ck]);
        if (!groups.has(k)) groups.set(k, acc());
        add(groups.get(k), v);
        if (!rowTot.has(rk)) rowTot.set(rk, acc());
        add(rowTot.get(rk), v);
        if (!colTot.has(ck)) colTot.set(ck, acc());
        add(colTot.get(ck), v);
        add(grand, v);
      }
      const sortKeys = (m) => [...m.keys()].sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'tr', { numeric: true })));
      const fin = (a) => {
        if (!a) return null;
        switch (def.agg) {
          case 'count': return a.cnt;
          case 'avg': return a.n ? a.sum / a.n : null;
          case 'min': return a.n ? a.min : null;
          case 'max': return a.n ? a.max : null;
          case 'distinct': return a.set.size;
          default: return a.sum;
        }
      };
      let rk = sortKeys(rowKeys);
      if (def.sortBy === 'value') rk.sort((a, b) => (fin(rowTot.get(b)) || 0) - (fin(rowTot.get(a)) || 0));
      return { sh, rowKeys: rk, colKeys: sortKeys(colKeys), cell: (r, c) => fin(groups.get(JSON.stringify([r, c]))), rowTot: (r) => fin(rowTot.get(r)), colTot: (c) => fin(colTot.get(c)), grand: fin(grand) };
    },

    headerOf(sh, rg, c) {
      const v = sh.displayValue(rg.r1, c);
      return v === null || v === '' ? U.colName(c) + ' sütunu' : Fmt.format(v).text;
    },

    /** Sonucu 2B diziye dök (başlıklar + toplamlar) */
    toGrid(def, res) {
      const sh = res.sh;
      const aggLabel = AGGS.find((a) => a.id === def.agg).label;
      const valName = aggLabel + ' / ' + this.headerOf(sh, def.range, def.val);
      const hasCols = def.cols !== null && def.cols !== undefined;
      const out = [];
      if (hasCols) {
        out.push([valName, this.headerOf(sh, def.range, def.cols) + ' →'].concat(res.colKeys.slice(1).map(() => '')).concat(['']));
        out.push([this.headerOf(sh, def.range, def.rows)].concat(res.colKeys).concat(['Genel toplam']));
        for (const r of res.rowKeys) out.push([r].concat(res.colKeys.map((c) => res.cell(r, c))).concat([res.rowTot(r)]));
        out.push(['Genel toplam'].concat(res.colKeys.map((c) => res.colTot(c))).concat([res.grand]));
      } else {
        out.push([this.headerOf(sh, def.range, def.rows), valName]);
        for (const r of res.rowKeys) out.push([r, res.rowTot(r)]);
        out.push(['Genel toplam', res.grand]);
      }
      return out;
    },

    /** Özet tabloyu hedef sayfaya yaz */
    write(target, def) {
      const res = this.compute(def);
      if (res.error) { this.app.ui.toast(res.error, 'error'); return false; }
      const g = this.toGrid(def, res);
      const wb = this.app.wb;
      const at = def.at || { r: 0, c: 0 };
      const hasCols = def.cols !== null && def.cols !== undefined;
      const headRows = hasCols ? 2 : 1;
      const srcCell = res.sh.cells.get(U.key(def.range.r1 + 1, def.val));
      const nf = def.agg === 'count' || def.agg === 'distinct' ? '#,##0' : (srcCell && srcCell.st && srcCell.st.nf) || '#,##0.##';
      // önceki çıktıyı temizle
      if (def.size) for (let r = 0; r < def.size.r; r++) for (let c = 0; c < def.size.c; c++) wb.setCell(target, at.r + r, at.c + c, null);
      g.forEach((row, i) => row.forEach((v, j) => {
        if (v === null || v === undefined || v === '') { if (i < headRows) wb.setCell(target, at.r + i, at.c + j, { v: '', st: { bg: '#1a73e8', fc: '#ffffff', b: true } }); return; }
        const st = {};
        const isHead = i < headRows, isTot = i === g.length - 1, isTotCol = hasCols && j === row.length - 1 && i >= headRows - 1;
        if (isHead) Object.assign(st, { b: true, bg: '#1a73e8', fc: '#ffffff' });
        if (isTot) Object.assign(st, { b: true, bd: { t: 'thin|#1a73e8' } });
        if (isTotCol && !isHead) st.b = true;
        if (typeof v === 'number' && !(j === 0 && !isHead) && !(isHead && hasCols)) st.nf = nf;
        wb.setCell(target, at.r + i, at.c + j, { v: typeof v === 'number' && !isFinite(v) ? null : v, st });
      }));
      def.size = { r: g.length, c: g[0].length };
      return true;
    },

    refreshAll() {
      const wb = this.app.wb;
      let n = 0;
      wb.tx('Özet tabloları yenile', () => {
        for (const sh of wb.sheets) {
          if (!sh.pivots.length) continue;
          wb.history.recordMeta(sh);
          sh.pivots = sh.pivots.map((p) => { const d = U.deepClone(p); if (this.write(sh, d)) n++; return d; });
        }
      });
      this.app.ui.toast(n ? n + ' özet tablo yenilendi' : 'Bu kitapta özet tablo yok', n ? 'ok' : 'info');
    },

    dialog() {
      const ui = this.app.ui;
      const wb = this.app.wb;
      const sh = wb.sheet;
      const rg = PX.Features.targetRange();
      if (rg.r2 - rg.r1 < 1) { ui.toast('Özet tablo için başlık satırı olan bir veri tablosunun içine tıklayın', 'warn', 4000); return; }
      const cols = [];
      for (let c = rg.c1; c <= rg.c2; c++) cols.push({ c, name: this.headerOf(sh, rg, c) });
      // akıllı varsayılanlar: ilk metin sütunu satır, son sayı sütunu değer
      const isNumCol = (c) => typeof sh.displayValue(rg.r1 + 1, c) === 'number';
      const firstText = cols.find((x) => !isNumCol(x.c)) || cols[0];
      const lastNum = [...cols].reverse().find((x) => isNumCol(x.c)) || cols[cols.length - 1];
      const opt = (sel, none) => (none ? '<option value="">— yok —</option>' : '') + cols.map((x) => `<option value="${x.c}" ${x.c === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
      const body = `<div class="pivot-dialog"><div class="pivot-form">
        <p class="muted">Kaynak: <b>${esc(sh.name)}!${U.rangeAddr(rg)}</b> (${rg.r2 - rg.r1} satır)</p>
        <label class="field"><span>${PX.icon('rows-3')} Satırlarda gruplanacak alan</span><select class="inp" name="rows">${opt(firstText.c)}</select></label>
        <label class="field"><span>${PX.icon('columns-3')} Sütunlarda (isteğe bağlı)</span><select class="inp" name="cols">${opt(null, true)}</select></label>
        <label class="field"><span>${PX.icon('sigma')} Hesaplanacak değer</span><select class="inp" name="val">${opt(lastNum.c)}</select></label>
        <label class="field"><span>Hesaplama</span><select class="inp" name="agg">${AGGS.map((a) => `<option value="${a.id}">${a.label}</option>`).join('')}</select></label>
        <label class="field"><span>Sıralama</span><select class="inp" name="sort"><option value="key">Ada göre (A→Z)</option><option value="value">Değere göre (büyükten küçüğe)</option></select></label>
        </div><div class="pivot-preview"><h4>Önizleme</h4><div id="pv-prev"></div></div></div>`;
      const read = (el) => ({
        id: U.uid(), src: sh.name, range: rg,
        rows: +el.querySelector('[name=rows]').value,
        cols: el.querySelector('[name=cols]').value === '' ? null : +el.querySelector('[name=cols]').value,
        val: +el.querySelector('[name=val]').value,
        agg: el.querySelector('[name=agg]').value,
        sortBy: el.querySelector('[name=sort]').value,
      });
      ui.modal('Özet tablo oluştur', body, [{ label: 'Vazgeç' }, {
        label: 'Yeni sayfada oluştur', primary: true, run: (el) => {
          const def = read(el);
          let target;
          wb.tx('Özet tablo', () => {
            target = wb.addSheet(wb.uniqueSheetName('Özet'));
            def.at = { r: 0, c: 0 };
            this.write(target, def);
            target.pivots = [def];
            target.colW = { 0: 160 };
            for (let c = 1; c < def.size.c; c++) target.colW[c] = 120;
            target.freeze = { r: def.cols !== null ? 2 : 1, c: 1 };
          });
          this.app.showSheet(wb.sheets.indexOf(target));
          ui.toast('Özet tablo oluşturuldu. Kaynak değişirse Veri → "Özet tabloları yenile" ile güncelleyin.', 'ok', 5000);
        },
      }], {
        cls: 'wide',
        onOpen: (el) => {
          const upd = () => {
            const def = read(el);
            const res = this.compute(def);
            const g = this.toGrid(def, res);
            const show = g.slice(0, 14);
            const fmt = (v) => (typeof v === 'number' ? Fmt.format(Number(v.toPrecision(12)), def.agg === 'count' || def.agg === 'distinct' ? '#,##0' : '#,##0.##').text : esc(String(v)));
            el.querySelector('#pv-prev').innerHTML = '<table class="pv-table">' + show.map((row, i) => '<tr>' + row.map((v) => (i === 0 || (def.cols !== null && i === 1) || i === g.length - 1 ? '<th>' : '<td>') + fmt(v) + '</t' + (i === 0 || (def.cols !== null && i === 1) || i === g.length - 1 ? 'h>' : 'd>')).join('') + '</tr>').join('') + '</table>' + (g.length > 14 ? `<p class="muted">… ve ${g.length - 14} satır daha</p>` : '');
          };
          el.querySelector('.pivot-form').onchange = upd;
          upd();
        },
      });
    },
  };

  PX.Pivot = Pivot;
})();
