/* Paxcel — dosya işlemleri: .paxcel (kendi biçimi), .xlsx/.xls/.ods, .csv */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;

  const EXT = 'paxcel';
  const MIME = 'application/x-paxcel';

  function parseDelimited(text, delim) {
    const rows = [];
    let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
        continue;
      }
      if (ch === '"' && cur === '') { q = true; continue; }
      if (ch === delim) { row.push(cur); cur = ''; continue; }
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); rows.push(row); row = []; cur = '';
        continue;
      }
      cur += ch;
    }
    row.push(cur);
    rows.push(row);
    return rows;
  }

  function detectDelimiter(text) {
    const sample = text.split(/\r?\n/).slice(0, 10).join('\n');
    let best = ',', bestN = -1;
    for (const d of [';', ',', '\t', '|']) {
      const n = sample.split(d).length;
      if (n > bestN) { best = d; bestN = n; }
    }
    return best;
  }

  function csvToWorkbook(text, name) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const rows = parseDelimited(text.replace(/\n$/, ''), detectDelimiter(text));
    const wb = new PX.Workbook();
    const sh = wb.sheets[0];
    sh.name = (name || 'Sayfa1').replace(/\.[^.]+$/, '').slice(0, 31) || 'Sayfa1';
    wb.history.begin('import');
    rows.forEach((row, r) => row.forEach((t, c) => { if (t !== '') wb.input(sh, r, c, t); }));
    wb.history.tx = null;
    return wb;
  }

  function toCSV(sheet, delim = ';') {
    const ext = sheet.extent();
    const lines = [];
    for (let r = 0; r <= ext.r; r++) {
      const row = [];
      for (let c = 0; c <= ext.c; c++) {
        const cell = sheet.cells.get(U.key(r, c));
        let t = PX.Fmt.format(sheet.displayValue(r, c), cell && cell.st && cell.st.nf).text;
        if (/[";\n,\t]/.test(t)) t = '"' + t.replace(/"/g, '""') + '"';
        row.push(t);
      }
      lines.push(row.join(delim));
    }
    return '\ufeff' + lines.join('\r\n');
  }

  /* ---------- .paxcel ---------- */
  async function gzip(str) {
    if (!window.CompressionStream) return new Blob([str], { type: MIME });
    const s = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Blob([await new Response(s).arrayBuffer()], { type: MIME });
  }
  async function gunzip(buf) {
    const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).text();
  }

  async function toPaxcel(wb) {
    const doc = { format: 'paxcel', version: 1, app: 'Paxcel', saved: new Date().toISOString(), workbook: wb.toJSON() };
    return gzip(JSON.stringify(doc));
  }

  async function fromPaxcel(buf) {
    const b = new Uint8Array(buf);
    const text = b[0] === 0x1f && b[1] === 0x8b ? await gunzip(buf) : new TextDecoder().decode(buf);
    const doc = JSON.parse(text);
    if (doc.format !== 'paxcel') throw new Error('Bu dosya bir Paxcel dosyası değil.');
    return PX.Workbook.fromJSON(doc.workbook);
  }

  /* ---------- Excel ---------- */
  function cleanFormula(f) {
    return f.replace(/_xlfn\._xlws\.|_xlfn\.|_xlws\./g, '').replace(/^=/, '');
  }

  function fromXlsx(buf) {
    if (!window.XLSX) throw new Error('Excel kütüphanesi yüklenemedi (internet bağlantısını kontrol edin).');
    const x = XLSX.read(buf, { type: 'array', cellFormula: true, cellStyles: true, cellNF: true, cellDates: false });
    const wb = new PX.Workbook();
    wb.sheets = [];
    for (const name of x.SheetNames) {
      const ws = x.Sheets[name];
      const sh = new PX.Sheet(name);
      for (const key of Object.keys(ws)) {
        if (key[0] === '!') continue;
        const a = XLSX.utils.decode_cell(key);
        const xc = ws[key];
        const cell = {};
        if (xc.f) {
          cell.f = cleanFormula(xc.f);
          if (xc.t !== 'e' && xc.v !== undefined) cell.cv = xc.v;
        } else if (xc.t !== 'z' && xc.t !== 'e' && xc.v !== undefined && xc.v !== '') cell.v = xc.v;
        const st = {};
        if (xc.z && xc.z !== 'General') st.nf = String(xc.z);
        const s = xc.s;
        if (s) {
          const fill = s.fgColor && s.fgColor.rgb;
          if (fill && s.patternType === 'solid') st.bg = '#' + String(fill).slice(-6);
          if (s.font) { if (s.font.bold) st.b = true; if (s.font.italic) st.i = true; }
        }
        if (Object.keys(st).length) cell.st = st;
        if (Object.keys(cell).length) sh.cells.set(U.key(a.r, a.c), cell);
      }
      (ws['!cols'] || []).forEach((c, i) => {
        if (!c) return;
        if (c.hidden) sh.hiddenCols.push(i);
        const w = c.wpx || (c.wch ? c.wch * 7 + 5 : c.width ? c.width * 7 + 5 : 0);
        if (w) sh.colW[i] = Math.round(w);
      });
      (ws['!rows'] || []).forEach((r, i) => {
        if (!r) return;
        if (r.hidden) sh.hiddenRows.push(i);
        const h = r.hpx || (r.hpt ? (r.hpt * 4) / 3 : 0);
        if (h) sh.rowH[i] = Math.round(h);
      });
      sh.merges = (ws['!merges'] || []).map((m) => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c }));
      if (ws['!autofilter'] && ws['!autofilter'].ref) {
        const d = XLSX.utils.decode_range(ws['!autofilter'].ref);
        sh.filter = { range: { r1: d.s.r, c1: d.s.c, r2: d.e.r, c2: d.e.c }, criteria: {} };
      }
      const ext = sh.usedBounds();
      sh.rowCount = Math.max(200, ext.r + 50);
      sh.colCount = Math.max(30, ext.c + 10);
      sh.invalidate();
      wb.sheets.push(sh);
    }
    if (!wb.sheets.length) wb.sheets.push(new PX.Sheet('Sayfa1'));
    const names = (x.Workbook && x.Workbook.Names) || [];
    for (const n of names) if (n.Name && n.Ref && !n.Name.startsWith('_xlnm')) wb.names[n.Name.toLowerCase()] = { name: n.Name, ref: n.Ref };
    return wb;
  }

  const ERR_CODES = { '#NULL!': 0x00, '#DIV/0!': 0x07, '#VALUE!': 0x0f, '#REF!': 0x17, '#NAME?': 0x1d, '#NUM!': 0x24, '#N/A': 0x2a };

  function hex(c) {
    if (!c) return undefined;
    let m = /^#?([0-9a-f]{6})$/i.exec(c);
    if (m) return m[1].toUpperCase();
    m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
    if (m) return [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
    return undefined;
  }

  function xlsxStyle(st) {
    if (!st) return undefined;
    const s = {};
    const font = {};
    if (st.b) font.bold = true;
    if (st.i) font.italic = true;
    if (st.u) font.underline = true;
    if (st.s) font.strike = true;
    if (st.fs) font.sz = st.fs;
    if (st.ff) font.name = st.ff;
    if (st.fc && hex(st.fc)) font.color = { rgb: hex(st.fc) };
    if (Object.keys(font).length) s.font = font;
    if (st.bg && hex(st.bg)) s.fill = { patternType: 'solid', fgColor: { rgb: hex(st.bg) } };
    const al = {};
    if (st.ha) al.horizontal = st.ha;
    if (st.va) al.vertical = st.va === 'middle' ? 'center' : st.va;
    if (st.wrap) al.wrapText = true;
    if (st.ind) al.indent = st.ind;
    if (Object.keys(al).length) s.alignment = al;
    if (st.bd) {
      const b = {};
      for (const [k, side] of [['t', 'top'], ['b', 'bottom'], ['l', 'left'], ['r', 'right']]) {
        if (!st.bd[k]) continue;
        const [style, color] = String(st.bd[k]).split('|');
        b[side] = { style: style === 'medium' ? 'medium' : style === 'thick' ? 'thick' : style === 'dashed' ? 'dashed' : style === 'dotted' ? 'dotted' : 'thin', color: { rgb: hex(color) || '000000' } };
      }
      s.border = b;
    }
    if (st.nf) s.numFmt = st.nf;
    return Object.keys(s).length ? s : undefined;
  }

  // Excel 2010 sonrası fonksiyonlar dosyada _xlfn. önekiyle saklanır (yoksa Excel #AD? gösterir)
  const XLFN = ['IFS', 'SWITCH', 'MAXIFS', 'MINIFS', 'TEXTJOIN', 'CONCAT', 'XLOOKUP', 'XMATCH', 'UNIQUE', 'SORT', 'SORTBY', 'FILTER', 'SEQUENCE', 'RANDARRAY', 'IFNA', 'DAYS', 'ISOWEEKNUM', 'TEXTSPLIT', 'TEXTBEFORE', 'TEXTAFTER', 'LET', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'RANK.EQ', 'PERCENTILE.INC', 'QUARTILE.INC', 'CEILING.MATH', 'FLOOR.MATH', 'VSTACK', 'HSTACK', 'TAKE', 'DROP', 'CHOOSECOLS', 'CHOOSEROWS', 'TOCOL', 'TOROW', 'WRAPROWS', 'WRAPCOLS'];
  function xlfn(f) {
    return PX.F.rewrite(f, { func: (n) => (XLFN.includes(n.toUpperCase()) ? (n.toUpperCase() === 'FILTER' || n.toUpperCase() === 'SORT' || n.toUpperCase() === 'SORTBY' ? '_xlfn._xlws.' : '_xlfn.') + n : n) });
  }
  function toXlsx(wb) {
    if (!window.XLSX) throw new Error('Excel kütüphanesi yüklenemedi (internet bağlantısını kontrol edin).');
    const out = XLSX.utils.book_new();
    const warnings = [];
    for (const sh of wb.sheets) {
      const ws = {};
      let maxR = 0, maxC = 0;
      for (const [k, cell] of sh.cells) {
        const r = U.keyR(k), c = U.keyC(k);
        maxR = Math.max(maxR, r); maxC = Math.max(maxC, c);
        const x = {};
        let v = cell.f !== undefined ? cell.r : cell.v;
        if (v && typeof v === 'object' && v.e) { x.t = 'e'; x.v = ERR_CODES[v.e] !== undefined ? ERR_CODES[v.e] : 0x0f; }
        else if (typeof v === 'number') { x.t = 'n'; x.v = v; }
        else if (typeof v === 'boolean') { x.t = 'b'; x.v = v; }
        else if (v === null || v === undefined) { x.t = cell.f !== undefined ? 'n' : 'z'; if (cell.f !== undefined) x.v = 0; }
        else { x.t = 's'; x.v = String(v); }
        if (cell.f !== undefined) x.f = xlfn(PX.E.canonicalFormula(cell.f));
        if (cell.st && cell.st.nf) x.z = cell.st.nf;
        const s = xlsxStyle(cell.st);
        if (s) x.s = s;
        if (cell.n) x.c = [{ a: 'Paxcel', t: cell.n }];
        ws[XLSX.utils.encode_cell({ r, c })] = x;
      }
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
      const cols = [];
      for (let c = 0; c <= maxC; c++) cols.push({ wpx: sh.colW[c] !== undefined ? sh.colW[c] : sh.defColW, hidden: sh.isColHidden(c) || undefined });
      ws['!cols'] = cols;
      const rows = [];
      for (let r = 0; r <= maxR; r++) rows.push(sh.rowH[r] !== undefined || sh.hiddenRowSet.has(r) ? { hpx: sh.rowH[r] || sh.defRowH, hidden: sh.hiddenRowSet.has(r) || undefined } : null);
      ws['!rows'] = rows;
      if (sh.merges.length) ws['!merges'] = sh.merges.map((m) => ({ s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } }));
      if (sh.filter) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: sh.filter.range.r1, c: sh.filter.range.c1 }, e: { r: sh.filter.range.r2, c: sh.filter.range.c2 } }) };
      if (sh.charts.length) warnings.push(sh.name + ': grafikler');
      if (sh.condFormats.length) warnings.push(sh.name + ': koşullu biçimler');
      if (sh.validations.length) warnings.push(sh.name + ': veri doğrulama');
      XLSX.utils.book_append_sheet(out, ws, sh.name.slice(0, 31));
    }
    const names = Object.values(wb.names || {});
    if (names.length) out.Workbook = { Names: names.map((n) => ({ Name: n.name, Ref: n.ref.replace(/^=/, '') })) };
    const data = XLSX.write(out, { bookType: 'xlsx', type: 'array', cellStyles: true });
    return { blob: new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), warnings };
  }

  /* ---------- açma / kaydetme ---------- */
  async function openFile(file) {
    const name = file.name || 'dosya';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const buf = await file.arrayBuffer();
    let wb;
    if (ext === EXT) wb = await fromPaxcel(buf);
    else if (ext === 'csv' || ext === 'txt' || ext === 'tsv') wb = csvToWorkbook(new TextDecoder().decode(buf), name);
    else wb = fromXlsx(buf);
    wb.props.title = name.replace(/\.[^.]+$/, '');
    wb.props.sourceExt = ext;
    return wb;
  }

  async function saveBlob(blob, suggestedName, types, handle) {
    // Masaüstü uygulaması: yerel kaydet penceresi, dosya yoluna doğrudan yazma
    if (window.paxDesktop) {
      const p = (handle && handle.desktopPath) || (await window.paxDesktop.saveDialog(suggestedName, types));
      if (!p) return null;
      const r = await window.paxDesktop.writeFile(p, new Uint8Array(await blob.arrayBuffer()));
      return { desktopPath: r.path, name: r.name };
    }
    if (window.showSaveFilePicker) {
      try {
        const h = handle || (await window.showSaveFilePicker({ suggestedName, types }));
        const w = await h.createWritable();
        await w.write(blob);
        await w.close();
        return h;
      } catch (e) {
        if (e.name === 'AbortError') return null;
        console.warn(e);
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return null;
  }

  const TYPES = {
    paxcel: [{ description: 'Paxcel çalışma kitabı', accept: { [MIME]: ['.' + EXT] } }],
    xlsx: [{ description: 'Excel çalışma kitabı', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }],
    csv: [{ description: 'CSV (noktalı virgülle ayrılmış)', accept: { 'text/csv': ['.csv'] } }],
  };

  /* ---------- otomatik kayıt (IndexedDB) ---------- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('paxcel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function kvSet(key, val) {
    const db = await idb();
    return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(val, key); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }
  async function kvGet(key) {
    const db = await idb();
    return new Promise((res, rej) => { const t = db.transaction('kv').objectStore('kv').get(key); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); });
  }

  PX.IO = { EXT, MIME, TYPES, parseDelimited, detectDelimiter, csvToWorkbook, toCSV, toPaxcel, fromPaxcel, fromXlsx, toXlsx, openFile, saveBlob, kvSet, kvGet,
    /** Kaydetme penceresi var mı (yoksa indirme yapılır, iptal anlaşılamaz) */
    get hasPicker() { return !!(window.paxDesktop || window.showSaveFilePicker); },
  };
})();
