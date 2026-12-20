/* Paxcel — veri araçları: doldurma, sıralama, filtre, doğrulama, koşullu biçim, temizlik */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const F = PX.F;
  const Fmt = PX.Fmt;

  const LISTS = [
    Fmt.MONTHS_TR, Fmt.MONTHS_TR.map((m) => m.slice(0, 3)), Fmt.DAYS_TR.slice(1).concat(Fmt.DAYS_TR[0]),
    Fmt.MONTHS_EN, Fmt.MONTHS_EN.map((m) => m.slice(0, 3)), Fmt.DAYS_EN.slice(1).concat(Fmt.DAYS_EN[0]),
    ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'], ['Q1', 'Q2', 'Q3', 'Q4'], ['Ç1', 'Ç2', 'Ç3', 'Ç4'],
  ];

  function listIndex(s) {
    if (typeof s !== 'string') return null;
    const f = U.foldKey(s.trim());
    for (let li = 0; li < LISTS.length; li++) {
      const i = LISTS[li].findIndex((x) => U.foldKey(x) === f);
      if (i >= 0) return { li, i, upper: s === s.toLocaleUpperCase('tr'), lower: s === s.toLocaleLowerCase('tr') };
    }
    return null;
  }

  const Features = {
    app: null,
    get wb() { return this.app.wb; },
    get grid() { return this.app.grid; },

    /* ---------------- otomatik doldurma ---------------- */
    makeSeries(items, axis) {
      // items: { cell, val }[]
      const n = items.length;
      const vals = items.map((it) => it.val);
      const isDate = (it) => it.cell && it.cell.st && Fmt.isDateFormat(it.cell.st.nf);
      const allNum = vals.every((v) => typeof v === 'number') && items.every((it) => !it.cell || it.cell.f === undefined);
      if (allNum && n >= 2) {
        if (items.every(isDate)) {
          const ps = vals.map((v) => U.serialParts(v));
          const sameDay = ps.every((p) => p.d === ps[0].d);
          if (sameDay) {
            const mstep = (ps[1].y - ps[0].y) * 12 + (ps[1].m - ps[0].m);
            if (mstep && ps.every((p, i) => i === 0 || (p.y - ps[i - 1].y) * 12 + (p.m - ps[i - 1].m) === mstep)) {
              return (i) => {
                const k = i * mstep;
                const p = ps[0];
                let m = p.m - 1 + k;
                const y = p.y + Math.floor(m / 12);
                m = ((m % 12) + 12) % 12;
                return { v: U.dateToSerial(y, m + 1, p.d) };
              };
            }
          }
        }
        const step = (vals[n - 1] - vals[0]) / (n - 1);
        return (i) => ({ v: Number((vals[0] + step * i).toPrecision(15)) });
      }
      if (n === 1 && typeof vals[0] === 'number' && isDate(items[0]) && items[0].cell.f === undefined) return (i) => ({ v: vals[0] + i });
      // metin + sayı ("Ürün 1")
      const tn = vals.map((v) => (typeof v === 'string' ? /^(.*?)(\d+)(\D*)$/.exec(v) : null));
      if (tn.every((m) => m) && tn.every((m) => m[1] === tn[0][1] && m[3] === tn[0][3])) {
        const nums = tn.map((m) => parseInt(m[2], 10));
        const step = n >= 2 ? (nums[n - 1] - nums[0]) / (n - 1) : 1;
        const pad = tn[0][2].length;
        return (i) => {
          const x = Math.round(nums[0] + step * i);
          return { v: tn[0][1] + (x < 0 ? x : String(x).padStart(pad, '0')) + tn[0][3] };
        };
      }
      // ay / gün adları
      const li = vals.map(listIndex);
      if (li.every((x) => x && x.li === li[0].li)) {
        const list = LISTS[li[0].li];
        const step = n >= 2 ? li[1].i - li[0].i || 1 : 1;
        return (i) => {
          let s = list[(((li[0].i + step * i) % list.length) + list.length) % list.length];
          if (li[0].upper) s = s.toLocaleUpperCase('tr');
          else if (li[0].lower) s = s.toLocaleLowerCase('tr');
          return { v: s };
        };
      }
      return null;
    },

    autofill(src, target, forceCopy) {
      const wb = this.wb, sh = this.wb.sheet;
      const dir = target.dir;
      const vertical = dir === 'down' || dir === 'up';
      wb.tx('Otomatik doldur', () => {
        const lines = vertical ? [src.c1, src.c2] : [src.r1, src.r2];
        for (let L = lines[0]; L <= lines[1]; L++) {
          const items = [];
          const n = vertical ? src.r2 - src.r1 + 1 : src.c2 - src.c1 + 1;
          for (let i = 0; i < n; i++) {
            const r = vertical ? src.r1 + i : L, c = vertical ? L : src.c1 + i;
            const cell = sh.cells.get(U.key(r, c));
            items.push({ cell, val: cell && cell.f === undefined ? cell.v : null, r, c });
          }
          const gen = forceCopy ? null : this.makeSeries(items, vertical ? 'r' : 'c');
          const from = vertical ? (dir === 'down' ? src.r2 + 1 : target.r1) : dir === 'right' ? src.c2 + 1 : target.c1;
          const to = vertical ? (dir === 'down' ? target.r2 : src.r1 - 1) : dir === 'right' ? target.c2 : src.c1 - 1;
          for (let p = from; p <= to; p++) {
            const i = p - (vertical ? src.r1 : src.c1);
            const srcIt = items[((i % n) + n) % n];
            const r = vertical ? p : L, c = vertical ? L : p;
            let out = PX.cloneCell(srcIt.cell) || {};
            if (out.f !== undefined) out.f = F.shiftFormula(out.f, r - srcIt.r, c - srcIt.c);
            else if (gen) Object.assign(out, gen(i));
            wb.setCell(sh, r, c, out);
          }
        }
      });
    },

    fillDirection(dir) {
      const s = this.grid.sel;
      if (dir === 'down') {
        if (s.r1 === s.r2) { if (s.r1 === 0) return; this.copyRange({ r1: s.r1 - 1, c1: s.c1, r2: s.r1 - 1, c2: s.c2 }, { r1: s.r1, c1: s.c1, r2: s.r2, c2: s.c2 }); }
        else this.copyRange({ r1: s.r1, c1: s.c1, r2: s.r1, c2: s.c2 }, { r1: s.r1 + 1, c1: s.c1, r2: s.r2, c2: s.c2 });
      } else {
        if (s.c1 === s.c2) { if (s.c1 === 0) return; this.copyRange({ r1: s.r1, c1: s.c1 - 1, r2: s.r2, c2: s.c1 - 1 }, s); }
        else this.copyRange({ r1: s.r1, c1: s.c1, r2: s.r2, c2: s.c1 }, { r1: s.r1, c1: s.c1 + 1, r2: s.r2, c2: s.c2 });
      }
    },

    copyRange(src, dst) {
      const wb = this.wb, sh = wb.sheet;
      const h = src.r2 - src.r1 + 1, w = src.c2 - src.c1 + 1;
      wb.tx('Doldur', () => {
        for (let r = dst.r1; r <= dst.r2; r++) for (let c = dst.c1; c <= dst.c2; c++) {
          const sr = src.r1 + ((r - dst.r1) % h), sc = src.c1 + ((c - dst.c1) % w);
          const out = PX.cloneCell(sh.cells.get(U.key(sr, sc))) || {};
          if (out.f !== undefined) out.f = F.shiftFormula(out.f, r - sr, c - sc);
          wb.setCell(sh, r, c, out);
        }
      });
    },

    /** Doldurma tutamacına çift tık: yan sütundaki verinin sonuna kadar doldur */
    fillDownToData() {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const has = (r, c) => c >= 0 && sh.displayValue(r, c) !== null;
      const side = has(s.r2 + 1, s.c1 - 1) ? s.c1 - 1 : has(s.r2 + 1, s.c2 + 1) ? s.c2 + 1 : -1;
      if (side < 0) return;
      let end = s.r2 + 1;
      while (has(end + 1, side)) end++;
      const target = { r1: s.r1, c1: s.c1, r2: end, c2: s.c2, dir: 'down' };
      this.autofill(Object.assign({}, s), target);
      this.grid.select(s.r1, s.c1, end, s.c2, s.ar, s.ac, true);
    },

    autofit(type, idx) {
      const sh = this.wb.sheet;
      const grid = this.grid;
      const s = grid.sel;
      let list = [idx];
      if (type === 'col' && s.r1 === 0 && s.r2 >= sh.rowCount - 1 && idx >= s.c1 && idx <= s.c2) list = Array.from({ length: s.c2 - s.c1 + 1 }, (_, i) => s.c1 + i);
      if (type === 'row' && s.c1 === 0 && s.c2 >= sh.colCount - 1 && idx >= s.r1 && idx <= s.r2) list = Array.from({ length: s.r2 - s.r1 + 1 }, (_, i) => s.r1 + i);
      const ctx = grid.ctx;
      const ext = sh.extent();
      this.wb.tx('Otomatik sığdır', () => {
        this.wb.history.recordMeta(sh);
        for (const i of list) {
          if (type === 'col') {
            let w = 30;
            for (let r = 0; r <= Math.min(ext.r, 5000); r++) {
              const v = sh.displayValue(r, i);
              if (v === null || v === undefined) continue;
              if (sh.mergeAt(r, i)) continue;
              const cell = sh.cells.get(U.key(r, i));
              const st = (cell && cell.st) || {};
              ctx.font = grid.fontFor(st);
              const t = Fmt.format(v, st.nf).text;
              const lines = String(t).split('\n');
              for (const ln of lines) w = Math.max(w, ctx.measureText(ln).width + 12 + (st.ind || 0) * 10);
              if (sh.filter && sh.filter.range.r1 === r) w += 18;
            }
            sh.colW[i] = Math.min(Math.ceil(w), 600);
          } else {
            let h = sh.defRowH;
            for (let c = 0; c <= ext.c; c++) {
              const cell = sh.cells.get(U.key(i, c));
              if (!cell) continue;
              const st = cell.st || {};
              const fpx = ((st.fs || 11) * 4) / 3;
              let lines = 1;
              const v = sh.displayValue(i, c);
              if (st.wrap && v !== null) { ctx.font = grid.fontFor(st); lines = grid.wrapLines(Fmt.format(v, st.nf).text, sh.colWidth(c) - 8).length; }
              else if (typeof v === 'string') lines = v.split('\n').length;
              h = Math.max(h, Math.ceil(fpx * 1.25 * lines + 8));
            }
            sh.rowH[i] = h;
          }
        }
        sh.invalidate();
      });
    },

    /* ---------------- bölge algılama ---------------- */
    /** Seçili hücrenin çevresindeki veri bloğu (Excel'deki Ctrl+A / geçerli bölge) */
    currentRegion(sheet, r, c) {
      const has = (rr, cc) => rr >= 0 && cc >= 0 && sheet.displayValue(rr, cc) !== null && sheet.displayValue(rr, cc) !== '';
      let rg = { r1: r, c1: c, r2: r, c2: c };
      let changed = true, guard = 0;
      while (changed && guard++ < 200) {
        changed = false;
        const rowHas = (rr) => { for (let cc = rg.c1 - 1; cc <= rg.c2 + 1; cc++) if (has(rr, cc)) return true; return false; };
        const colHas = (cc) => { for (let rr = rg.r1 - 1; rr <= rg.r2 + 1; rr++) if (has(rr, cc)) return true; return false; };
        if (rg.r1 > 0 && rowHas(rg.r1 - 1)) { rg.r1--; changed = true; }
        if (rowHas(rg.r2 + 1)) { rg.r2++; changed = true; }
        if (rg.c1 > 0 && colHas(rg.c1 - 1)) { rg.c1--; changed = true; }
        if (colHas(rg.c2 + 1)) { rg.c2++; changed = true; }
        if (rg.r2 - rg.r1 > 100000) break;
      }
      return rg;
    },

    /** İşlem yapılacak aralık: tek hücre seçiliyse veri bloğu */
    targetRange() {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      if (s.r1 === s.r2 && s.c1 === s.c2) return this.currentRegion(sh, s.r1, s.c1);
      const ext = sh.extent();
      return { r1: s.r1, c1: s.c1, r2: Math.min(s.r2, Math.max(ext.r, s.r1)), c2: Math.min(s.c2, Math.max(ext.c, s.c1)) };
    },

    looksLikeHeader(sheet, rg) {
      if (rg.r2 <= rg.r1) return false;
      let textTop = 0, numBelow = 0;
      for (let c = rg.c1; c <= rg.c2; c++) {
        const a = sheet.displayValue(rg.r1, c), b = sheet.displayValue(rg.r1 + 1, c);
        if (typeof a === 'string') textTop++;
        if (typeof b === 'number') numBelow++;
        const cell = sheet.cells.get(U.key(rg.r1, c));
        if (cell && cell.st && cell.st.b) textTop++;
      }
      return textTop >= Math.ceil((rg.c2 - rg.c1 + 1) / 2) || (textTop > 0 && numBelow > 0);
    },

    /* ---------------- sıralama ---------------- */
    sort(rg, keys, hasHeader) {
      const wb = this.wb, sh = wb.sheet;
      const start = hasHeader ? rg.r1 + 1 : rg.r1;
      if (start > rg.r2) return;
      const rows = [];
      for (let r = start; r <= rg.r2; r++) {
        const cells = [], vals = [];
        for (let c = rg.c1; c <= rg.c2; c++) { cells.push(PX.cloneCell(sh.cells.get(U.key(r, c)))); vals.push(sh.displayValue(r, c)); }
        rows.push({ r, cells, vals });
      }
      rows.sort((a, b) => {
        for (const k of keys) {
          const x = a.vals[k.col - rg.c1], y = b.vals[k.col - rg.c1];
          const xe = x === null || x === '', ye = y === null || y === '';
          if (xe && ye) continue;
          if (xe) return 1;
          if (ye) return -1;
          let c;
          if (k.by === 'color') {
            const cx = (a.cells[k.col - rg.c1] || {}).st, cy = (b.cells[k.col - rg.c1] || {}).st;
            c = String((cx && cx.bg) || '').localeCompare(String((cy && cy.bg) || ''));
          } else c = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y, 'tr', { numeric: true, sensitivity: 'base' }) : PX.E.compare(x, y);
          if (c) return k.asc ? c : -c;
        }
        return a.r - b.r;
      });
      wb.tx('Sırala', () => {
        rows.forEach((row, i) => {
          const r = start + i;
          row.cells.forEach((cell, j) => {
            const out = cell ? PX.cloneCell(cell) : null;
            if (out && out.f !== undefined && r !== row.r) out.f = F.shiftFormula(out.f, r - row.r, 0);
            wb.setCell(sh, r, rg.c1 + j, out);
          });
        });
      });
    },

    quickSort(asc) {
      const s = this.grid.sel;
      const sh = this.wb.sheet;
      const rg = this.targetRange();
      const header = sh.filter && sh.filter.range.r1 === rg.r1 ? true : this.looksLikeHeader(sh, rg);
      this.sort(rg, [{ col: s.ac, asc }], header);
      this.app.ui.toast((asc ? 'A→Z' : 'Z→A') + ' sıralandı: ' + U.rangeAddr(rg) + (header ? ' (ilk satır başlık kabul edildi)' : ''), 'ok');
    },

    /* ---------------- filtre ---------------- */
    toggleFilter() {
      const sh = this.wb.sheet;
      this.wb.tx('Filtre', () => {
        this.wb.history.recordMeta(sh);
        if (sh.filter) { sh.filter = null; sh.filterHidden = new Set(); }
        else {
          const rg = this.targetRange();
          sh.filter = { range: rg, criteria: {} };
          sh.freeze = sh.freeze.r ? sh.freeze : sh.freeze;
        }
        sh.invalidate();
      });
      this.applyFilters(sh);
      this.app.ui.toast(sh.filter ? 'Filtre açıldı — başlıklardaki ▾ düğmelerini kullanın' : 'Filtre kaldırıldı', 'info');
    },

    applyFilters(sh) {
      sh = sh || this.wb.sheet;
      const before = sh.filterHidden.size;
      sh.filterHidden = new Set();
      const f = sh.filter;
      if (f) {
        // aralığı veri sonuna kadar genişlet
        const ext = sh.extent();
        if (ext.r > f.range.r2) {
          let r = f.range.r2;
          while (r + 1 <= ext.r) { let any = false; for (let c = f.range.c1; c <= f.range.c2; c++) if (sh.displayValue(r + 1, c) !== null) { any = true; break; } if (!any) break; r++; }
          f.range.r2 = r;
        }
        const crit = Object.entries(f.criteria || {});
        if (crit.length) {
          for (let r = f.range.r1 + 1; r <= f.range.r2; r++) {
            for (const [cs, cr] of crit) {
              const c = +cs;
              const v = sh.displayValue(r, c);
              if (!this.filterMatch(sh, r, c, v, cr)) { sh.filterHidden.add(r); break; }
            }
          }
        }
      }
      if (before || sh.filterHidden.size) sh.layoutDirty = true;
    },

    filterMatch(sh, r, c, v, cr) {
      const cell = sh.cells.get(U.key(r, c));
      const text = Fmt.format(v, cell && cell.st && cell.st.nf).text;
      if (cr.type === 'values') return cr.values.includes(text);
      if (cr.type === 'cond') {
        const t = cr.val;
        const n = Fmt.parseInput(t).v;
        const lv = text.toLocaleLowerCase('tr'), lt = String(t).toLocaleLowerCase('tr');
        switch (cr.op) {
          case 'contains': return lv.includes(lt);
          case 'notContains': return !lv.includes(lt);
          case 'begins': return lv.startsWith(lt);
          case 'ends': return lv.endsWith(lt);
          case 'eq': return typeof n === 'number' ? v === n : lv === lt;
          case 'neq': return typeof n === 'number' ? v !== n : lv !== lt;
          case 'gt': return typeof v === 'number' && v > n;
          case 'lt': return typeof v === 'number' && v < n;
          case 'gte': return typeof v === 'number' && v >= n;
          case 'lte': return typeof v === 'number' && v <= n;
          case 'top10': return true;
          case 'aboveAvg': { const a = this.colAvg(sh, c); return typeof v === 'number' && v > a; }
          case 'belowAvg': { const a = this.colAvg(sh, c); return typeof v === 'number' && v < a; }
        }
      }
      if (cr.type === 'color') return ((cell && cell.st && cell.st.bg) || '') === cr.color;
      return true;
    },

    colAvg(sh, c) {
      const f = sh.filter.range;
      let s = 0, n = 0;
      for (let r = f.r1 + 1; r <= f.r2; r++) { const v = sh.displayValue(r, c); if (typeof v === 'number') { s += v; n++; } }
      return n ? s / n : 0;
    },

    setFilterCriteria(c, cr) {
      const sh = this.wb.sheet;
      this.wb.tx('Filtre', () => {
        this.wb.history.recordMeta(sh);
        if (!sh.filter.criteria) sh.filter.criteria = {};
        if (cr) sh.filter.criteria[c] = cr; else delete sh.filter.criteria[c];
      });
      this.applyFilters(sh);
      this.grid.render();
      const hidden = sh.filterHidden.size;
      const total = sh.filter.range.r2 - sh.filter.range.r1;
      this.app.ui.statusHint(hidden ? `${total - hidden} / ${total} kayıt gösteriliyor` : '');
    },

    openFilterMenu(c, x, y) {
      const sh = this.wb.sheet;
      const f = sh.filter;
      const counts = new Map();
      for (let r = f.range.r1 + 1; r <= f.range.r2; r++) {
        const v = sh.displayValue(r, c);
        const cell = sh.cells.get(U.key(r, c));
        const t = Fmt.format(v, cell && cell.st && cell.st.nf).text;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
      const values = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
      const cur = (f.criteria || {})[c];
      const allowed = cur && cur.type === 'values' ? new Set(cur.values) : null;
      const header = Fmt.format(sh.displayValue(f.range.r1, c)).text || U.colName(c);
      const ui = this.app.ui;
      const html = `
        <div class="fm-title">${U.escapeHtml(header)}</div>
        <button class="fm-btn" data-act="asc"><i data-lucide="arrow-down-a-z"></i> A → Z sırala</button>
        <button class="fm-btn" data-act="desc"><i data-lucide="arrow-down-z-a"></i> Z → A sırala</button>
        <div class="fm-sep"></div>
        <div class="fm-row"><select class="fm-op">
          <option value="">Koşula göre filtrele…</option>
          <option value="contains">İçerir</option><option value="notContains">İçermez</option>
          <option value="begins">İle başlar</option><option value="ends">İle biter</option>
          <option value="eq">Eşittir</option><option value="neq">Eşit değil</option>
          <option value="gt">Büyüktür</option><option value="lt">Küçüktür</option>
          <option value="gte">Büyük veya eşit</option><option value="lte">Küçük veya eşit</option>
          <option value="aboveAvg">Ortalamanın üstünde</option><option value="belowAvg">Ortalamanın altında</option>
        </select><input class="fm-val" placeholder="değer"></div>
        <div class="fm-sep"></div>
        <input class="fm-search" placeholder="Değerlerde ara…">
        <label class="fm-check fm-all"><input type="checkbox" ${!allowed ? 'checked' : ''}> <b>(Tümünü seç)</b></label>
        <div class="fm-list">${values.map((v) => `<label class="fm-check"><input type="checkbox" value="${U.escapeHtml(v)}" ${!allowed || allowed.has(v) ? 'checked' : ''}> ${v === '' ? '<i>(Boş)</i>' : U.escapeHtml(v)} <span class="fm-cnt">${counts.get(v)}</span></label>`).join('')}</div>
        <div class="fm-actions"><button class="btn" data-act="clear">Temizle</button><button class="btn primary" data-act="ok">Uygula</button></div>`;
      const pop = ui.popup(html, x, y, 'filter-menu');
      if (cur && cur.type === 'cond') { pop.querySelector('.fm-op').value = cur.op; pop.querySelector('.fm-val').value = cur.val || ''; }
      const boxes = () => [...pop.querySelectorAll('.fm-list input')];
      pop.querySelector('.fm-all input').onchange = (e) => boxes().forEach((b) => { if (b.parentElement.style.display !== 'none') b.checked = e.target.checked; });
      pop.querySelector('.fm-search').oninput = (e) => {
        const q = e.target.value.toLocaleLowerCase('tr');
        boxes().forEach((b) => { b.parentElement.style.display = b.value.toLocaleLowerCase('tr').includes(q) ? '' : 'none'; b.checked = b.value.toLocaleLowerCase('tr').includes(q); });
      };
      pop.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]');
        if (!act) return;
        const a = act.dataset.act;
        if (a === 'asc' || a === 'desc') {
          const rg = Object.assign({}, f.range);
          this.sort(rg, [{ col: c, asc: a === 'asc' }], true);
          this.applyFilters(sh);
        } else if (a === 'clear') this.setFilterCriteria(c, null);
        else if (a === 'ok') {
          const op = pop.querySelector('.fm-op').value;
          if (op) this.setFilterCriteria(c, { type: 'cond', op, val: pop.querySelector('.fm-val').value });
          else {
            const sel = boxes().filter((b) => b.checked).map((b) => b.value);
            this.setFilterCriteria(c, sel.length === values.length ? null : { type: 'values', values: sel });
          }
        }
        ui.closePopup();
        this.grid.focus();
      });
    },

    /* ---------------- veri doğrulama ---------------- */
    validationAt(sheet, r, c) {
      for (let i = sheet.validations.length - 1; i >= 0; i--) if (U.inRange(sheet.validations[i].range, r, c)) return sheet.validations[i];
      return null;
    },

    listItems(sheet, v) {
      if (v.source) {
        const res = PX.E.evalFormula(v.source.replace(/^=/, ''), { sheet, r: 0, c: 0 });
        const out = [];
        const m = res instanceof PX.E.RangeVal ? res.toArray() : Array.isArray(res) ? res : [[res]];
        for (const row of m) for (const x of row) if (x !== null && x !== '' && !(x && x.e)) out.push(Fmt.format(x).text);
        return [...new Set(out)];
      }
      return v.list || [];
    },

    validate(sheet, r, c, text) {
      const v = this.validationAt(sheet, r, c);
      if (!v || text === '' || (text && text[0] === '=')) return { ok: true };
      const fail = (m) => ({ ok: false, msg: v.msg || m });
      if (v.type === 'list') {
        const items = this.listItems(sheet, v);
        const hit = items.some((x) => x.toLocaleLowerCase('tr') === String(text).trim().toLocaleLowerCase('tr'));
        return hit ? { ok: true } : fail('Bu hücreye yalnızca listedeki değerler girilebilir: ' + items.slice(0, 8).join(', ') + (items.length > 8 ? '…' : ''));
      }
      const p = Fmt.parseInput(text);
      if (v.type === 'number' || v.type === 'integer' || v.type === 'date') {
        if (typeof p.v !== 'number') return fail(v.type === 'date' ? 'Bu hücreye tarih girmelisiniz.' : 'Bu hücreye sayı girmelisiniz.');
        if (v.type === 'integer' && p.v % 1 !== 0) return fail('Bu hücreye tam sayı girmelisiniz.');
        const lo = v.min !== '' && v.min !== undefined ? Fmt.parseInput(String(v.min)).v : -Infinity;
        const hi = v.max !== '' && v.max !== undefined ? Fmt.parseInput(String(v.max)).v : Infinity;
        if (p.v < lo || p.v > hi) return fail('Değer ' + (lo === -Infinity ? '' : v.min) + ' – ' + (hi === Infinity ? '' : v.max) + ' aralığında olmalı.');
      }
      if (v.type === 'length') {
        const len = String(text).length;
        if ((v.min && len < +v.min) || (v.max && len > +v.max)) return fail('Metin uzunluğu ' + (v.min || 0) + ' – ' + (v.max || '∞') + ' karakter olmalı.');
      }
      return { ok: true };
    },

    openListDropdown(r, c) {
      const sh = this.wb.sheet;
      const v = this.validationAt(sh, r, c);
      if (!v) return;
      const items = this.listItems(sh, v);
      const rc = this.grid.cellRect(r, c);
      const host = this.grid.host.getBoundingClientRect();
      const z = this.grid.zoom;
      const html = '<div class="dd-list">' + items.map((x, i) => `<div class="dd-item" data-i="${i}">${U.escapeHtml(x)}</div>`).join('') + '</div>';
      const pop = this.app.ui.popup(html, host.left + rc.x * z, host.top + (rc.y + rc.h) * z, 'dd-pop');
      pop.style.minWidth = rc.w * z + 'px';
      pop.querySelectorAll('.dd-item').forEach((el) => {
        el.onclick = () => {
          this.wb.tx('Listeden seç', () => this.wb.input(sh, r, c, items[+el.dataset.i]));
          this.app.ui.closePopup();
          this.grid.focus();
        };
      });
    },

    isProtected() { return false; },

    /* ---------------- bul / değiştir ---------------- */
    findAll(query, opts = {}) {
      const res = [];
      if (!query) return res;
      const sheets = opts.allSheets ? this.wb.sheets : [this.wb.sheet];
      const q = opts.matchCase ? query : query.toLocaleLowerCase('tr');
      const re = opts.regex ? new RegExp(query, opts.matchCase ? '' : 'i') : null;
      for (const sh of sheets) {
        const keys = [...sh.cells.keys()].sort((a, b) => a - b);
        for (const k of keys) {
          const cell = sh.cells.get(k);
          const r = U.keyR(k), c = U.keyC(k);
          let text = opts.inFormulas && cell.f !== undefined ? '=' + cell.f : Fmt.format(sh.displayValue(r, c), cell.st && cell.st.nf).text;
          if (!text) continue;
          const t = opts.matchCase ? text : text.toLocaleLowerCase('tr');
          const hit = re ? re.test(text) : opts.whole ? t === q : t.includes(q);
          if (hit) res.push({ sheet: sh, r, c, text });
        }
      }
      return res;
    },

    replaceAll(query, repl, opts = {}) {
      const hits = this.findAll(query, Object.assign({}, opts, { inFormulas: true }));
      let n = 0;
      this.wb.tx('Tümünü değiştir', () => {
        for (const h of hits) {
          const cell = h.sheet.cells.get(U.key(h.r, h.c));
          const src = cell.f !== undefined ? '=' + cell.f : PX.Fmt.editText(cell.v, cell.st && cell.st.nf);
          const re = opts.regex ? new RegExp(query, 'g' + (opts.matchCase ? '' : 'i')) : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g' + (opts.matchCase ? '' : 'i'));
          const out = opts.whole ? repl : src.replace(re, repl);
          if (out !== src) { this.wb.input(h.sheet, h.r, h.c, out); n++; }
        }
      });
      return n;
    },

    /* ---------------- veri temizleme ---------------- */
    transformText(label, fn) {
      const sh = this.wb.sheet;
      const rg = this.targetRange();
      let n = 0;
      this.wb.tx(label, () => {
        for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
          const cell = sh.cells.get(U.key(r, c));
          if (!cell || cell.f !== undefined || cell.v === undefined || cell.v === null) continue;
          const res = fn(cell.v, cell);
          if (res === undefined || res === cell.v) continue;
          const out = PX.cloneCell(cell);
          if (res && typeof res === 'object' && 'v' in res) { out.v = res.v; if (res.nf) out.st = Object.assign({}, out.st, { nf: res.nf }); }
          else out.v = res;
          this.wb.setCell(sh, r, c, out);
          n++;
        }
      });
      this.app.ui.toast(label + ': ' + n + ' hücre değişti (' + U.rangeAddr(rg) + ')', n ? 'ok' : 'info');
    },

    trimSpaces() { this.transformText('Boşlukları temizle', (v) => (typeof v === 'string' ? v.replace(/[ \u00a0\t]+/g, ' ').trim() : undefined)); },
    toUpper() { this.transformText('BÜYÜK HARF', (v) => (typeof v === 'string' ? v.toLocaleUpperCase('tr') : undefined)); },
    toLower() { this.transformText('küçük harf', (v) => (typeof v === 'string' ? v.toLocaleLowerCase('tr') : undefined)); },
    toProper() { this.transformText('Kelime Başları Büyük', (v) => (typeof v === 'string' ? v.toLocaleLowerCase('tr').replace(/(^|[^\p{L}])(\p{L})/gu, (m, p, ch) => p + ch.toLocaleUpperCase('tr')) : undefined)); },
    textToNumber() {
      this.transformText('Metni sayıya çevir', (v) => {
        if (typeof v !== 'string') return undefined;
        const p = Fmt.parseInput(v.trim());
        if (typeof p.v === 'number') return p;
        // farklı yerel ayar dene (1,234.56)
        const saved = Fmt.settings.locale;
        Fmt.settings.locale = saved === 'tr' ? 'en' : 'tr';
        const q = Fmt.parseInput(v.trim());
        Fmt.settings.locale = saved;
        return typeof q.v === 'number' ? q : undefined;
      });
    },

    removeDuplicates(rg, cols, hasHeader) {
      const sh = this.wb.sheet;
      const start = hasHeader ? rg.r1 + 1 : rg.r1;
      const seen = new Set();
      const keep = [];
      for (let r = start; r <= rg.r2; r++) {
        const key = cols.map((c) => { const v = sh.displayValue(r, c); return typeof v === 'string' ? v.trim().toLocaleLowerCase('tr') : String(v); }).join('\u0001');
        if (seen.has(key)) continue;
        seen.add(key);
        const row = [];
        for (let c = rg.c1; c <= rg.c2; c++) row.push(PX.cloneCell(sh.cells.get(U.key(r, c))));
        keep.push({ r, row });
      }
      const removed = rg.r2 - start + 1 - keep.length;
      this.wb.tx('Yinelenenleri kaldır', () => {
        for (let r = start; r <= rg.r2; r++) {
          const k = keep[r - start];
          for (let c = rg.c1; c <= rg.c2; c++) {
            let out = k ? k.row[c - rg.c1] : null;
            if (out && out.f !== undefined) out.f = F.shiftFormula(out.f, r - k.r, 0);
            this.wb.setCell(sh, r, c, out);
          }
        }
      });
      return removed;
    },

    removeEmptyRows() {
      const sh = this.wb.sheet;
      const rg = this.targetRange();
      const rows = [];
      for (let r = rg.r1; r <= rg.r2; r++) {
        let empty = true;
        for (let c = rg.c1; c <= rg.c2; c++) { const v = sh.displayValue(r, c); if (v !== null && v !== '') { empty = false; break; } }
        if (!empty) { const row = []; for (let c = rg.c1; c <= rg.c2; c++) row.push(PX.cloneCell(sh.cells.get(U.key(r, c)))); rows.push({ r, row }); }
      }
      const removed = rg.r2 - rg.r1 + 1 - rows.length;
      this.wb.tx('Boş satırları sil', () => {
        for (let r = rg.r1; r <= rg.r2; r++) {
          const k = rows[r - rg.r1];
          for (let c = rg.c1; c <= rg.c2; c++) {
            const out = k ? k.row[c - rg.c1] : null;
            if (out && out.f !== undefined) out.f = F.shiftFormula(out.f, r - k.r, 0);
            this.wb.setCell(sh, r, c, out);
          }
        }
      });
      this.app.ui.toast(removed + ' boş satır kaldırıldı', 'ok');
    },

    fillBlanksFromAbove() {
      const sh = this.wb.sheet;
      const rg = this.targetRange();
      let n = 0;
      this.wb.tx('Boşları üsttekiyle doldur', () => {
        for (let c = rg.c1; c <= rg.c2; c++) {
          let last = null;
          for (let r = rg.r1; r <= rg.r2; r++) {
            const cell = sh.cells.get(U.key(r, c));
            const v = sh.displayValue(r, c);
            if (v === null || v === '') { if (last) { this.wb.setCell(sh, r, c, Object.assign(PX.cloneCell(cell) || {}, { v: last.v, st: last.st })); n++; } }
            else last = { v, st: cell && cell.st };
          }
        }
      });
      this.app.ui.toast(n + ' boş hücre dolduruldu', 'ok');
    },

    splitColumn(delim) {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const rg = this.targetRange();
      const c = s.ac;
      let maxParts = 1;
      const rows = [];
      for (let r = rg.r1; r <= rg.r2; r++) {
        const v = sh.displayValue(r, c);
        const parts = typeof v === 'string' ? (delim === ' ' ? v.trim().split(/\s+/) : v.split(delim)) : [v];
        maxParts = Math.max(maxParts, parts.length);
        rows.push(parts);
      }
      // sağdaki sütunlar dolu mu?
      for (let r = rg.r1; r <= rg.r2; r++) for (let k = 1; k < maxParts; k++) {
        const v = sh.displayValue(r, c + k);
        if (v !== null && v !== '') {
          if (!confirm('Sağdaki sütunlarda veri var ve üzerine yazılacak. Devam edilsin mi?')) return;
          r = rg.r2 + 1;
          break;
        }
      }
      this.wb.tx('Metni sütunlara böl', () => {
        rows.forEach((parts, i) => parts.forEach((p, k) => this.wb.input(sh, rg.r1 + i, c + k, p === null ? '' : String(p).trim())));
      });
      this.app.ui.toast('Sütun ' + maxParts + ' parçaya bölündü', 'ok');
    },

    /* ---------------- birleştir ---------------- */
    toggleMerge() {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      const existing = sh.merges.filter((m) => !(m.r2 < s.r1 || m.r1 > s.r2 || m.c2 < s.c1 || m.c1 > s.c2));
      this.wb.tx('Birleştir', () => {
        this.wb.history.recordMeta(sh);
        if (existing.length) sh.merges = sh.merges.filter((m) => !existing.includes(m));
        else if (s.r1 !== s.r2 || s.c1 !== s.c2) {
          let lost = 0;
          for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) {
            if (r === s.r1 && c === s.c1) continue;
            const cell = sh.cells.get(U.key(r, c));
            if (cell && (cell.v !== undefined || cell.f !== undefined)) { lost++; this.wb.setCell(sh, r, c, Object.assign(PX.cloneCell(cell), { v: undefined, f: undefined })); }
          }
          sh.merges.push({ r1: s.r1, c1: s.c1, r2: s.r2, c2: s.c2 });
          const cell = PX.cloneCell(sh.cells.get(U.key(s.r1, s.c1))) || {};
          cell.st = Object.assign({}, cell.st, { ha: (cell.st && cell.st.ha) || 'center' });
          this.wb.setCell(sh, s.r1, s.c1, cell);
          if (lost) this.app.ui.toast('Birleştirmede yalnızca sol üst hücrenin değeri korundu (' + lost + ' değer silindi). Geri almak için Ctrl+Z.', 'warn', 5000);
        }
        sh.invalidate();
      });
    },

    /* ---------------- satır/sütun gizle ---------------- */
    hide(axis, show) {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      this.wb.tx(show ? 'Göster' : 'Gizle', () => {
        this.wb.history.recordMeta(sh);
        if (axis === 'r') {
          const set = new Set(sh.hiddenRows);
          if (show) { for (let r = Math.max(0, s.r1 - 1); r <= s.r2 + 1; r++) set.delete(r); }
          else for (let r = s.r1; r <= s.r2; r++) set.add(r);
          sh.hiddenRows = [...set];
        } else {
          const set = new Set(sh.hiddenCols);
          if (show) { for (let c = Math.max(0, s.c1 - 1); c <= s.c2 + 1; c++) set.delete(c); }
          else for (let c = s.c1; c <= s.c2; c++) set.add(c);
          sh.hiddenCols = [...set];
        }
        sh.invalidate();
      });
    },

    freeze(mode) {
      const sh = this.wb.sheet;
      const s = this.grid.sel;
      this.wb.tx('Bölmeleri dondur', () => {
        this.wb.history.recordMeta(sh);
        if (mode === 'row') sh.freeze = { r: sh.freeze.r === 1 && !sh.freeze.c ? 0 : 1, c: 0 };
        else if (mode === 'col') sh.freeze = { r: 0, c: sh.freeze.c === 1 && !sh.freeze.r ? 0 : 1 };
        else if (mode === 'none') sh.freeze = { r: 0, c: 0 };
        else sh.freeze = sh.freeze.r || sh.freeze.c ? { r: 0, c: 0 } : { r: s.ar, c: s.ac };
      });
      this.grid.scroller.scrollTop = 0;
      this.grid.scroller.scrollLeft = 0;
    },

    /** Seçimi tabloya dönüştür: başlık stili, şeritli satırlar, filtre, dondurma */
    formatAsTable(theme) {
      const sh = this.wb.sheet;
      const rg = this.targetRange();
      const colors = theme || { head: '#1a73e8', band: '#eef3fd' };
      this.wb.tx('Tablo olarak biçimlendir', () => {
        this.wb.history.recordMeta(sh);
        for (let c = rg.c1; c <= rg.c2; c++) {
          const cell = PX.cloneCell(sh.cells.get(U.key(rg.r1, c))) || {};
          cell.st = Object.assign({}, cell.st, { b: true, bg: colors.head, fc: '#ffffff' });
          this.wb.setCell(sh, rg.r1, c, cell);
        }
        for (let r = rg.r1 + 1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
          const cell = PX.cloneCell(sh.cells.get(U.key(r, c))) || {};
          const st = Object.assign({}, cell.st);
          if ((r - rg.r1) % 2 === 0) st.bg = colors.band; else delete st.bg;
          st.bd = Object.assign({}, st.bd, { b: 'thin|#dadce0' });
          cell.st = st;
          this.wb.setCell(sh, r, c, cell);
        }
        sh.filter = { range: rg, criteria: {} };
        if (rg.r1 === 0) sh.freeze = { r: 1, c: sh.freeze.c };
      });
      this.applyFilters(sh);
      this.autofitRange(rg);
      this.app.ui.toast('Tablo oluşturuldu: başlık, şeritli satırlar ve filtre eklendi', 'ok');
    },

    autofitRange(rg) {
      const grid = this.grid;
      const s = grid.sel;
      grid.sel = { r1: 0, c1: rg.c1, r2: this.wb.sheet.rowCount - 1, c2: rg.c2, ar: s.ar, ac: s.ac };
      this.autofit('col', rg.c1);
      grid.sel = s;
    },
  };

  /* ================= Koşullu biçimlendirme ================= */
  const CF = {
    cache: new Map(),
    gen: -1,
    TYPES: [
      { id: 'gt', label: 'Büyüktür', args: 1 }, { id: 'lt', label: 'Küçüktür', args: 1 },
      { id: 'between', label: 'Arasında', args: 2 }, { id: 'eq', label: 'Eşittir', args: 1 },
      { id: 'contains', label: 'Metin içerir', args: 1 }, { id: 'dup', label: 'Yinelenen değerler', args: 0 },
      { id: 'unique', label: 'Benzersiz değerler', args: 0 }, { id: 'top', label: 'En yüksek N', args: 1 },
      { id: 'bottom', label: 'En düşük N', args: 1 }, { id: 'aboveAvg', label: 'Ortalamanın üstü', args: 0 },
      { id: 'belowAvg', label: 'Ortalamanın altı', args: 0 }, { id: 'blank', label: 'Boş hücreler', args: 0 },
      { id: 'error', label: 'Hatalı hücreler', args: 0 }, { id: 'today', label: 'Tarih: bugün', args: 0 },
      { id: 'pastDue', label: 'Tarih: geçmiş', args: 0 }, { id: 'formula', label: 'Formül doğruysa (ör. =$C2>100)', args: 1 },
      { id: 'bar', label: 'Veri çubukları', args: 0, visual: true }, { id: 'scale', label: 'Renk skalası (kırmızı→yeşil)', args: 0, visual: true },
      { id: 'scale2', label: 'Renk skalası (beyaz→mavi)', args: 0, visual: true },
    ],

    stats(sheet, rule) {
      if (this.gen !== PX.E.gen) { this.cache.clear(); this.gen = PX.E.gen; }
      let s = this.cache.get(rule);
      if (s) return s;
      const rg = rule.range;
      const ext = sheet.extent();
      const nums = [], counts = new Map();
      for (let r = rg.r1; r <= Math.min(rg.r2, ext.r); r++) for (let c = rg.c1; c <= Math.min(rg.c2, ext.c); c++) {
        const v = sheet.displayValue(r, c);
        if (typeof v === 'number') nums.push(v);
        if (v !== null && v !== '') { const k = typeof v === 'string' ? v.toLocaleLowerCase('tr') : String(v); counts.set(k, (counts.get(k) || 0) + 1); }
      }
      const sorted = nums.slice().sort((a, b) => a - b);
      s = { min: sorted[0], max: sorted[sorted.length - 1], avg: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0, sorted, counts };
      this.cache.set(rule, s);
      return s;
    },

    test(sheet, rule, r, c, v) {
      const num = (x) => { const p = Fmt.parseInput(String(x)); return typeof p.v === 'number' ? p.v : NaN; };
      switch (rule.type) {
        case 'gt': return typeof v === 'number' && v > num(rule.v1);
        case 'lt': return typeof v === 'number' && v < num(rule.v1);
        case 'between': return typeof v === 'number' && v >= num(rule.v1) && v <= num(rule.v2);
        case 'eq': { const n = num(rule.v1); return isNaN(n) ? String(v ?? '').toLocaleLowerCase('tr') === String(rule.v1).toLocaleLowerCase('tr') : v === n; }
        case 'contains': return v !== null && String(Fmt.format(v).text).toLocaleLowerCase('tr').includes(String(rule.v1).toLocaleLowerCase('tr'));
        case 'blank': return v === null || v === '';
        case 'error': return !!(v && v.e);
        case 'dup': case 'unique': {
          if (v === null || v === '') return false;
          const k = typeof v === 'string' ? v.toLocaleLowerCase('tr') : String(v);
          const n = this.stats(sheet, rule).counts.get(k) || 0;
          return rule.type === 'dup' ? n > 1 : n === 1;
        }
        case 'top': case 'bottom': {
          if (typeof v !== 'number') return false;
          const st = this.stats(sheet, rule);
          const n = Math.max(1, Math.floor(num(rule.v1) || 10));
          if (rule.type === 'top') return v >= st.sorted[Math.max(0, st.sorted.length - n)];
          return v <= st.sorted[Math.min(st.sorted.length - 1, n - 1)];
        }
        case 'aboveAvg': return typeof v === 'number' && v > this.stats(sheet, rule).avg;
        case 'belowAvg': return typeof v === 'number' && v < this.stats(sheet, rule).avg;
        case 'today': return typeof v === 'number' && Math.floor(v) === U.todaySerial();
        case 'pastDue': return typeof v === 'number' && v < U.todaySerial() && v > 0;
        case 'formula': {
          const src = String(rule.v1).replace(/^=/, '');
          const f = F.shiftFormula(src, r - rule.range.r1, c - rule.range.c1);
          let res = PX.E.evalFormula(f, { sheet, r, c });
          if (res instanceof PX.E.RangeVal) res = res.get(0, 0);
          return res === true || (typeof res === 'number' && res !== 0);
        }
      }
      return false;
    },

    styleFor(sheet, r, c, v) {
      let out = null;
      for (const rule of sheet.condFormats) {
        if (!U.inRange(rule.range, r, c)) continue;
        if (rule.type === 'bar') {
          if (typeof v !== 'number') continue;
          const st = this.stats(sheet, rule);
          const lo = Math.min(0, st.min), span = st.max - lo || 1;
          out = Object.assign(out || {}, { bar: { pct: Math.max(0, (v - lo) / span), color: rule.color || '#4285f4' } });
          continue;
        }
        if (rule.type === 'scale' || rule.type === 'scale2') {
          if (typeof v !== 'number') continue;
          const st = this.stats(sheet, rule);
          const t = st.max === st.min ? 0.5 : (v - st.min) / (st.max - st.min);
          out = Object.assign(out || {}, { bg: rule.type === 'scale' ? scaleColor(t) : mix([255, 255, 255], [66, 133, 244], t) });
          continue;
        }
        if (this.test(sheet, rule, r, c, v)) out = Object.assign({}, rule.style || {}, out || {});
      }
      return out;
    },

    add(rule) {
      const sh = PX.app.wb.sheet;
      PX.app.wb.tx('Koşullu biçimlendirme', () => {
        PX.app.wb.history.recordMeta(sh);
        sh.condFormats.push(Object.assign({ id: U.uid() }, rule));
      });
    },
  };

  function mix(a, b, t) {
    const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
    return 'rgb(' + c.join(',') + ')';
  }
  function scaleColor(t) {
    return t < 0.5 ? mix([248, 105, 107], [255, 235, 132], t * 2) : mix([255, 235, 132], [99, 190, 123], (t - 0.5) * 2);
  }

  PX.Features = Features;
  PX.CF = CF;
})();
