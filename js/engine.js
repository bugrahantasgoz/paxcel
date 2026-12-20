/* Paxcel — hesaplama motoru */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const F = PX.F;

  class FErr {
    constructor(e, msg) { this.e = e; this.msg = msg || ''; }
    toString() { return this.e; }
  }
  const mkErr = (e) => (msg) => new FErr(e, msg);
  const ERR = {
    DIV0: mkErr('#DIV/0!'), NA: mkErr('#N/A'), VALUE: mkErr('#VALUE!'), REF: mkErr('#REF!'),
    NAME: mkErr('#NAME?'), NUM: mkErr('#NUM!'), SPILL: mkErr('#SPILL!'), CIRC: mkErr('#CIRC!'),
    CALC: mkErr('#CALC!'), NULL: mkErr('#NULL!'),
  };
  const isErr = (v) => v instanceof FErr;
  const MISSING = { missing: true };

  class RangeVal {
    constructor(sheet, r1, c1, r2, c2) {
      this.sheet = sheet; this.r1 = r1; this.c1 = c1; this.r2 = r2; this.c2 = c2;
    }
    get rows() { return this.r2 - this.r1 + 1; }
    get cols() { return this.c2 - this.c1 + 1; }
    get(i, j) { return E.getValue(this.sheet, this.r1 + i, this.c1 + j); }
    /** Kullanılan alanla sınırlandırılmış 2B dizi */
    toArray(full) {
      const ext = this.sheet.extent();
      const r2 = full ? this.r2 : Math.min(this.r2, Math.max(ext.r, this.r1));
      const c2 = full ? this.c2 : Math.min(this.c2, Math.max(ext.c, this.c1));
      const out = [];
      for (let r = this.r1; r <= r2; r++) {
        const row = [];
        for (let c = this.c1; c <= c2; c++) row.push(E.getValue(this.sheet, r, c));
        out.push(row);
      }
      return out;
    }
    forEach(cb) {
      const ext = this.sheet.extent();
      const r2 = Math.min(this.r2, ext.r), c2 = Math.min(this.c2, ext.c);
      for (let r = this.r1; r <= r2; r++) for (let c = this.c1; c <= c2; c++) cb(E.getValue(this.sheet, r, c), r - this.r1, c - this.c1);
    }
  }

  const E = {
    wb: null,
    gen: 0,
    funcs: {},       // foldKey(ad) -> tanım
    meta: [],        // otomatik tamamlama için
    ERR, FErr, isErr, RangeVal, MISSING,
    stats: { formulas: 0, ms: 0 },

    getSheetByName(name) {
      if (!name) return null;
      const l = name.toLowerCase();
      return this.wb.sheets.find((s) => s.name.toLowerCase() === l) || null;
    },

    /** Bir hücrenin (hesaplanmış) değeri */
    getValue(sheet, r, c) {
      const k = U.key(r, c);
      const cell = sheet.cells.get(k);
      if (cell) {
        if (cell.f !== undefined) {
          if (cell.gen !== this.gen) this.compute(sheet, k, cell);
          return cell.r;
        }
        if (cell.v !== null && cell.v !== undefined) return cell.v;
      }
      if (sheet.spill.has(k)) return sheet.spill.get(k);
      if (sheet.spillAnchors.size) {
        for (const [ak, rg] of sheet.spillAnchors) {
          if (U.inRange(rg, r, c)) {
            const ac = sheet.cells.get(ak);
            if (ac && ac.f !== undefined && ac.gen !== this.gen) {
              this.compute(sheet, ak, ac);
              if (sheet.spill.has(k)) return sheet.spill.get(k);
            }
          }
        }
      }
      return null;
    },

    compute(sheet, k, cell) {
      if (cell.computing === this.gen) {
        cell.r = ERR.CIRC('Döngüsel başvuru: formül dolaylı ya da doğrudan kendi sonucunu kullanıyor.');
        return;
      }
      cell.computing = this.gen;
      const r = U.keyR(k), c = U.keyC(k);
      let res;
      try {
        res = this.evalFormula(cell.f, { sheet, r, c });
      } catch (e) {
        if (e instanceof FErr) res = e;
        else if (e instanceof RangeError) res = ERR.CALC('Formül zinciri çok derin.');
        else { console.error(e); res = ERR.VALUE(String(e.message || e)); }
      }
      // diziyi taşır
      if (res instanceof RangeVal) res = res.rows === 1 && res.cols === 1 ? res.get(0, 0) : res.toArray();
      if (Array.isArray(res)) {
        if (res.length === 1 && res[0].length === 1) res = res[0][0];
        else res = this.spill(sheet, r, c, res);
      } else sheet.spillAnchors.delete(k);
      if (res === MISSING || res === undefined) res = 0;
      if (typeof res === 'number' && !isFinite(res)) res = ERR.NUM('Sonuç geçerli bir sayı değil.');
      // içe aktarılmış dosyada desteklenmeyen fonksiyonlar için önbellek değeri
      if (isErr(res) && res.e === '#NAME?' && cell.cv !== undefined) res = cell.cv;
      cell.r = res;
      cell.gen = this.gen;
      cell.computing = -1;
    },

    spill(sheet, r, c, arr) {
      const rows = arr.length, cols = arr[0] ? arr[0].length : 0;
      if (!cols) return ERR.CALC('Sonuç boş bir dizi.');
      const rg = { r1: r, c1: c, r2: r + rows - 1, c2: c + cols - 1 };
      const ak = U.key(r, c);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        if (!i && !j) continue;
        const k = U.key(r + i, c + j);
        const other = sheet.cells.get(k);
        if ((other && (other.f !== undefined || (other.v !== null && other.v !== undefined))) || sheet.spill.has(k)) {
          sheet.spillAnchors.set(ak, rg);
          return ERR.SPILL('Sonuç ' + rows + '×' + cols + ' hücreye yayılmak istiyor ama ' + U.addr(r + i, c + j) + ' dolu. Bu alanı boşaltın.');
        }
      }
      sheet.spillAnchors.set(ak, rg);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        if (!i && !j) continue;
        let v = arr[i][j];
        if (v === undefined || v === MISSING) v = null;
        sheet.spill.set(U.key(r + i, c + j), v);
      }
      sheet.extentDirty = true;
      let v0 = arr[0][0];
      return v0 === null || v0 === undefined ? 0 : v0;
    },

    evalFormula(src, ctx) {
      const p = F.parseCached(src);
      if (p.error) return ERR.NAME(p.error);
      return this.evalNode(p.ast, ctx);
    },

    evalNode(node, ctx) {
      switch (node.t) {
        case 'n': case 's': case 'b': return node.v;
        case 'e': return new FErr(node.v);
        case 'missing': return MISSING;
        case 'paren': return this.evalNode(node.a, ctx);
        case 'ref': return this.refVal(node.ref, ctx);
        case 'name': {
          const nm = this.wb.names && this.wb.names[node.v.toLowerCase()];
          if (nm) return this.evalFormula(nm.ref.replace(/^=/, ''), ctx);
          return ERR.NAME('"' + node.v + '" tanınmıyor. Metin yazmak istediyseniz tırnak içine alın: "' + node.v + '"');
        }
        case 'u': {
          const a = this.operand(this.evalNode(node.a, ctx));
          if (node.op === '+') return a;
          return this.mapUnary(a, (x) => -toNumStrict(x));
        }
        case 'pct': return this.mapUnary(this.operand(this.evalNode(node.a, ctx)), (x) => toNumStrict(x) / 100);
        case 'bin': {
          const a = this.operand(this.evalNode(node.a, ctx));
          const b = this.operand(this.evalNode(node.b, ctx));
          return this.mapBinary(a, b, node.op);
        }
        case 'arr': return node.rows.map((row) => row.map((n) => { const v = this.operand(this.evalNode(n, ctx)); return Array.isArray(v) ? v[0][0] : v; }));
        case 'fn': {
          const def = this.funcs[U.foldKey(node.name)];
          if (!def) return ERR.NAME('"' + node.name + '" adında bir fonksiyon yok. Yazımı kontrol edin.');
          try {
            if (def.lazy) return def.fn(node.args, ctx, this);
            const args = node.args.map((a) => this.evalNode(a, ctx));
            if (def.min !== undefined && args.length < def.min) return ERR.NA(def.name + ' en az ' + def.min + ' bağımsız değişken ister.');
            return def.fn(args, ctx, this);
          } catch (e) {
            if (e instanceof FErr) return e;
            throw e;
          }
        }
      }
      return ERR.VALUE();
    },

    refVal(ref, ctx) {
      let sheet = ctx.sheet;
      if (ref.sheet) {
        sheet = this.getSheetByName(ref.sheet);
        if (!sheet) return ERR.REF('"' + ref.sheet + '" adlı sayfa bulunamadı.');
      }
      return new RangeVal(sheet, Math.min(ref.r1, ref.r2), Math.min(ref.c1, ref.c2), Math.max(ref.r1, ref.r2), Math.max(ref.c1, ref.c2));
    },

    /** İşlem için: tek hücre -> değer, çok hücre -> dizi */
    operand(x) {
      if (x instanceof RangeVal) {
        if (x.rows === 1 && x.cols === 1) return x.get(0, 0);
        return x.toArray(x.rows * x.cols <= 100000);
      }
      if (x === MISSING) return null;
      return x;
    },

    mapUnary(a, fn) {
      const one = (x) => { if (isErr(x)) return x; try { return fn(x); } catch (e) { if (e instanceof FErr) return e; throw e; } };
      return Array.isArray(a) ? a.map((row) => row.map(one)) : one(a);
    },

    mapBinary(a, b, op) {
      const one = (x, y) => binOp(x, y, op);
      if (!Array.isArray(a) && !Array.isArray(b)) return one(a, b);
      const A = Array.isArray(a) ? a : [[a]], B = Array.isArray(b) ? b : [[b]];
      const rows = Math.max(A.length, B.length), cols = Math.max(A[0].length, B[0].length);
      const out = [];
      for (let i = 0; i < rows; i++) {
        const row = [];
        for (let j = 0; j < cols; j++) {
          const x = pick(A, i, j), y = pick(B, i, j);
          row.push(x === undefined || y === undefined ? ERR.NA() : one(x, y));
        }
        out.push(row);
      }
      return out;
    },

    /** Tüm çalışma kitabını yeniden hesaplar */
    recalc() {
      const t0 = performance.now();
      this.gen++;
      let count = 0;
      for (const sh of this.wb.sheets) { sh.spill.clear(); sh.extentDirty = true; }
      for (const sh of this.wb.sheets) {
        const keys = [];
        for (const [k, cell] of sh.cells) if (cell.f !== undefined) keys.push(k);
        keys.sort((a, b) => a - b);
        for (const k of keys) {
          const cell = sh.cells.get(k);
          if (cell.gen !== this.gen) this.compute(sh, k, cell);
          count++;
        }
      }
      this.stats = { formulas: count, ms: performance.now() - t0 };
    },

    register(defs) {
      for (const d of defs) {
        this.funcs[U.foldKey(d.name)] = d;
        if (d.tr) for (const t of d.tr.split(',')) this.funcs[U.foldKey(t)] = d;
        if (d.alias) for (const t of d.alias.split(',')) this.funcs[U.foldKey(t)] = d;
      }
    },

    canonicalFormula(src) {
      const semi = F.hasSemicolon(src);
      return F.rewrite(src, {
        func: (name) => { const d = this.funcs[U.foldKey(name)]; return d ? d.name : name; },
        sep: ',',
        num: (tk) => (semi ? tk.text.replace(',', '.') : tk.text),
        bool: (v) => (v ? 'TRUE' : 'FALSE'),
      });
    },
  };

  function pick(A, i, j) {
    const row = A.length === 1 ? A[0] : A[i];
    if (!row) return undefined;
    return row.length === 1 ? row[0] : row[j];
  }

  function toNumStrict(x) {
    if (isErr(x)) throw x;
    if (x === null || x === undefined || x === MISSING) return 0;
    if (typeof x === 'number') return x;
    if (typeof x === 'boolean') return x ? 1 : 0;
    const s = String(x).trim();
    if (s === '') throw ERR.VALUE('Boş metin sayıya çevrilemez.');
    const n = Number(s);
    if (!isNaN(n)) return n;
    const p = PX.Fmt.parseInput(s);
    if (typeof p.v === 'number') return p.v;
    throw ERR.VALUE('"' + s + '" bir sayı değil, bu yüzden hesaplamada kullanılamıyor.');
  }

  function typeRank(v) {
    if (typeof v === 'number') return 1;
    if (typeof v === 'string') return 2;
    if (typeof v === 'boolean') return 3;
    return 0;
  }

  function compare(x, y) {
    if (x === null || x === undefined) x = typeof y === 'string' ? '' : typeof y === 'boolean' ? false : 0;
    if (y === null || y === undefined) y = typeof x === 'string' ? '' : typeof x === 'boolean' ? false : 0;
    const tx = typeRank(x), ty = typeRank(y);
    if (tx !== ty) return tx - ty;
    if (tx === 2) {
      const a = x.toLocaleLowerCase('tr'), b = y.toLocaleLowerCase('tr');
      return a < b ? -1 : a > b ? 1 : 0;
    }
    if (tx === 3) return (x ? 1 : 0) - (y ? 1 : 0);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  function toStr(x) {
    if (isErr(x)) throw x;
    if (x === null || x === undefined || x === MISSING) return '';
    if (typeof x === 'boolean') return PX.Fmt.format(x).text;
    if (typeof x === 'number') return PX.Fmt.generalNumber(x);
    return String(x);
  }

  function binOp(x, y, op) {
    if (isErr(x)) return x;
    if (isErr(y)) return y;
    try {
      switch (op) {
        case '+': return toNumStrict(x) + toNumStrict(y);
        case '-': return toNumStrict(x) - toNumStrict(y);
        case '*': return toNumStrict(x) * toNumStrict(y);
        case '/': {
          const d = toNumStrict(y);
          if (d === 0) return ERR.DIV0('Sıfıra bölme: bölen hücre boş ya da 0.');
          return toNumStrict(x) / d;
        }
        case '^': {
          const r = Math.pow(toNumStrict(x), toNumStrict(y));
          return isNaN(r) ? ERR.NUM() : r;
        }
        case '&': return toStr(x) + toStr(y);
        case '=': return compare(x, y) === 0;
        case '<>': return compare(x, y) !== 0;
        case '<': return compare(x, y) < 0;
        case '>': return compare(x, y) > 0;
        case '<=': return compare(x, y) <= 0;
        case '>=': return compare(x, y) >= 0;
      }
    } catch (e) {
      if (e instanceof FErr) return e;
      throw e;
    }
    return ERR.VALUE();
  }

  E.toNum = toNumStrict;
  E.toStr = toStr;
  E.compare = compare;
  PX.E = E;
})();
