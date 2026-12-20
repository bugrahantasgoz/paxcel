/* Paxcel — yüzen grafikler (Chart.js) */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const Fmt = PX.Fmt;
  const esc = U.escapeHtml;

  // Renk körlüğü için doğrulanmış kategorik palet (sabit sırayla atanır)
  const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
  const TYPES = [
    { id: 'column', label: 'Sütun', icon: 'chart-column' }, { id: 'bar', label: 'Çubuk', icon: 'chart-bar' },
    { id: 'line', label: 'Çizgi', icon: 'chart-line' }, { id: 'area', label: 'Alan', icon: 'chart-area' },
    { id: 'pie', label: 'Pasta', icon: 'chart-pie' }, { id: 'doughnut', label: 'Halka', icon: 'circle-dashed' },
    { id: 'scatter', label: 'Dağılım', icon: 'chart-scatter' },
  ];

  class Charts {
    constructor(app) {
      this.app = app;
      this.views = new Map(); // id -> {el, chart, sig}
    }

    get grid() { return this.app.grid; }
    get wb() { return this.app.wb; }
    dark() { return document.documentElement.dataset.theme === 'dark'; }
    palette() { return this.dark() ? SERIES_DARK : SERIES_LIGHT; }

    dataSheet(ch, own) { return (ch.sheet && this.wb.sheets.find((s) => s.name === ch.sheet)) || own; }

    /** Aralıktan seri verisi çıkar: başlık satırı ve etiket sütunu otomatik algılanır */
    extract(ch, own) {
      const sh = this.dataSheet(ch, own);
      const rg = ch.range;
      const val = (r, c) => sh.displayValue(r, c);
      const rows = rg.r2 - rg.r1 + 1, cols = rg.c2 - rg.c1 + 1;
      const isNum = (v) => typeof v === 'number';
      let hasHeader = ch.headerRow;
      if (hasHeader === undefined) {
        hasHeader = false;
        for (let c = rg.c1; c <= rg.c2; c++) { const v = val(rg.r1, c); if (typeof v === 'string' && v !== '') hasHeader = true; }
        if (rows < 2) hasHeader = false;
      }
      const r0 = rg.r1 + (hasHeader ? 1 : 0);
      let labelCol = false;
      if (cols > 1) {
        let txt = 0, n = 0;
        for (let r = r0; r <= rg.r2; r++) { const v = val(r, rg.c1); if (v !== null && v !== '') { n++; if (!isNum(v) || (sh.cells.get(U.key(r, rg.c1)) || {}).st && Fmt.isDateFormat(((sh.cells.get(U.key(r, rg.c1)) || {}).st || {}).nf)) txt++; } }
        labelCol = n > 0 && txt / n > 0.5;
      }
      const c0 = rg.c1 + (labelCol ? 1 : 0);
      const fmtCell = (r, c) => { const cell = sh.cells.get(U.key(r, c)); return Fmt.format(val(r, c), cell && cell.st && cell.st.nf).text; };
      const labels = [];
      for (let r = r0; r <= rg.r2; r++) {
        if (sh.isRowHidden(r)) continue;
        labels.push(labelCol ? fmtCell(r, rg.c1) : String(r - r0 + 1));
      }
      const series = [];
      for (let c = c0; c <= rg.c2; c++) {
        const data = [];
        for (let r = r0; r <= rg.r2; r++) {
          if (sh.isRowHidden(r)) continue;
          const v = val(r, c);
          data.push(isNum(v) ? v : null);
        }
        if (!data.some((x) => x !== null)) continue; // metin sütunlarını seri sayma
        series.push({ name: hasHeader ? fmtCell(rg.r1, c) || U.colName(c) : 'Seri ' + (c - c0 + 1), data });
      }
      // sayı biçimini ilk veri hücresinden al
      const nfCell = sh.cells.get(U.key(r0, c0));
      return { labels, series: series.slice(0, 8), dropped: Math.max(0, series.length - 8), nf: nfCell && nfCell.st && nfCell.st.nf, labelCol };
    }

    config(ch, own) {
      const d = this.extract(ch, own);
      const P = this.palette();
      const dark = this.dark();
      const ink = dark ? '#efefef' : '#191919', ink2 = dark ? '#9c9c9c' : '#666666', gridC = dark ? '#2e2e2e' : '#ececec';
      const surface = dark ? '#191919' : '#ffffff';
      const fmt = (v) => Fmt.format(v, d.nf && !Fmt.isDateFormat(d.nf) ? d.nf : '#,##0.##').text;
      const t = ch.type;
      const circ = t === 'pie' || t === 'doughnut';
      let type = { column: 'bar', bar: 'bar', area: 'line' }[t] || t;
      let datasets;
      if (circ) {
        const s = d.series[0] || { data: [] };
        datasets = [{ label: s.name, data: s.data.map((v) => Math.max(0, v || 0)), backgroundColor: d.labels.map((_, i) => P[i % P.length]), borderColor: surface, borderWidth: 2 }];
      } else if (t === 'scatter') {
        const xs = d.series[0] ? d.series[0].data : [];
        datasets = d.series.slice(1).map((s, i) => ({ label: s.name, data: s.data.map((y, j) => ({ x: xs[j], y })).filter((p) => p.x !== null && p.y !== null), backgroundColor: P[i], borderColor: surface, borderWidth: 2, pointRadius: 5, pointHoverRadius: 7 }));
      } else {
        datasets = d.series.map((s, i) => ({
          label: s.name, data: s.data,
          backgroundColor: t === 'area' ? P[i] + '33' : P[i], borderColor: type === 'bar' ? surface : P[i],
          borderWidth: type === 'bar' ? 0 : 2, borderRadius: type === 'bar' ? 4 : 0, borderSkipped: 'start',
          fill: t === 'area' ? 'origin' : false, tension: 0.25, pointRadius: d.labels.length > 40 ? 0 : 3, pointHoverRadius: 5,
          maxBarThickness: 48, categoryPercentage: 0.75, barPercentage: 0.9, spanGaps: true,
        }));
      }
      const many = datasets.length >= 2 || circ;
      const opts = {
        responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
        indexAxis: t === 'bar' ? 'y' : 'x',
        interaction: circ ? { mode: 'nearest', intersect: true } : { mode: t === 'scatter' ? 'nearest' : 'index', intersect: false },
        plugins: {
          legend: { display: many, position: 'bottom', labels: { color: ink2, boxWidth: 10, boxHeight: 10, usePointStyle: true, font: { size: 11 } } },
          title: { display: !!ch.title, text: ch.title, color: ink, font: { size: 13, weight: '600' }, padding: { bottom: 8 } },
          tooltip: {
            backgroundColor: dark ? '#2a2a2a' : '#ffffff', titleColor: ink, bodyColor: ink, borderColor: dark ? '#444' : '#dadce0', borderWidth: 1, padding: 8, boxPadding: 4,
            callbacks: {
              label: (c) => {
                if (t === 'scatter') return c.dataset.label + ': (' + fmt(c.raw.x) + '; ' + fmt(c.raw.y) + ')';
                const v = c.raw;
                if (circ) { const tot = c.dataset.data.reduce((a, b) => a + (b || 0), 0); return c.label + ': ' + fmt(v) + ' (%' + (tot ? ((v / tot) * 100).toFixed(1).replace('.', ',') : 0) + ')'; }
                return c.dataset.label + ': ' + (v === null ? '—' : fmt(v));
              },
            },
          },
        },
      };
      if (!circ) {
        const axis = (isVal) => ({
          grid: { color: isVal ? gridC : 'transparent', drawTicks: false }, border: { display: !isVal, color: gridC },
          ticks: { color: ink2, font: { size: 11 }, padding: 6, maxRotation: 0, autoSkip: true, callback: isVal ? (v) => fmt(v) : undefined },
          beginAtZero: isVal && type === 'bar',
        });
        if (t === 'scatter') opts.scales = { x: Object.assign(axis(true), { type: 'linear' }), y: axis(true) };
        else if (t === 'bar') opts.scales = { x: axis(true), y: axis(false) };
        else opts.scales = { x: axis(false), y: axis(true) };
        if (t !== 'scatter') {
          const catAxis = t === 'bar' ? opts.scales.y : opts.scales.x;
          catAxis.ticks.callback = function (v) { const l = this.getLabelForValue(v); return l && l.length > 14 ? l.slice(0, 13) + '…' : l; };
        }
      }
      return { type, data: { labels: t === 'scatter' ? undefined : d.labels, datasets }, options: opts, _dropped: d.dropped };
    }

    /** Sayfadaki grafikleri DOM ile eşitle ve konumla (grid.draw tarafından çağrılır) */
    layout() {
      const g = this.grid;
      if (!g || !window.Chart) return;
      const sh = this.wb.sheet;
      const z = g.zoom;
      const layer = g.chartLayer;
      const live = new Set();
      for (const ch of sh.charts) {
        live.add(ch.id);
        let v = this.views.get(ch.id);
        if (!v || v.sheet !== sh) { if (v) this.destroy(ch.id); v = this.create(ch, sh); }
        if (v.dragging) continue;
        const st = v.el.style;
        st.left = (PX.Grid.HW + ch.x) * z + 'px';
        st.top = (PX.Grid.HH + ch.y) * z + 'px';
        st.width = ch.w * z + 'px';
        st.height = ch.h * z + 'px';
      }
      for (const id of [...this.views.keys()]) if (!live.has(id)) this.destroy(id);
      // başlıkların altına taşmasın
      layer.style.clipPath = `inset(${g.scroller.scrollTop + PX.Grid.HH * z}px 0 0 ${g.scroller.scrollLeft + PX.Grid.HW * z}px)`;
    }

    /** Veri değişince grafikleri yenile */
    refresh() {
      const sh = this.wb.sheet;
      for (const ch of sh.charts) {
        const v = this.views.get(ch.id);
        if (!v) continue;
        const sig = JSON.stringify([ch.type, ch.title, ch.range, ch.sheet, this.dark()]);
        if (sig !== v.sig) { this.destroy(ch.id); continue; }
        const cfg = this.config(ch, sh);
        v.chart.data.labels = cfg.data.labels;
        cfg.data.datasets.forEach((ds, i) => { if (v.chart.data.datasets[i]) Object.assign(v.chart.data.datasets[i], { data: ds.data, label: ds.label, backgroundColor: ds.backgroundColor }); else v.chart.data.datasets.push(ds); });
        v.chart.data.datasets.length = cfg.data.datasets.length;
        v.chart.update('none');
      }
      this.grid.render();
    }

    rebuildAll() { for (const id of [...this.views.keys()]) this.destroy(id); this.grid.render(); }

    create(ch, sh) {
      const el = document.createElement('div');
      el.className = 'chart-box';
      el.innerHTML = `<div class="chart-tools"><button class="icon-btn" data-a="edit" title="Grafiği düzenle">${PX.icon('settings-2')}</button><button class="icon-btn" data-a="png" title="Resim olarak indir">${PX.icon('image-down')}</button><button class="icon-btn" data-a="del" title="Sil">${PX.icon('trash-2')}</button></div><div class="chart-canvas"><canvas></canvas></div><div class="chart-resize" title="Boyutlandır"></div>`;
      this.grid.chartLayer.appendChild(el);
      PX.refreshIcons(el);
      const cfg = this.config(ch, sh);
      const chart = new window.Chart(el.querySelector('canvas'), cfg);
      const v = { el, chart, sheet: sh, sig: JSON.stringify([ch.type, ch.title, ch.range, ch.sheet, this.dark()]) };
      this.views.set(ch.id, v);
      el.addEventListener('mousedown', (e) => this.onMouseDown(e, ch, v));
      el.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; }, { passive: true });
      el.querySelector('[data-a=edit]').onclick = () => this.editDialog(ch);
      el.querySelector('[data-a=del]').onclick = () => this.remove(ch);
      el.querySelector('[data-a=png]').onclick = () => {
        const a = document.createElement('a');
        a.href = chart.toBase64Image('image/png', 1);
        a.download = (ch.title || 'grafik') + '.png';
        a.click();
      };
      el.ondblclick = (e) => { if (!e.target.closest('.chart-tools')) this.editDialog(ch); };
      return v;
    }

    destroy(id) {
      const v = this.views.get(id);
      if (!v) return;
      v.chart.destroy();
      v.el.remove();
      this.views.delete(id);
    }

    onMouseDown(e, ch, v) {
      e.stopPropagation();
      if (e.button !== 0 || e.target.closest('.chart-tools')) return;
      e.preventDefault();
      document.querySelectorAll('.chart-box.selected').forEach((x) => x.classList.remove('selected'));
      v.el.classList.add('selected');
      const resize = e.target.classList.contains('chart-resize');
      const z = this.grid.zoom;
      const sx = e.clientX, sy = e.clientY;
      const o = { x: ch.x, y: ch.y, w: ch.w, h: ch.h };
      let cur = o;
      v.dragging = true;
      const move = (ev) => {
        const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z;
        cur = resize ? { x: o.x, y: o.y, w: Math.max(220, o.w + dx), h: Math.max(160, o.h + dy) } : { x: Math.max(0, o.x + dx), y: Math.max(0, o.y + dy), w: o.w, h: o.h };
        const st = v.el.style;
        st.left = (PX.Grid.HW + cur.x) * z + 'px';
        st.top = (PX.Grid.HH + cur.y) * z + 'px';
        st.width = cur.w * z + 'px';
        st.height = cur.h * z + 'px';
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        v.dragging = false;
        if (cur !== o && (cur.x !== o.x || cur.y !== o.y || cur.w !== o.w || cur.h !== o.h)) this.update(ch, cur, resize ? 'Grafiği boyutlandır' : 'Grafiği taşı');
        this.grid.focus();
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    }

    find(id) {
      for (const sh of this.wb.sheets) { const ch = sh.charts.find((c) => c.id === id); if (ch) return { sh, ch }; }
      return null;
    }

    update(ch, patch, label = 'Grafiği düzenle') {
      const f = this.find(ch.id);
      if (!f) return;
      this.wb.tx(label, () => {
        this.wb.history.recordMeta(f.sh);
        f.sh.charts = f.sh.charts.map((c) => (c.id === ch.id ? Object.assign({}, c, patch) : c));
      });
      // nesne değişti: görünümü yeni nesneyle yeniden kur
      this.destroy(ch.id);
      this.grid.render();
    }

    remove(ch) {
      const f = this.find(ch.id);
      if (!f) return;
      this.wb.tx('Grafiği sil', () => { this.wb.history.recordMeta(f.sh); f.sh.charts = f.sh.charts.filter((c) => c.id !== ch.id); });
      this.app.ui.toast('Grafik silindi (Ctrl+Z ile geri alın)', 'info');
    }

    /** Seçili veriden grafik ekle */
    insert(type) {
      if (!window.Chart) { this.app.ui.toast('Grafik kütüphanesi yüklenemedi (internet bağlantısı gerekli)', 'error'); return; }
      const sh = this.wb.sheet;
      const rg = PX.Features.targetRange();
      let hasNum = false;
      for (let r = rg.r1; r <= Math.min(rg.r2, rg.r1 + 200) && !hasNum; r++) for (let c = rg.c1; c <= rg.c2; c++) if (typeof sh.displayValue(r, c) === 'number') { hasNum = true; break; }
      if (!hasNum) { this.app.ui.toast('Grafik için sayı içeren bir aralık seçin (ör. başlıklı bir tablo)', 'warn', 4000); return; }
      const g = this.grid;
      const L = sh.layout();
      const x = L.colX[Math.min(rg.c2 + 1, sh.colCount)] + 16;
      const y = L.rowY[rg.r1];
      const head = PX.Features.looksLikeHeader(sh, rg);
      const title = head && rg.c2 > rg.c1 ? Fmt.format(sh.displayValue(rg.r1, rg.c1 + 1)).text : '';
      const ch = { id: U.uid(), type, range: rg, sheet: null, title, x, y, w: 480, h: 300 };
      this.wb.tx('Grafik ekle', () => { this.wb.history.recordMeta(sh); sh.charts = sh.charts.concat([ch]); });
      // görünür alana kaydır
      g.scroller.scrollLeft = Math.max(0, (x + PX.Grid.HW + 480) * g.zoom - g.scroller.clientWidth + 20);
      const cfg = this.config(ch, sh);
      if (cfg._dropped) this.app.ui.toast('İlk 8 seri çizildi; ' + cfg._dropped + ' seri dışarıda kaldı. Okunabilirlik için daha az sütun seçin.', 'warn', 5000);
      else this.app.ui.toast('Grafik eklendi — sürükleyerek taşıyın, köşeden boyutlandırın, çift tıklayarak düzenleyin', 'ok', 4000);
    }

    editDialog(ch) {
      const ui = this.app.ui;
      const body = `<div class="chart-types">${TYPES.map((t) => `<button class="chart-type${t.id === ch.type ? ' active' : ''}" data-t="${t.id}">${PX.icon(t.icon)}<span>${t.label}</span></button>`).join('')}</div>
        <label class="field"><span>Başlık</span><input class="inp" name="title" value="${esc(ch.title || '')}"></label>
        ${ui.rangeField('Veri aralığı', (ch.sheet ? PX.F.quoteSheet(ch.sheet) + '!' : '') + U.rangeAddr(ch.range), 'rg', 'İlk satır başlık, ilk sütun etiket olarak algılanır. Dağılım grafiğinde ilk sayı sütunu X eksenidir.')}`;
      let type = ch.type;
      ui.modal('Grafiği düzenle', body, [{ label: 'Vazgeç' }, {
        label: 'Uygula', primary: true, run: (el) => {
          const txt = el.querySelector('[name=rg]').value.trim();
          const m = /^(?:'([^']+)'|([^!]+))!(.+)$/.exec(txt);
          const rg = U.parseRange((m ? m[3] : txt).replace(/\$/g, ''));
          if (!rg) { ui.toast('Aralık geçersiz', 'error'); return false; }
          const own = this.find(ch.id).sh;
          let sheet = m ? m[1] || m[2] : null;
          if (sheet && sheet === own.name) sheet = null;
          this.update(ch, { type, title: el.querySelector('[name=title]').value, range: rg, sheet, headerRow: undefined });
        },
      }], {
        onOpen: (el) => {
          ui.bindPickers(el);
          el.querySelectorAll('.chart-type').forEach((b) => (b.onclick = () => { type = b.dataset.t; el.querySelectorAll('.chart-type').forEach((x) => x.classList.toggle('active', x === b)); }));
        },
      });
    }
  }

  Charts.TYPES = TYPES;
  PX.Charts = Charts;
})();
