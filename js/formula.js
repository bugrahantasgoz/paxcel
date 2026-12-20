/* Paxcel — formül belirteçleyici, ayrıştırıcı ve başvuru dönüştürücü */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;

  const ERR_RE = /^#(NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|SPILL!|CALC!|CIRC!)/i;
  const ID_START = /[A-Za-z_\u00C0-\u024F]/;
  const ID_CHAR = /[\w.\u00C0-\u024F]/;
  const CELL = '\\$?[A-Za-z]{1,3}\\$?\\d+';
  const SHEET = "(?:'((?:[^']|'')+)'|([A-Za-z_\\u00C0-\\u024F][\\w.\\u00C0-\\u024F]*))!";
  const REF_RE = new RegExp(
    '^(?:' + SHEET + ')?(?:(' + CELL + ')(?::(' + CELL + '))?|(\\$?[A-Za-z]{1,3}):(\\$?[A-Za-z]{1,3})|(\\$?\\d+):(\\$?\\d+))'
  );

  function hasSemicolon(src) {
    let q = false, brace = 0;
    for (const ch of src) {
      if (ch === '"') q = !q;
      else if (!q && ch === '{') brace++;
      else if (!q && ch === '}') brace--;
      else if (!q && brace === 0 && ch === ';') return true;
    }
    return false;
  }

  function parseCellPart(s) {
    const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(s);
    return { c: U.colIndex(m[2]), r: parseInt(m[4], 10) - 1, ac: !!m[1], ar: !!m[3] };
  }

  function makeRefFromMatch(m) {
    const sheet = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2] !== undefined ? m[2] : null;
    if (m[3]) {
      const a = parseCellPart(m[3]);
      if (a.c >= U.MAX_COLS || a.r >= U.MAX_ROWS || a.r < 0) return null;
      if (m[4]) {
        const b = parseCellPart(m[4]);
        if (b.c >= U.MAX_COLS || b.r >= U.MAX_ROWS || b.r < 0) return null;
        return { sheet, kind: 'range', r1: a.r, c1: a.c, ar1: a.ar, ac1: a.ac, r2: b.r, c2: b.c, ar2: b.ar, ac2: b.ac };
      }
      return { sheet, kind: 'cell', r1: a.r, c1: a.c, ar1: a.ar, ac1: a.ac, r2: a.r, c2: a.c, ar2: a.ar, ac2: a.ac };
    }
    if (m[5]) {
      const ac1 = m[5][0] === '$', ac2 = m[6][0] === '$';
      const c1 = U.colIndex(m[5].replace('$', '')), c2 = U.colIndex(m[6].replace('$', ''));
      if (c1 >= U.MAX_COLS || c2 >= U.MAX_COLS) return null;
      return { sheet, kind: 'cols', r1: 0, r2: U.MAX_ROWS - 1, c1, c2, ac1, ac2, ar1: true, ar2: true };
    }
    if (m[7]) {
      const ar1 = m[7][0] === '$', ar2 = m[8][0] === '$';
      const r1 = parseInt(m[7].replace('$', ''), 10) - 1, r2 = parseInt(m[8].replace('$', ''), 10) - 1;
      if (r1 < 0 || r2 < 0) return null;
      return { sheet, kind: 'rows', c1: 0, c2: U.MAX_COLS - 1, r1, r2, ar1, ar2, ac1: true, ac2: true };
    }
    return null;
  }

  function quoteSheet(name) {
    if (/^[A-Za-z_\u00C0-\u024F][\w.\u00C0-\u024F]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name)) return name;
    return "'" + name.replace(/'/g, "''") + "'";
  }

  function refToText(ref) {
    const sp = ref.sheet ? quoteSheet(ref.sheet) + '!' : '';
    const cell = (r, c, ar, ac) => (ac ? '$' : '') + U.colName(c) + (ar ? '$' : '') + (r + 1);
    if (ref.kind === 'cell') return sp + cell(ref.r1, ref.c1, ref.ar1, ref.ac1);
    if (ref.kind === 'range') return sp + cell(ref.r1, ref.c1, ref.ar1, ref.ac1) + ':' + cell(ref.r2, ref.c2, ref.ar2, ref.ac2);
    if (ref.kind === 'cols') return sp + (ref.ac1 ? '$' : '') + U.colName(ref.c1) + ':' + (ref.ac2 ? '$' : '') + U.colName(ref.c2);
    return sp + (ref.ar1 ? '$' : '') + (ref.r1 + 1) + ':' + (ref.ar2 ? '$' : '') + (ref.r2 + 1);
  }

  /** Formül metnini (başındaki = olmadan) belirteçlere ayırır */
  function tokenize(src) {
    const semi = hasSemicolon(src);
    const toks = [];
    let i = 0, brace = 0;
    const push = (t, s, e, extra) => toks.push(Object.assign({ t, s, e, text: src.slice(s, e) }, extra));
    while (i < src.length) {
      const ch = src[i];
      const rest = src.slice(i);
      if (/\s/.test(ch)) {
        let j = i;
        while (j < src.length && /\s/.test(src[j])) j++;
        push('ws', i, j);
        i = j;
        continue;
      }
      if (ch === '"') {
        let j = i + 1, v = '';
        while (j < src.length) {
          if (src[j] === '"') {
            if (src[j + 1] === '"') { v += '"'; j += 2; continue; }
            break;
          }
          v += src[j++];
        }
        push('str', i, Math.min(j + 1, src.length), { v, open: j >= src.length });
        i = j + 1;
        continue;
      }
      if (ch === '#') {
        const m = ERR_RE.exec(rest);
        if (m) { push('err', i, i + m[0].length, { v: m[0].toUpperCase() }); i += m[0].length; continue; }
      }
      if (ch === '{') { brace++; push('{', i, i + 1); i++; continue; }
      if (ch === '}') { brace--; push('}', i, i + 1); i++; continue; }
      if (ch === '(' || ch === ')') { push(ch, i, i + 1); i++; continue; }
      if (ch === ',' && !(semi && /\d/.test(src[i + 1] || '') && /\d/.test(src[i - 1] || ''))) {
        push(brace > 0 ? 'acol' : 'sep', i, i + 1);
        i++;
        continue;
      }
      if (ch === ';') { push(brace > 0 ? 'arow' : 'sep', i, i + 1); i++; continue; }
      const two = src.substr(i, 2);
      if (two === '<=' || two === '>=' || two === '<>') { push('op', i, i + 2, { v: two }); i += 2; continue; }
      if ('+-*/^&=<>%'.includes(ch)) { push('op', i, i + 1, { v: ch }); i++; continue; }
      // başvuru
      if (ch === '$' || ch === "'" || ID_START.test(ch) || /\d/.test(ch)) {
        const m = REF_RE.exec(rest);
        if (m) {
          const len = m[0].length;
          const next = src[i + len] || '';
          let j = i + len;
          while (j < src.length && /\s/.test(src[j])) j++;
          const isFuncCall = src[j] === '(' && m[3] && !m[4] && m[1] === undefined && m[2] === undefined;
          const numberLike = m[7] && (/[.,\d]/.test(next) || (toks.length && toks[toks.length - 1].t === 'ws' && false));
          if (!ID_CHAR.test(next) && next !== '!' && !isFuncCall && !numberLike) {
            const ref = makeRefFromMatch(m);
            if (ref) { push('ref', i, i + len, { ref }); i += len; continue; }
          }
        }
      }
      if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] || ''))) {
        const re = semi ? /^(\d+([.,]\d+)?|[.,]\d+)([eE][-+]?\d+)?/ : /^(\d+(\.\d+)?|\.\d+)([eE][-+]?\d+)?/;
        const m = re.exec(rest);
        push('num', i, i + m[0].length, { v: Number(m[0].replace(',', '.')) });
        i += m[0].length;
        continue;
      }
      if (ID_START.test(ch)) {
        let j = i;
        while (j < src.length && ID_CHAR.test(src[j])) j++;
        const name = src.slice(i, j);
        let k = j;
        while (k < src.length && /\s/.test(src[k])) k++;
        if (src[k] === '(') { push('func', i, j, { name }); i = j; continue; }
        const f = U.foldKey(name);
        if (f === 'TRUE' || f === 'DOGRU') { push('bool', i, j, { v: true }); i = j; continue; }
        if (f === 'FALSE' || f === 'YANLIS') { push('bool', i, j, { v: false }); i = j; continue; }
        push('name', i, j, { name });
        i = j;
        continue;
      }
      push('bad', i, i + 1);
      i++;
    }
    return toks;
  }

  class ParseError extends Error {}

  const BIN_PREC = { '=': 10, '<>': 10, '<': 10, '>': 10, '<=': 10, '>=': 10, '&': 20, '+': 30, '-': 30, '*': 40, '/': 40, '^': 50 };

  function parse(src) {
    const toks = tokenize(src).filter((t) => t.t !== 'ws');
    let p = 0;
    const peek = () => toks[p];
    const next = () => toks[p++];
    const expect = (t) => {
      const tk = next();
      if (!tk || tk.t !== t) throw new ParseError(t === ')' ? 'Parantez kapatılmamış' : 'Beklenmeyen ifade');
      return tk;
    };

    function primary() {
      const tk = next();
      if (!tk) throw new ParseError('Formül eksik görünüyor');
      switch (tk.t) {
        case 'num': return { t: 'n', v: tk.v };
        case 'str': if (tk.open) throw new ParseError('Tırnak işareti kapatılmamış'); return { t: 's', v: tk.v };
        case 'bool': return { t: 'b', v: tk.v };
        case 'err': return { t: 'e', v: tk.v };
        case 'ref': return { t: 'ref', ref: tk.ref };
        case 'name': return { t: 'name', v: tk.name };
        case 'func': {
          expect('(');
          const args = [];
          if (peek() && peek().t === ')') { next(); return { t: 'fn', name: tk.name, args }; }
          for (;;) {
            const pk = peek();
            if (pk && (pk.t === 'sep' || pk.t === ')')) args.push({ t: 'missing' });
            else args.push(expr(0));
            const sep = next();
            if (!sep) throw new ParseError('Parantez kapatılmamış: ' + tk.name + '(');
            if (sep.t === ')') break;
            if (sep.t !== 'sep') throw new ParseError('Bağımsız değişkenler arasında ayırıcı (; veya ,) eksik');
          }
          return { t: 'fn', name: tk.name, args };
        }
        case '(': {
          const e = expr(0);
          expect(')');
          return { t: 'paren', a: e };
        }
        case '{': {
          const rows = [[]];
          for (;;) {
            const e = expr(0);
            rows[rows.length - 1].push(e);
            const s = next();
            if (!s) throw new ParseError('Dizi kapatılmamış');
            if (s.t === '}') break;
            if (s.t === 'arow') rows.push([]);
            else if (s.t !== 'acol' && s.t !== 'sep') throw new ParseError('Dizi sabiti hatalı');
          }
          return { t: 'arr', rows };
        }
        case 'op':
          if (tk.v === '-' || tk.v === '+') return { t: 'u', op: tk.v, a: expr(50) }; // Excel: -2^2 = 4
          throw new ParseError('Beklenmeyen işleç: ' + tk.v);
        default:
          throw new ParseError('Beklenmeyen karakter: ' + tk.text);
      }
    }

    function expr(minPrec) {
      let left = primary();
      for (;;) {
        const tk = peek();
        if (!tk || tk.t !== 'op') break;
        if (tk.v === '%') { next(); left = { t: 'pct', a: left }; continue; }
        const prec = BIN_PREC[tk.v];
        if (prec === undefined || prec <= minPrec) break;
        next();
        const right = expr(prec);
        left = { t: 'bin', op: tk.v, a: left, b: right };
      }
      return left;
    }

    if (!toks.length) throw new ParseError('Formül boş');
    const ast = expr(0);
    if (p < toks.length) {
      const tk = toks[p];
      if (tk.t === ')') throw new ParseError('Fazladan kapanan parantez var');
      throw new ParseError('Formülde fazladan ifade var: "' + tk.text + '"');
    }
    return ast;
  }

  const astCache = new Map();
  function parseCached(src) {
    let r = astCache.get(src);
    if (!r) {
      try { r = { ast: parse(src) }; } catch (e) { r = { error: e.message || 'Formül hatalı' }; }
      if (astCache.size > 50000) astCache.clear();
      astCache.set(src, r);
    }
    return r;
  }

  /** Formüldeki başvuruları bir fonksiyonla yeniden yazar */
  function rewrite(src, opts) {
    const toks = tokenize(src);
    let out = '';
    for (const tk of toks) {
      if (tk.t === 'ref' && opts.ref) {
        const r = opts.ref(Object.assign({}, tk.ref));
        out += r === undefined ? tk.text : r === null ? '#REF!' : refToText(r);
      } else if (tk.t === 'func' && opts.func) out += opts.func(tk.name);
      else if (tk.t === 'sep' && opts.sep) out += opts.sep;
      else if (tk.t === 'num' && opts.num) out += opts.num(tk);
      else if (tk.t === 'bool' && opts.bool) out += opts.bool(tk.v);
      else out += tk.text;
    }
    return out;
  }

  /** Kopyala-yapıştır/doldurma için göreli başvuruları kaydırır */
  function shiftFormula(src, dr, dc) {
    return rewrite(src, {
      ref(ref) {
        if (ref.kind !== 'cols') {
          if (!ref.ar1) ref.r1 += dr;
          if (!ref.ar2) ref.r2 += dr;
        }
        if (ref.kind !== 'rows') {
          if (!ref.ac1) ref.c1 += dc;
          if (!ref.ac2) ref.c2 += dc;
        }
        if (ref.r1 < 0 || ref.c1 < 0 || ref.r2 < 0 || ref.c2 < 0 || ref.r2 >= U.MAX_ROWS || ref.c2 >= U.MAX_COLS) return null;
        return ref;
      },
    });
  }

  /** Satır/sütun ekleme-silme sonrası başvuruları ayarlar */
  function adjustFormula(src, ownSheet, target, axis, at, n) {
    return rewrite(src, {
      ref(ref) {
        const sh = ref.sheet || ownSheet;
        if (sh !== target) return undefined;
        if ((axis === 'r' && ref.kind === 'cols') || (axis === 'c' && ref.kind === 'rows')) return undefined;
        const k1 = axis === 'r' ? 'r1' : 'c1', k2 = axis === 'r' ? 'r2' : 'c2';
        const a = Math.min(ref[k1], ref[k2]), b = Math.max(ref[k1], ref[k2]);
        let na, nb;
        if (n > 0) {
          na = a >= at ? a + n : a;
          nb = b >= at ? b + n : b;
        } else {
          const cnt = -n, end = at + cnt - 1;
          na = a < at ? a : a > end ? a - cnt : at;
          nb = b < at ? b : b > end ? b - cnt : at - 1;
          if (nb < na) return null;
        }
        if (ref.kind === 'cell' && n < 0 && a >= at && a <= at - n - 1) return null;
        ref[k1] = na; ref[k2] = nb;
        return ref;
      },
    });
  }

  function renameSheetInFormula(src, oldName, newName) {
    return rewrite(src, {
      ref(ref) {
        if (ref.sheet && ref.sheet.toLowerCase() === oldName.toLowerCase()) { ref.sheet = newName; return ref; }
        return undefined;
      },
    });
  }

  function referencedRanges(src) {
    const out = [];
    for (const tk of tokenize(src)) if (tk.t === 'ref') out.push({ ref: tk.ref, s: tk.s, e: tk.e });
    return out;
  }

  PX.F = { tokenize, parse, parseCached, rewrite, shiftFormula, adjustFormula, renameSheetInFormula, referencedRanges, refToText, quoteSheet, hasSemicolon, ParseError };
})();
