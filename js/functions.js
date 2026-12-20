/* Paxcel — fonksiyon kütüphanesi (İngilizce + Türkçe adlar) */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const E = PX.E;
  const { ERR, isErr, RangeVal, MISSING } = E;

  /* ---------- yardımcılar ---------- */
  const isMissing = (x) => x === MISSING || x === undefined;
  function val(x) {
    if (x instanceof RangeVal) return x.get(0, 0);
    if (Array.isArray(x)) return x[0][0];
    if (x === MISSING) return null;
    return x;
  }
  const num = (x) => E.toNum(val(x));
  const str = (x) => E.toStr(val(x));
  function bool(x) {
    const v = val(x);
    if (isErr(v)) throw v;
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    const f = U.foldKey(String(v));
    if (f === 'TRUE' || f === 'DOGRU') return true;
    if (f === 'FALSE' || f === 'YANLIS') return false;
    throw ERR.VALUE('"' + v + '" mantıksal bir değer (DOĞRU/YANLIŞ) değil.');
  }
  const opt = (x, d, f = num) => (isMissing(x) ? d : f(x));
  function matrix(x) {
    if (x instanceof RangeVal) return x.toArray();
    if (Array.isArray(x)) return x;
    if (x === MISSING) return [[null]];
    return [[x]];
  }
  function dims(x) {
    if (x instanceof RangeVal) return [x.rows, x.cols];
    if (Array.isArray(x)) return [x.length, x[0].length];
    return [1, 1];
  }
  function getAt(x, i, j) {
    if (x instanceof RangeVal) return x.get(i, j);
    if (Array.isArray(x)) return x[i] ? x[i][j] : undefined;
    return x;
  }
  /** Sayfa kullanım alanına göre gezilecek satır sınırı */
  function rowLimit(...xs) {
    let lim = 0;
    for (const x of xs) {
      if (x instanceof RangeVal) lim = Math.max(lim, Math.min(x.rows, x.sheet.extent().r - x.r1 + 1));
      else if (Array.isArray(x)) lim = Math.max(lim, x.length);
      else lim = Math.max(lim, 1);
    }
    return Math.max(lim, 0);
  }
  function each(args, cb) {
    for (const a of args) {
      if (a === MISSING) continue;
      if (a instanceof RangeVal) a.forEach((v) => cb(v, true));
      else if (Array.isArray(a)) for (const row of a) for (const v of row) cb(v, true);
      else cb(a, false);
    }
  }
  function nums(args) {
    const out = [];
    each(args, (v, fromRange) => {
      if (isErr(v)) throw v;
      if (fromRange) { if (typeof v === 'number') out.push(v); }
      else if (v !== null) out.push(E.toNum(v));
    });
    return out;
  }
  function roundTo(x, d) {
    const m = Math.pow(10, d);
    const r = Math.round(Math.abs(x) * m * (1 + 2 * Number.EPSILON)) / m;
    return Math.sign(x) * r;
  }
  const lc = (s) => (PX.Fmt.settings.locale === 'tr' ? s.toLocaleLowerCase('tr') : s.toLowerCase());
  const uc = (s) => (PX.Fmt.settings.locale === 'tr' ? s.toLocaleUpperCase('tr') : s.toUpperCase());

  function wildcardRe(pattern) {
    let re = '';
    for (let i = 0; i < pattern.length; i++) {
      const ch = pattern[i];
      if (ch === '~' && i + 1 < pattern.length) { re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); continue; }
      if (ch === '*') re += '.*';
      else if (ch === '?') re += '.';
      else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp('^' + re + '$', 'i');
  }

  function eqMatch(v, x, wild) {
    if (typeof x === 'string') {
      if (typeof v !== 'string') return false;
      if (wild && /[*?~]/.test(x)) return wildcardRe(x).test(v);
      return lc(v) === lc(x);
    }
    if (v === null || v === undefined) return false;
    return typeof v === typeof x && E.compare(v, x) === 0;
  }

  /** EĞERSAY / ETOPLA ölçütü */
  function criteria(c) {
    c = val(c);
    if (isErr(c)) throw c;
    if (typeof c === 'number') return (v) => v === c || (typeof v === 'string' && v.trim() !== '' && Number(v) === c);
    if (typeof c === 'boolean') return (v) => v === c;
    if (c === null) return (v) => v === null || v === '';
    const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(String(c));
    const op = m[1] || '=';
    const rest = m[2];
    let target = rest;
    if (rest !== '') {
      const p = PX.Fmt.parseInput(rest);
      if (typeof p.v === 'number') target = p.v;
      else if (typeof p.v === 'boolean') target = p.v;
    }
    if (rest === '' && op === '=') return (v) => v === null || v === '';
    if (rest === '' && op === '<>') return (v) => v !== null && v !== '';
    if (typeof target === 'number') {
      return (v) => {
        if (typeof v !== 'number') return op === '<>' ? true : false;
        switch (op) {
          case '=': return v === target;
          case '<>': return v !== target;
          case '<': return v < target;
          case '>': return v > target;
          case '<=': return v <= target;
          case '>=': return v >= target;
        }
      };
    }
    if (typeof target === 'boolean') return (v) => (op === '<>' ? v !== target : v === target);
    const re = /[*?~]/.test(target) ? wildcardRe(target) : null;
    const t = lc(target);
    return (v) => {
      if (op === '=' || op === '<>') {
        const s = v === null || v === undefined ? '' : lc(String(v));
        const hit = re ? re.test(s) : s === t;
        if (op === '=') return hit && typeof v === 'string' && v !== '';
        return !hit || typeof v !== 'string';
      }
      if (typeof v !== 'string') return false;
      const s = lc(v);
      switch (op) {
        case '<': return s < t;
        case '>': return s > t;
        case '<=': return s <= t;
        case '>=': return s >= t;
      }
      return false;
    };
  }

  /** Çoklu ölçüt eşleşen satır/sütun indekslerini verir */
  function matchPairs(pairs, shapeRef) {
    const [rows, cols] = dims(shapeRef);
    const lim = rowLimit(...pairs.map((p) => p[0]), shapeRef);
    const tests = pairs.map(([rg, c]) => {
      const [r2, c2] = dims(rg);
      if (r2 !== rows || c2 !== cols) throw ERR.VALUE('Ölçüt aralıkları aynı boyutta olmalı.');
      return [rg, criteria(c)];
    });
    const out = [];
    for (let i = 0; i < Math.min(rows, lim); i++)
      for (let j = 0; j < cols; j++) {
        let ok = true;
        for (const [rg, t] of tests) { if (!t(getAt(rg, i, j))) { ok = false; break; } }
        if (ok) out.push([i, j]);
      }
    return out;
  }

  function vector(x) {
    const m = matrix(x);
    if (m.length === 1) return { vals: m[0], horiz: true };
    return { vals: m.map((r) => r[0]), horiz: false };
  }

  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  function variance(a, sample) {
    if (a.length < (sample ? 2 : 1)) throw ERR.DIV0('Yeterli sayıda değer yok.');
    const m = mean(a);
    return a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - (sample ? 1 : 0));
  }
  function percentile(a, k) {
    if (!a.length) throw ERR.NUM();
    if (k < 0 || k > 1) throw ERR.NUM('Yüzde 0 ile 1 arasında olmalı.');
    a = a.slice().sort((x, y) => x - y);
    const pos = (a.length - 1) * k, lo = Math.floor(pos), hi = Math.ceil(pos);
    return a[lo] + (a[hi] - a[lo]) * (pos - lo);
  }

  const date = (x) => {
    const v = num(x);
    if (v < 0) throw ERR.NUM('Geçersiz tarih.');
    return v;
  };
  function isWeekend(serial) {
    const d = U.serialParts(serial).dow;
    return d === 0 || d === 6;
  }
  function holidaysSet(h) {
    const s = new Set();
    if (!isMissing(h)) each([h], (v) => { if (typeof v === 'number') s.add(Math.floor(v)); });
    return s;
  }
  function addMonths(serial, n) {
    const p = U.serialParts(serial);
    let m = p.m - 1 + n;
    const y = p.y + Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return U.dateToSerial(y, m + 1, Math.min(p.d, last));
  }

  function trFormatCode(code) {
    if (PX.Fmt.settings.locale !== 'tr') return code;
    const hasDateTr = /[gaGA]/.test(code.replace(/"[^"]*"/g, '').replace(/AM\/PM/gi, ''));
    if (hasDateTr) {
      let out = '', q = false;
      for (const ch of code) {
        if (ch === '"') { q = !q; out += ch; continue; }
        if (q) { out += ch; continue; }
        const l = ch.toLowerCase();
        out += { g: 'd', a: 'm', y: 'y', s: 'h', d: 'm', n: 's' }[l] || ch;
      }
      return out;
    }
    if (/[ymdhs]/i.test(code.replace(/"[^"]*"/g, ''))) return code;
    // İngilizce yazılmış kod (#,##0.00 ya da 0.00) olduğu gibi kullanılır
    const bare = code.replace(/"[^"]*"/g, '');
    if (/#,#|0\.0/.test(bare)) return code;
    let out = '', q = false;
    for (const ch of code) {
      if (ch === '"') q = !q;
      out += q ? ch : ch === '.' ? ',' : ch === ',' ? '.' : ch;
    }
    return out;
  }

  function lookupApprox(vals, x, desc) {
    // en büyük <= x (desc=false) ya da en küçük >= x (desc=true)
    let best = -1;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v === null || v === undefined || typeof v !== typeof x) continue;
      const c = E.compare(v, x);
      if (!desc) { if (c <= 0) best = i; else break; }
      else { if (c >= 0) best = i; else break; }
    }
    return best;
  }

  function sortRows(rows, keyFns) {
    const idx = rows.map((r, i) => i);
    idx.sort((a, b) => {
      for (const [get, ord] of keyFns) {
        const x = get(a), y = get(b);
        const xe = x === null || x === undefined || x === '', ye = y === null || y === undefined || y === '';
        if (xe && ye) continue;
        if (xe) return 1;
        if (ye) return -1;
        const c = E.compare(x, y);
        if (c) return c * ord;
      }
      return a - b;
    });
    return idx;
  }

  function finance(rate, nper, pmt, pv, fv, type) {
    if (rate === 0) return pv + pmt * nper + fv;
    const f = Math.pow(1 + rate, nper);
    return pv * f + pmt * (1 + rate * type) * (f - 1) / rate + fv;
  }

  /* ---------- tanımlar ---------- */
  const D = [];
  const def = (name, tr, cat, args, desc, fn, extra) => D.push(Object.assign({ name, tr, cat, args, desc, fn }, extra || {}));

  // ---- Matematik
  def('SUM', 'TOPLA', 'Matematik', 'sayı1; [sayı2]; ...', 'Sayıları toplar.', (a) => nums(a).reduce((s, x) => s + x, 0));
  def('AVERAGE', 'ORTALAMA', 'İstatistik', 'sayı1; [sayı2]; ...', 'Sayıların ortalamasını (aritmetik ortalama) verir.', (a) => {
    const n = nums(a);
    if (!n.length) throw ERR.DIV0('Ortalaması alınacak sayı yok.');
    return mean(n);
  });
  def('MIN', 'MİN', 'İstatistik', 'sayı1; [sayı2]; ...', 'En küçük sayıyı verir.', (a) => { const n = nums(a); return n.length ? Math.min(...n) : 0; });
  def('MAX', 'MAK', 'İstatistik', 'sayı1; [sayı2]; ...', 'En büyük sayıyı verir.', (a) => { const n = nums(a); return n.length ? Math.max(...n) : 0; });
  def('COUNT', 'BAĞ_DEĞ_SAY', 'İstatistik', 'değer1; [değer2]; ...', 'Sayı içeren hücreleri sayar.', (a) => {
    let n = 0;
    each(a, (v, fr) => { if (typeof v === 'number') n++; else if (!fr && v !== null && !isErr(v) && typeof v !== 'boolean') { const p = PX.Fmt.parseInput(String(v)); if (typeof p.v === 'number') n++; } else if (!fr && typeof v === 'boolean') n++; });
    return n;
  }, { alias: 'SAY' });
  def('COUNTA', 'BAĞ_DEĞ_DOLU_SAY', 'İstatistik', 'değer1; [değer2]; ...', 'Boş olmayan hücreleri sayar.', (a) => {
    let n = 0;
    each(a, (v) => { if (v !== null && v !== undefined) n++; });
    return n;
  }, { alias: 'DOLUSAY' });
  def('COUNTBLANK', 'BOŞLUKSAY', 'İstatistik', 'aralık', 'Boş hücreleri sayar.', (a) => {
    const x = a[0];
    const [r, c] = dims(x);
    let filled = 0;
    each([x], (v) => { if (v !== null && v !== '') filled++; });
    return r * c - filled;
  });
  def('PRODUCT', 'ÇARPIM', 'Matematik', 'sayı1; [sayı2]; ...', 'Sayıları çarpar.', (a) => { const n = nums(a); return n.length ? n.reduce((s, x) => s * x, 1) : 0; });
  def('ROUND', 'YUVARLA', 'Matematik', 'sayı; basamak', 'Sayıyı belirtilen basamağa yuvarlar.', (a) => roundTo(num(a[0]), Math.trunc(opt(a[1], 0))));
  def('ROUNDUP', 'YUKARIYUVARLA', 'Matematik', 'sayı; basamak', 'Sayıyı sıfırdan uzağa yuvarlar.', (a) => {
    const x = num(a[0]), m = Math.pow(10, Math.trunc(opt(a[1], 0)));
    return Math.sign(x) * Math.ceil(roundTo(Math.abs(x) * m, 9)) / m;
  });
  def('ROUNDDOWN', 'AŞAĞIYUVARLA', 'Matematik', 'sayı; basamak', 'Sayıyı sıfıra doğru yuvarlar.', (a) => {
    const x = num(a[0]), m = Math.pow(10, Math.trunc(opt(a[1], 0)));
    return Math.sign(x) * Math.floor(roundTo(Math.abs(x) * m, 9)) / m;
  });
  def('MROUND', 'KYUVARLA', 'Matematik', 'sayı; katsayı', 'Sayıyı istenen katsayının en yakın katına yuvarlar.', (a) => {
    const x = num(a[0]), m = num(a[1]);
    if (m === 0) return 0;
    if (Math.sign(x) * Math.sign(m) < 0) throw ERR.NUM();
    return roundTo(Math.round(x / m) * m, 10);
  });
  def('INT', 'TAMSAYI', 'Matematik', 'sayı', 'Sayıyı aşağı doğru en yakın tam sayıya yuvarlar.', (a) => Math.floor(num(a[0])));
  def('TRUNC', 'NSAT', 'Matematik', 'sayı; [basamak]', 'Sayının ondalık kısmını keser.', (a) => { const m = Math.pow(10, opt(a[1], 0)); return Math.trunc(num(a[0]) * m) / m; });
  def('ABS', 'MUTLAK', 'Matematik', 'sayı', 'Sayının mutlak değerini verir.', (a) => Math.abs(num(a[0])));
  def('SQRT', 'KAREKÖK', 'Matematik', 'sayı', 'Karekök hesaplar.', (a) => { const x = num(a[0]); if (x < 0) throw ERR.NUM('Negatif sayının karekökü alınamaz.'); return Math.sqrt(x); });
  def('POWER', 'KUVVET', 'Matematik', 'sayı; üs', 'Sayının kuvvetini alır.', (a) => Math.pow(num(a[0]), num(a[1])));
  def('MOD', 'MOD', 'Matematik', 'sayı; bölen', 'Bölümden kalanı verir.', (a) => {
    const x = num(a[0]), d = num(a[1]);
    if (d === 0) throw ERR.DIV0('Bölen 0 olamaz.');
    return x - d * Math.floor(x / d);
  });
  def('QUOTIENT', 'BÖLÜM', 'Matematik', 'pay; payda', 'Bölümün tam sayı kısmını verir.', (a) => { const d = num(a[1]); if (!d) throw ERR.DIV0(); return Math.trunc(num(a[0]) / d); });
  def('EXP', 'ÜS', 'Matematik', 'sayı', 'e sayısının kuvvetini verir.', (a) => Math.exp(num(a[0])));
  def('LN', 'LN', 'Matematik', 'sayı', 'Doğal logaritma.', (a) => { const x = num(a[0]); if (x <= 0) throw ERR.NUM(); return Math.log(x); });
  def('LOG', 'LOG', 'Matematik', 'sayı; [taban]', 'Logaritma (varsayılan taban 10).', (a) => { const x = num(a[0]), b = opt(a[1], 10); if (x <= 0 || b <= 0) throw ERR.NUM(); return Math.log(x) / Math.log(b); });
  def('LOG10', 'LOG10', 'Matematik', 'sayı', '10 tabanında logaritma.', (a) => { const x = num(a[0]); if (x <= 0) throw ERR.NUM(); return Math.log10(x); });
  def('PI', 'Pİ', 'Matematik', '', 'π sayısını verir.', () => Math.PI);
  def('RAND', 'S_SAYI_ÜRET', 'Matematik', '', '0 ile 1 arasında rastgele sayı üretir.', () => Math.random(), { volatile: true, alias: 'RASTGELE' });
  def('RANDBETWEEN', 'RASTGELEARADA', 'Matematik', 'alt; üst', 'İki sayı arasında rastgele tam sayı üretir.', (a) => {
    const lo = Math.ceil(num(a[0])), hi = Math.floor(num(a[1]));
    if (lo > hi) throw ERR.NUM();
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }, { volatile: true });
  def('CEILING', 'TAVANAYUVARLA', 'Matematik', 'sayı; [katsayı]', 'Sayıyı katsayının bir üst katına yuvarlar.', (a) => { const x = num(a[0]), m = opt(a[1], 1); return m === 0 ? 0 : roundTo(Math.ceil(x / m) * m, 10); }, { alias: 'CEILING.MATH,TAVANAYUVARLA.MATEMATİK' });
  def('FLOOR', 'TABANAYUVARLA', 'Matematik', 'sayı; [katsayı]', 'Sayıyı katsayının bir alt katına yuvarlar.', (a) => { const x = num(a[0]), m = opt(a[1], 1); return m === 0 ? 0 : roundTo(Math.floor(x / m) * m, 10); }, { alias: 'FLOOR.MATH,TABANAYUVARLA.MATEMATİK' });
  def('SIGN', 'İŞARET', 'Matematik', 'sayı', 'Sayının işaretini verir (1, 0, -1).', (a) => Math.sign(num(a[0])));
  def('EVEN', 'ÇİFT', 'Matematik', 'sayı', 'En yakın çift sayıya yukarı yuvarlar.', (a) => { const x = num(a[0]); const r = Math.ceil(Math.abs(x) / 2) * 2; return Math.sign(x) * r || 0; });
  def('ODD', 'TEK', 'Matematik', 'sayı', 'En yakın tek sayıya yukarı yuvarlar.', (a) => { const x = num(a[0]); let r = Math.ceil(Math.abs(x)); if (r % 2 === 0) r++; return x < 0 ? -r : r; });
  def('FACT', 'ÇARPINIM', 'Matematik', 'sayı', 'Faktöriyel hesaplar.', (a) => { let n = Math.floor(num(a[0])); if (n < 0) throw ERR.NUM(); let r = 1; while (n > 1) r *= n--; return r; });
  const gcd2 = (x, y) => { while (y) [x, y] = [y, x % y]; return x; };
  def('GCD', 'OBEB', 'Matematik', 'sayı1; [sayı2]; ...', 'En büyük ortak bölen.', (a) => nums(a).map(Math.floor).reduce(gcd2));
  def('LCM', 'OKEK', 'Matematik', 'sayı1; [sayı2]; ...', 'En küçük ortak kat.', (a) => nums(a).map(Math.floor).reduce((x, y) => (x * y) / gcd2(x, y)));
  def('SIN', 'SİN', 'Matematik', 'açı (radyan)', 'Sinüs.', (a) => Math.sin(num(a[0])));
  def('COS', 'COS', 'Matematik', 'açı (radyan)', 'Kosinüs.', (a) => Math.cos(num(a[0])));
  def('TAN', 'TAN', 'Matematik', 'açı (radyan)', 'Tanjant.', (a) => Math.tan(num(a[0])));
  def('DEGREES', 'DERECE', 'Matematik', 'radyan', 'Radyanı dereceye çevirir.', (a) => (num(a[0]) * 180) / Math.PI);
  def('RADIANS', 'RADYAN', 'Matematik', 'derece', 'Dereceyi radyana çevirir.', (a) => (num(a[0]) * Math.PI) / 180);
  def('SUMPRODUCT', 'TOPLA.ÇARPIM', 'Matematik', 'dizi1; [dizi2]; ...', 'Dizilerin karşılıklı elemanlarını çarpıp toplar.', (a) => {
    const ms = a.map(matrix);
    const r = ms[0].length, c = ms[0][0].length;
    for (const m of ms) if (m.length !== r || m[0].length !== c) throw ERR.VALUE('Diziler aynı boyutta olmalı.');
    let s = 0;
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) {
      let p = 1;
      for (const m of ms) {
        const v = m[i][j];
        if (isErr(v)) throw v;
        p *= typeof v === 'number' ? v : typeof v === 'boolean' ? +v : 0;
      }
      s += p;
    }
    return s;
  });
  def('SUMIF', 'ETOPLA', 'Koşullu', 'aralık; ölçüt; [toplam_aralığı]', 'Ölçüte uyan hücreleri toplar. Ör: ETOPLA(A:A;"Elma";B:B)', (a) => {
    const target = isMissing(a[2]) ? a[0] : a[2];
    let s = 0;
    for (const [i, j] of matchPairs([[a[0], a[1]]], a[0])) { const v = getAt(target, i, j); if (typeof v === 'number') s += v; }
    return s;
  });
  def('SUMIFS', 'ÇOKETOPLA', 'Koşullu', 'toplam_aralığı; ölçüt_aralığı1; ölçüt1; ...', 'Birden çok ölçüte uyan hücreleri toplar.', (a) => {
    const pairs = [];
    for (let i = 1; i < a.length; i += 2) pairs.push([a[i], a[i + 1]]);
    let s = 0;
    for (const [i, j] of matchPairs(pairs, a[0])) { const v = getAt(a[0], i, j); if (typeof v === 'number') s += v; }
    return s;
  }, { min: 3 });
  def('COUNTIF', 'EĞERSAY', 'Koşullu', 'aralık; ölçüt', 'Ölçüte uyan hücreleri sayar. Ör: EĞERSAY(A:A;">10")', (a) => matchPairs([[a[0], a[1]]], a[0]).length);
  def('COUNTIFS', 'ÇOKEĞERSAY', 'Koşullu', 'ölçüt_aralığı1; ölçüt1; ...', 'Birden çok ölçüte uyan hücreleri sayar.', (a) => {
    const pairs = [];
    for (let i = 0; i < a.length; i += 2) pairs.push([a[i], a[i + 1]]);
    return matchPairs(pairs, a[0]).length;
  }, { min: 2 });
  const avgIfs = (sumRg, pairs) => {
    const vals = [];
    for (const [i, j] of matchPairs(pairs, sumRg)) { const v = getAt(sumRg, i, j); if (typeof v === 'number') vals.push(v); }
    if (!vals.length) throw ERR.DIV0('Ölçüte uyan sayı yok.');
    return mean(vals);
  };
  def('AVERAGEIF', 'EĞERORTALAMA', 'Koşullu', 'aralık; ölçüt; [ortalama_aralığı]', 'Ölçüte uyan hücrelerin ortalaması.', (a) => avgIfs(isMissing(a[2]) ? a[0] : a[2], [[a[0], a[1]]]));
  def('AVERAGEIFS', 'ÇOKEĞERORTALAMA', 'Koşullu', 'ortalama_aralığı; ölçüt_aralığı1; ölçüt1; ...', 'Birden çok ölçüte uyan hücrelerin ortalaması.', (a) => {
    const pairs = [];
    for (let i = 1; i < a.length; i += 2) pairs.push([a[i], a[i + 1]]);
    return avgIfs(a[0], pairs);
  });
  const extIfs = (fn) => (a) => {
    const pairs = [];
    for (let i = 1; i < a.length; i += 2) pairs.push([a[i], a[i + 1]]);
    const vals = [];
    for (const [i, j] of matchPairs(pairs, a[0])) { const v = getAt(a[0], i, j); if (typeof v === 'number') vals.push(v); }
    return vals.length ? fn(...vals) : 0;
  };
  def('MAXIFS', 'ÇOKEĞERMAK', 'Koşullu', 'mak_aralığı; ölçüt_aralığı1; ölçüt1; ...', 'Ölçütlere uyan en büyük değer.', extIfs(Math.max));
  def('MINIFS', 'ÇOKEĞERMİN', 'Koşullu', 'min_aralığı; ölçüt_aralığı1; ölçüt1; ...', 'Ölçütlere uyan en küçük değer.', extIfs(Math.min));
  def('SUBTOTAL', 'ALTTOPLAM', 'Matematik', 'işlev_no; aralık1; ...', 'Filtrelenmiş (gizli) satırları yok sayarak ara toplam alır. 9=Toplam, 1=Ortalama, 2=Say...', (a) => {
    const code = num(a[0]) % 100;
    const vals = [];
    let counta = 0;
    for (const x of a.slice(1)) {
      if (x instanceof RangeVal) {
        const lim = Math.min(x.r2, x.sheet.extent().r);
        for (let r = x.r1; r <= lim; r++) {
          if (x.sheet.isRowHidden(r)) continue;
          for (let c = x.c1; c <= x.c2; c++) {
            const cell = x.sheet.cells.get(U.key(r, c));
            if (cell && cell.f && /SUBTOTAL|ALTTOPLAM/i.test(cell.f)) continue;
            const v = E.getValue(x.sheet, r, c);
            if (isErr(v)) throw v;
            if (v !== null) counta++;
            if (typeof v === 'number') vals.push(v);
          }
        }
      } else { const n = nums([x]); vals.push(...n); counta += n.length; }
    }
    switch (code) {
      case 1: if (!vals.length) throw ERR.DIV0(); return mean(vals);
      case 2: return vals.length;
      case 3: return counta;
      case 4: return vals.length ? Math.max(...vals) : 0;
      case 5: return vals.length ? Math.min(...vals) : 0;
      case 6: return vals.reduce((s, x) => s * x, 1);
      case 7: return Math.sqrt(variance(vals, true));
      case 8: return Math.sqrt(variance(vals, false));
      case 9: return vals.reduce((s, x) => s + x, 0);
      case 10: return variance(vals, true);
      case 11: return variance(vals, false);
    }
    throw ERR.VALUE('Geçersiz işlev numarası.');
  });

  // ---- İstatistik
  def('MEDIAN', 'ORTANCA', 'İstatistik', 'sayı1; [sayı2]; ...', 'Ortanca (medyan) değeri verir.', (a) => percentile(nums(a), 0.5));
  def('MODE', 'ENÇOK_OLAN', 'İstatistik', 'sayı1; [sayı2]; ...', 'En sık tekrarlanan sayıyı verir.', (a) => {
    const n = nums(a), cnt = new Map();
    let best = null, bc = 1;
    for (const x of n) { const c = (cnt.get(x) || 0) + 1; cnt.set(x, c); if (c > bc) { bc = c; best = x; } }
    if (best === null) throw ERR.NA('Tekrarlanan değer yok.');
    return best;
  }, { alias: 'MODE.SNGL,ENÇOK_OLAN.TEK' });
  def('STDEV', 'STDSAPMA', 'İstatistik', 'sayı1; [sayı2]; ...', 'Örnek standart sapma.', (a) => Math.sqrt(variance(nums(a), true)), { alias: 'STDEV.S,STDSAPMA.S' });
  def('STDEV.P', 'STDSAPMAS', 'İstatistik', 'sayı1; [sayı2]; ...', 'Popülasyon standart sapması.', (a) => Math.sqrt(variance(nums(a), false)), { alias: 'STDEVP,STDSAPMA.P' });
  def('VAR', 'VAR', 'İstatistik', 'sayı1; [sayı2]; ...', 'Örnek varyans.', (a) => variance(nums(a), true), { alias: 'VAR.S' });
  def('VAR.P', 'VARS', 'İstatistik', 'sayı1; [sayı2]; ...', 'Popülasyon varyansı.', (a) => variance(nums(a), false), { alias: 'VARP' });
  def('LARGE', 'BÜYÜK', 'İstatistik', 'dizi; k', 'k. en büyük değeri verir.', (a) => {
    const n = nums([a[0]]).sort((x, y) => y - x), k = Math.ceil(num(a[1]));
    if (k < 1 || k > n.length) throw ERR.NUM('k değeri sayı adedini aşıyor.');
    return n[k - 1];
  });
  def('SMALL', 'KÜÇÜK', 'İstatistik', 'dizi; k', 'k. en küçük değeri verir.', (a) => {
    const n = nums([a[0]]).sort((x, y) => x - y), k = Math.ceil(num(a[1]));
    if (k < 1 || k > n.length) throw ERR.NUM('k değeri sayı adedini aşıyor.');
    return n[k - 1];
  });
  def('RANK', 'RANK', 'İstatistik', 'sayı; liste; [sıra]', 'Sayının listedeki sırasını verir (0=büyükten küçüğe).', (a) => {
    const x = num(a[0]), n = nums([a[1]]), asc = opt(a[2], 0) !== 0;
    if (!n.includes(x)) throw ERR.NA('Sayı listede yok.');
    return 1 + n.filter((v) => (asc ? v < x : v > x)).length;
  }, { alias: 'RANK.EQ,RANK.EŞİT' });
  def('PERCENTILE', 'YÜZDEBİRLİK', 'İstatistik', 'dizi; k', 'k. yüzdebirlik değeri (k: 0-1).', (a) => percentile(nums([a[0]]), num(a[1])), { alias: 'PERCENTILE.INC,YÜZDEBİRLİK.DHL' });
  def('QUARTILE', 'DÖRTTEBİRLİK', 'İstatistik', 'dizi; çeyrek', 'Çeyrek değeri (0-4).', (a) => percentile(nums([a[0]]), num(a[1]) / 4), { alias: 'QUARTILE.INC,DÖRTTEBİRLİK.DHL' });
  def('CORREL', 'KORELASYON', 'İstatistik', 'dizi1; dizi2', 'İki veri kümesinin korelasyon katsayısı.', (a) => {
    const x = matrix(a[0]).flat(), y = matrix(a[1]).flat();
    const px = [], py = [];
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (typeof x[i] === 'number' && typeof y[i] === 'number') { px.push(x[i]); py.push(y[i]); }
    if (px.length < 2) throw ERR.DIV0();
    const mx = mean(px), my = mean(py);
    let s = 0, sx = 0, sy = 0;
    for (let i = 0; i < px.length; i++) { s += (px[i] - mx) * (py[i] - my); sx += (px[i] - mx) ** 2; sy += (py[i] - my) ** 2; }
    return s / Math.sqrt(sx * sy);
  });

  // ---- Mantıksal
  def('IF', 'EĞER', 'Mantıksal', 'koşul; [doğruysa]; [yanlışsa]', 'Koşul doğruysa bir değer, yanlışsa başka bir değer verir.', (args, ctx, ev) => {
    const c = ev.operand(ev.evalNode(args[0] || { t: 'missing' }, ctx));
    if (Array.isArray(c)) {
      const t = args[1] ? ev.operand(ev.evalNode(args[1], ctx)) : true;
      const f = args[2] ? ev.operand(ev.evalNode(args[2], ctx)) : false;
      return c.map((row, i) => row.map((v, j) => {
        if (isErr(v)) return v;
        const pickv = (x) => (Array.isArray(x) ? (x[i] || x[0])[j] ?? (x[i] || x[0])[0] : x);
        return bool(v) ? pickv(t) : pickv(f);
      }));
    }
    if (isErr(c)) return c;
    const b = bool(c);
    if (b) return args.length > 1 ? orZero(ev.evalNode(args[1], ctx)) : true;
    return args.length > 2 ? orZero(ev.evalNode(args[2], ctx)) : false;
  }, { lazy: true });
  const orZero = (v) => (v === MISSING ? 0 : v);
  def('IFS', 'ÇOKEĞER', 'Mantıksal', 'koşul1; değer1; [koşul2; değer2]; ...', 'Sırayla koşulları dener, ilk doğru koşulun değerini verir.', (args, ctx, ev) => {
    for (let i = 0; i + 1 < args.length; i += 2) {
      const c = val(ev.evalNode(args[i], ctx));
      if (isErr(c)) return c;
      if (bool(c)) return orZero(ev.evalNode(args[i + 1], ctx));
    }
    return ERR.NA('Hiçbir koşul doğru değil. Son koşul olarak DOĞRU yazıp varsayılan değer verebilirsiniz.');
  }, { lazy: true });
  def('IFERROR', 'EĞERHATA', 'Mantıksal', 'değer; hatalıysa_değer', 'Formül hata verirse belirtilen değeri gösterir.', (args, ctx, ev) => {
    const v = ev.evalNode(args[0], ctx);
    const o = ev.operand(v);
    if (Array.isArray(o)) {
      const alt = ev.operand(ev.evalNode(args[1] || { t: 'missing' }, ctx));
      return o.map((row) => row.map((x) => (isErr(x) ? (alt === MISSING ? 0 : Array.isArray(alt) ? alt[0][0] : alt) : x)));
    }
    if (isErr(o)) return args[1] ? orZero(ev.evalNode(args[1], ctx)) : 0;
    return v;
  }, { lazy: true });
  def('IFNA', 'EĞERYOKSA', 'Mantıksal', 'değer; yoksa_değer', '#N/A (bulunamadı) hatası yerine başka değer gösterir.', (args, ctx, ev) => {
    const v = ev.evalNode(args[0], ctx);
    const o = val(v);
    if (isErr(o) && o.e === '#N/A') return args[1] ? orZero(ev.evalNode(args[1], ctx)) : 0;
    return v;
  }, { lazy: true });
  def('AND', 'VE', 'Mantıksal', 'mantıksal1; [mantıksal2]; ...', 'Tüm koşullar doğruysa DOĞRU verir.', (a) => {
    let r = true, any = false;
    each(a, (v, fr) => { if (isErr(v)) throw v; if (fr && (v === null || typeof v === 'string')) return; any = true; if (!bool(v)) r = false; });
    if (!any) throw ERR.VALUE();
    return r;
  });
  def('OR', 'YADA', 'Mantıksal', 'mantıksal1; [mantıksal2]; ...', 'Koşullardan biri doğruysa DOĞRU verir.', (a) => {
    let r = false, any = false;
    each(a, (v, fr) => { if (isErr(v)) throw v; if (fr && (v === null || typeof v === 'string')) return; any = true; if (bool(v)) r = true; });
    if (!any) throw ERR.VALUE();
    return r;
  });
  def('XOR', 'ÖZELVEYA', 'Mantıksal', 'mantıksal1; [mantıksal2]; ...', 'Tek sayıda koşul doğruysa DOĞRU verir.', (a) => {
    let n = 0;
    each(a, (v, fr) => { if (isErr(v)) throw v; if (fr && (v === null || typeof v === 'string')) return; if (bool(v)) n++; });
    return n % 2 === 1;
  });
  def('NOT', 'DEĞİL', 'Mantıksal', 'mantıksal', 'Mantıksal değeri tersine çevirir.', (a) => !bool(a[0]));
  def('TRUE', 'DOĞRU', 'Mantıksal', '', 'DOĞRU değerini verir.', () => true);
  def('FALSE', 'YANLIŞ', 'Mantıksal', '', 'YANLIŞ değerini verir.', () => false);
  def('SWITCH', 'İLKEŞLEŞEN', 'Mantıksal', 'ifade; değer1; sonuç1; ...; [varsayılan]', 'İfadeyi değerlerle karşılaştırır, eşleşenin sonucunu verir.', (args, ctx, ev) => {
    const x = val(ev.evalNode(args[0], ctx));
    if (isErr(x)) return x;
    let i = 1;
    for (; i + 1 < args.length; i += 2) {
      const v = val(ev.evalNode(args[i], ctx));
      if (E.compare(x, v) === 0) return orZero(ev.evalNode(args[i + 1], ctx));
    }
    if (i < args.length) return orZero(ev.evalNode(args[i], ctx));
    return ERR.NA('Eşleşen değer yok.');
  }, { lazy: true, alias: 'İLK_EŞLEŞEN' });
  def('CHOOSE', 'ELEMAN', 'Arama', 'sıra_no; değer1; [değer2]; ...', 'Sıra numarasına göre listeden değer seçer.', (args, ctx, ev) => {
    const i = Math.floor(E.toNum(val(ev.evalNode(args[0], ctx))));
    if (i < 1 || i >= args.length) return ERR.VALUE('Sıra numarası liste dışında.');
    return ev.evalNode(args[i], ctx);
  }, { lazy: true, alias: 'SEÇ' });

  // ---- Bilgi
  const isfn = (name, tr, desc, test) => def(name, tr, 'Bilgi', 'değer', desc, (a) => test(val(a[0]), a[0]));
  isfn('ISBLANK', 'EBOŞSA', 'Hücre boşsa DOĞRU verir.', (v) => v === null || v === undefined);
  isfn('ISNUMBER', 'ESAYIYSA', 'Değer sayıysa DOĞRU verir.', (v) => typeof v === 'number');
  isfn('ISTEXT', 'EMETİNSE', 'Değer metinse DOĞRU verir.', (v) => typeof v === 'string');
  isfn('ISNONTEXT', 'EMETİNDEĞİLSE', 'Değer metin değilse DOĞRU verir.', (v) => typeof v !== 'string');
  isfn('ISLOGICAL', 'EMANTIKSALSA', 'Değer mantıksalsa DOĞRU verir.', (v) => typeof v === 'boolean');
  isfn('ISERROR', 'EHATALIYSA', 'Değer herhangi bir hataysa DOĞRU verir.', (v) => isErr(v));
  isfn('ISERR', 'EHATA', '#N/A dışında bir hataysa DOĞRU verir.', (v) => isErr(v) && v.e !== '#N/A');
  isfn('ISNA', 'EYOKSA', 'Değer #N/A ise DOĞRU verir.', (v) => isErr(v) && v.e === '#N/A');
  isfn('ISEVEN', 'ÇİFTMİ', 'Sayı çiftse DOĞRU verir.', (v) => Math.floor(E.toNum(v)) % 2 === 0);
  isfn('ISODD', 'TEKMİ', 'Sayı tekse DOĞRU verir.', (v) => Math.abs(Math.floor(E.toNum(v))) % 2 === 1);
  def('ISFORMULA', 'EFORMÜLSE', 'Bilgi', 'başvuru', 'Hücre formül içeriyorsa DOĞRU verir.', (a) => {
    const x = a[0];
    if (!(x instanceof RangeVal)) throw ERR.VALUE();
    const c = x.sheet.cells.get(U.key(x.r1, x.c1));
    return !!(c && c.f !== undefined);
  });
  def('NA', 'YOKSAY', 'Bilgi', '', '#N/A hatası üretir.', () => ERR.NA());
  def('N', 'N', 'Bilgi', 'değer', 'Değeri sayıya çevirir.', (a) => { const v = val(a[0]); return typeof v === 'number' ? v : typeof v === 'boolean' ? +v : 0; });

  // ---- Metin
  def('CONCATENATE', 'BİRLEŞTİR', 'Metin', 'metin1; [metin2]; ...', 'Metinleri birleştirir.', (a) => a.map(str).join(''));
  def('CONCAT', 'ARALIKBİRLEŞTİR', 'Metin', 'metin1; [metin2]; ...', 'Metinleri ve aralıkları birleştirir.', (a) => {
    let s = '';
    each(a, (v) => { s += E.toStr(v); });
    return s;
  });
  def('TEXTJOIN', 'METİNBİRLEŞTİR', 'Metin', 'ayırıcı; boşları_yoksay; metin1; ...', 'Metinleri bir ayırıcıyla birleştirir.', (a) => {
    const sep = str(a[0]), ign = bool(a[1]);
    const parts = [];
    each(a.slice(2), (v) => { const s = E.toStr(v); if (!(ign && s === '')) parts.push(s); });
    return parts.join(sep);
  });
  def('LEFT', 'SOLDAN', 'Metin', 'metin; [karakter_sayısı]', 'Metnin başından karakter alır.', (a) => str(a[0]).slice(0, Math.max(0, opt(a[1], 1))));
  def('RIGHT', 'SAĞDAN', 'Metin', 'metin; [karakter_sayısı]', 'Metnin sonundan karakter alır.', (a) => { const s = str(a[0]), n = opt(a[1], 1); return n <= 0 ? '' : s.slice(-n); });
  def('MID', 'PARÇAAL', 'Metin', 'metin; başlangıç; karakter_sayısı', 'Metnin ortasından parça alır.', (a) => { const st = num(a[1]); if (st < 1) throw ERR.VALUE(); return str(a[0]).substr(st - 1, Math.max(0, num(a[2]))); });
  def('LEN', 'UZUNLUK', 'Metin', 'metin', 'Metnin karakter sayısını verir.', (a) => str(a[0]).length);
  def('UPPER', 'BÜYÜKHARF', 'Metin', 'metin', 'Metni büyük harfe çevirir (Türkçe İ/I doğru).', (a) => uc(str(a[0])));
  def('LOWER', 'KÜÇÜKHARF', 'Metin', 'metin', 'Metni küçük harfe çevirir (Türkçe ı/i doğru).', (a) => lc(str(a[0])));
  def('PROPER', 'YAZIM.DÜZENİ', 'Metin', 'metin', 'Her kelimenin ilk harfini büyük yapar.', (a) => lc(str(a[0])).replace(/(^|[^\p{L}])(\p{L})/gu, (m, p, ch) => p + uc(ch)));
  def('TRIM', 'KIRP', 'Metin', 'metin', 'Fazla boşlukları temizler.', (a) => str(a[0]).replace(/[ \u00a0]+/g, ' ').trim());
  def('CLEAN', 'TEMİZ', 'Metin', 'metin', 'Yazdırılamayan karakterleri siler.', (a) => str(a[0]).replace(/[\x00-\x1f]/g, ''));
  def('SUBSTITUTE', 'YERİNEKOY', 'Metin', 'metin; eski; yeni; [kaçıncı]', 'Metindeki bir parçayı yenisiyle değiştirir.', (a) => {
    const s = str(a[0]), o = str(a[1]), n = str(a[2]);
    if (!o) return s;
    if (isMissing(a[3])) return s.split(o).join(n);
    const k = num(a[3]);
    let idx = -1;
    for (let i = 0; i < k; i++) { idx = s.indexOf(o, idx + 1); if (idx < 0) return s; }
    return s.slice(0, idx) + n + s.slice(idx + o.length);
  });
  def('REPLACE', 'DEĞİŞTİR', 'Metin', 'eski_metin; başlangıç; karakter_sayısı; yeni_metin', 'Belirli konumdaki karakterleri değiştirir.', (a) => { const s = str(a[0]), st = num(a[1]) - 1; return s.slice(0, st) + str(a[3]) + s.slice(st + num(a[2])); });
  def('FIND', 'BUL', 'Metin', 'aranan; metin; [başlangıç]', 'Metin içinde arar (büyük/küçük harf duyarlı), konumunu verir.', (a) => {
    const i = str(a[1]).indexOf(str(a[0]), opt(a[2], 1) - 1);
    if (i < 0) throw ERR.VALUE('Aranan metin bulunamadı.');
    return i + 1;
  });
  def('SEARCH', 'MBUL', 'Metin', 'aranan; metin; [başlangıç]', 'Metin içinde arar (harf duyarsız, * ? kullanılabilir).', (a) => {
    const f = str(a[0]), s = str(a[1]), st = opt(a[2], 1) - 1;
    if (/[*?]/.test(f)) {
      const re = new RegExp(wildcardRe(f).source.slice(1, -1), 'i');
      const m = re.exec(s.slice(st));
      if (!m) throw ERR.VALUE('Aranan metin bulunamadı.');
      return st + m.index + 1;
    }
    const i = lc(s).indexOf(lc(f), st);
    if (i < 0) throw ERR.VALUE('Aranan metin bulunamadı.');
    return i + 1;
  });
  def('TEXT', 'METNEÇEVİR', 'Metin', 'değer; biçim', 'Sayıyı biçimli metne çevirir. Ör: METNEÇEVİR(A1;"dd.mm.yyyy")', (a) => {
    const v = val(a[0]);
    if (isErr(v)) throw v;
    let x = v;
    if (typeof v === 'string') { const p = PX.Fmt.parseInput(v); if (typeof p.v === 'number') x = p.v; }
    return PX.Fmt.format(x, trFormatCode(str(a[1]))).text;
  }, { alias: 'METİN' });
  def('VALUE', 'SAYIYAÇEVİR', 'Metin', 'metin', 'Sayı gibi görünen metni sayıya çevirir.', (a) => {
    const v = val(a[0]);
    if (typeof v === 'number') return v;
    const p = PX.Fmt.parseInput(E.toStr(v));
    if (typeof p.v !== 'number') throw ERR.VALUE('"' + v + '" sayıya çevrilemiyor.');
    return p.v;
  }, { alias: 'DEĞER' });
  def('FIXED', 'SAYIDÜZENLE', 'Metin', 'sayı; [ondalık]; [binlik_yok]', 'Sayıyı ondalık basamaklı metne çevirir.', (a) => {
    const d = opt(a[1], 2);
    const code = (bool(isMissing(a[2]) ? false : a[2]) ? '0' : '#,##0') + (d > 0 ? '.' + '0'.repeat(d) : '');
    return PX.Fmt.format(roundTo(num(a[0]), d), code).text;
  });
  def('REPT', 'YİNELE', 'Metin', 'metin; sayı', 'Metni belirtilen sayıda tekrarlar.', (a) => str(a[0]).repeat(Math.max(0, Math.floor(num(a[1])))));
  def('CHAR', 'DAMGA', 'Metin', 'sayı', 'Kod numarasına karşılık gelen karakteri verir.', (a) => String.fromCharCode(num(a[0])));
  def('CODE', 'KOD', 'Metin', 'metin', 'İlk karakterin kod numarasını verir.', (a) => { const s = str(a[0]); if (!s) throw ERR.VALUE(); return s.charCodeAt(0); });
  def('EXACT', 'ÖZDEŞ', 'Metin', 'metin1; metin2', 'İki metin birebir aynıysa DOĞRU verir.', (a) => str(a[0]) === str(a[1]));
  def('TEXTBEFORE', 'ÖNCEKİMETİN', 'Metin', 'metin; ayırıcı; [kaçıncı]', 'Ayırıcıdan önceki metni verir.', (a) => {
    const s = str(a[0]), d = str(a[1]), n = opt(a[2], 1);
    const parts = s.split(d);
    if (parts.length < 2) throw ERR.NA('Ayırıcı bulunamadı.');
    return n > 0 ? parts.slice(0, n).join(d) : parts.slice(0, parts.length + n).join(d);
  });
  def('TEXTAFTER', 'SONRAKİMETİN', 'Metin', 'metin; ayırıcı; [kaçıncı]', 'Ayırıcıdan sonraki metni verir.', (a) => {
    const s = str(a[0]), d = str(a[1]), n = opt(a[2], 1);
    const parts = s.split(d);
    if (parts.length < 2) throw ERR.NA('Ayırıcı bulunamadı.');
    return n > 0 ? parts.slice(n).join(d) : parts.slice(parts.length + n).join(d);
  });
  def('TEXTSPLIT', 'METİNBÖL', 'Metin', 'metin; sütun_ayırıcı; [satır_ayırıcı]', 'Metni ayırıcıya göre hücrelere böler.', (a) => {
    const s = str(a[0]), cd = str(a[1]), rd = isMissing(a[2]) ? null : str(a[2]);
    const rows = rd ? s.split(rd) : [s];
    const m = rows.map((r) => (cd ? r.split(cd) : [r]));
    const w = Math.max(...m.map((r) => r.length));
    return m.map((r) => { while (r.length < w) r.push(ERR.NA()); return r; });
  });

  // ---- Tarih ve saat
  def('TODAY', 'BUGÜN', 'Tarih', '', 'Bugünün tarihini verir.', () => U.todaySerial(), { volatile: true });
  def('NOW', 'ŞİMDİ', 'Tarih', '', 'Şu anki tarih ve saati verir.', () => U.nowSerial(), { volatile: true });
  def('DATE', 'TARİH', 'Tarih', 'yıl; ay; gün', 'Yıl, ay ve günden tarih oluşturur.', (a) => {
    let y = Math.floor(num(a[0]));
    if (y < 1900) y += 1900;
    const d = new Date(Date.UTC(y, Math.floor(num(a[1])) - 1, Math.floor(num(a[2]))));
    return U.dateToSerial(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  });
  def('TIME', 'ZAMAN', 'Tarih', 'saat; dakika; saniye', 'Saat değeri oluşturur.', (a) => ((num(a[0]) * 3600 + num(a[1]) * 60 + num(a[2])) / 86400) % 1);
  def('YEAR', 'YIL', 'Tarih', 'tarih', 'Tarihin yılını verir.', (a) => U.serialParts(date(a[0])).y);
  def('MONTH', 'AY', 'Tarih', 'tarih', 'Tarihin ayını (1-12) verir.', (a) => U.serialParts(date(a[0])).m);
  def('DAY', 'GÜN', 'Tarih', 'tarih', 'Tarihin gününü (1-31) verir.', (a) => U.serialParts(date(a[0])).d);
  def('HOUR', 'SAAT', 'Tarih', 'zaman', 'Saati (0-23) verir.', (a) => U.serialParts(date(a[0])).hh);
  def('MINUTE', 'DAKİKA', 'Tarih', 'zaman', 'Dakikayı verir.', (a) => U.serialParts(date(a[0])).mm);
  def('SECOND', 'SANİYE', 'Tarih', 'zaman', 'Saniyeyi verir.', (a) => U.serialParts(date(a[0])).ss);
  def('WEEKDAY', 'HAFTANINGÜNÜ', 'Tarih', 'tarih; [tür]', 'Haftanın gününü sayı olarak verir (tür 2: Pazartesi=1).', (a) => {
    const d = U.serialParts(date(a[0])).dow, t = opt(a[1], 1);
    if (t === 2) return d === 0 ? 7 : d;
    if (t === 3) return d === 0 ? 6 : d - 1;
    return d + 1;
  });
  def('WEEKNUM', 'HAFTASAY', 'Tarih', 'tarih; [tür]', 'Yılın kaçıncı haftası olduğunu verir.', (a) => {
    const s = Math.floor(date(a[0])), p = U.serialParts(s), t = opt(a[1], 1);
    const jan1 = U.dateToSerial(p.y, 1, 1);
    let dow = U.serialParts(jan1).dow;
    if (t === 2) dow = (dow + 6) % 7;
    return Math.floor((s - jan1 + dow) / 7) + 1;
  });
  def('EOMONTH', 'SERİAY', 'Tarih', 'başlangıç; ay_sayısı', 'Belirtilen ay sonrasındaki ayın son gününü verir.', (a) => {
    const p = U.serialParts(date(a[0]));
    const d = new Date(Date.UTC(p.y, p.m - 1 + Math.trunc(num(a[1])) + 1, 0));
    return U.dateToSerial(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  });
  def('EDATE', 'SERİTARİH', 'Tarih', 'başlangıç; ay_sayısı', 'Tarihe ay ekler.', (a) => addMonths(Math.floor(date(a[0])), Math.trunc(num(a[1]))));
  def('DATEDIF', 'ETARİHLİ', 'Tarih', 'başlangıç; bitiş; birim', 'İki tarih arasındaki farkı verir. Birim: "Y" yıl, "M" ay, "D" gün.', (a) => {
    const s = Math.floor(date(a[0])), e = Math.floor(date(a[1])), u = str(a[2]).toUpperCase();
    if (s > e) throw ERR.NUM('Başlangıç tarihi bitişten sonra olamaz.');
    const ps = U.serialParts(s), pe = U.serialParts(e);
    let months = (pe.y - ps.y) * 12 + (pe.m - ps.m);
    if (pe.d < ps.d) months--;
    switch (u) {
      case 'D': return e - s;
      case 'M': return months;
      case 'Y': return Math.floor(months / 12);
      case 'YM': return months % 12;
      case 'MD': { let d = pe.d - ps.d; if (d < 0) d += new Date(Date.UTC(pe.y, pe.m - 1, 0)).getUTCDate(); return d; }
      case 'YD': { let y = pe.y; let st = U.dateToSerial(y, ps.m, ps.d); if (st > e) st = U.dateToSerial(y - 1, ps.m, ps.d); return e - st; }
    }
    throw ERR.NUM('Birim "Y", "M", "D", "YM", "MD" ya da "YD" olmalı.');
  });
  def('DAYS', 'GÜNSAY', 'Tarih', 'bitiş; başlangıç', 'İki tarih arasındaki gün sayısı.', (a) => Math.floor(date(a[0])) - Math.floor(date(a[1])));
  def('NETWORKDAYS', 'TAMİŞGÜNÜ', 'Tarih', 'başlangıç; bitiş; [tatiller]', 'İki tarih arasındaki iş günü sayısı (hafta sonu hariç).', (a) => {
    let s = Math.floor(date(a[0])), e = Math.floor(date(a[1])), sign = 1;
    if (s > e) { [s, e] = [e, s]; sign = -1; }
    const h = holidaysSet(a[2]);
    let n = 0;
    for (let d = s; d <= e; d++) if (!isWeekend(d) && !h.has(d)) n++;
    return n * sign;
  }, { alias: 'NETWORKDAYS.INTL' });
  def('WORKDAY', 'İŞGÜNÜ', 'Tarih', 'başlangıç; gün_sayısı; [tatiller]', 'Belirtilen iş günü sonrasındaki tarihi verir.', (a) => {
    let d = Math.floor(date(a[0]));
    let n = Math.trunc(num(a[1]));
    const h = holidaysSet(a[2]), step = n < 0 ? -1 : 1;
    while (n !== 0) { d += step; if (!isWeekend(d) && !h.has(d)) n -= step; }
    return d;
  });
  def('DATEVALUE', 'TARİHSAYISI', 'Tarih', 'tarih_metni', 'Tarih metnini tarih değerine çevirir.', (a) => {
    const p = PX.Fmt.parseDate(str(a[0]));
    if (!p) throw ERR.VALUE('Tarih anlaşılamadı.');
    return Math.floor(p.v);
  });
  def('YEARFRAC', 'YILORAN', 'Tarih', 'başlangıç; bitiş', 'İki tarih arasındaki yıl oranı.', (a) => Math.abs(date(a[1]) - date(a[0])) / 365.25);

  // ---- Arama ve başvuru
  def('VLOOKUP', 'DÜŞEYARA', 'Arama', 'aranan; tablo; sütun_no; [yaklaşık]', 'Tablonun ilk sütununda arar, aynı satırdaki başka sütunu getirir. Tam eşleşme için son değeri YANLIŞ (0) yapın.', (a) => {
    const x = val(a[0]);
    if (isErr(x)) throw x;
    const t = matrix(a[1]), ci = Math.floor(num(a[2])), approx = isMissing(a[3]) ? true : bool(a[3]);
    if (ci < 1) throw ERR.VALUE('Sütun numarası 1 veya daha büyük olmalı.');
    if (ci > (a[1] instanceof E.RangeVal ? a[1].cols : (t[0] || []).length)) throw ERR.REF('Sütun numarası (' + ci + ') tablonun sütun sayısından büyük.');
    const col = t.map((r) => r[0]);
    const i = approx ? lookupApprox(col, x) : col.findIndex((v) => eqMatch(v, x, true));
    if (i < 0) throw ERR.NA('"' + E.toStr(x) + '" tablonun ilk sütununda bulunamadı.');
    const v = t[i][ci - 1];
    return v === null || v === undefined ? 0 : v;
  });
  def('HLOOKUP', 'YATAYARA', 'Arama', 'aranan; tablo; satır_no; [yaklaşık]', 'Tablonun ilk satırında arar, aynı sütundaki başka satırı getirir.', (a) => {
    const x = val(a[0]);
    if (isErr(x)) throw x;
    const t = matrix(a[1]), ri = Math.floor(num(a[2])), approx = isMissing(a[3]) ? true : bool(a[3]);
    if (ri < 1 || ri > (a[1] instanceof E.RangeVal ? a[1].rows : t.length)) throw ERR.REF('Satır numarası tablo dışında.');
    const row = t[0];
    const i = approx ? lookupApprox(row, x) : row.findIndex((v) => eqMatch(v, x, true));
    if (i < 0) throw ERR.NA('"' + E.toStr(x) + '" bulunamadı.');
    const v = (t[ri - 1] || [])[i];
    return v === null || v === undefined ? 0 : v;
  });
  def('XLOOKUP', 'ÇAPRAZARA', 'Arama', 'aranan; arama_dizisi; döndürülen_dizi; [bulunamazsa]; [eşleşme]; [arama_yönü]', 'Modern arama: bir dizide arar, diğer diziden karşılığını getirir. DÜŞEYARA\'dan kolaydır.', (a) => {
    const x = val(a[0]);
    if (isErr(x)) throw x;
    const lv = vector(a[1]);
    const ret = matrix(a[2]);
    const mode = opt(a[4], 0), dir = opt(a[5], 1);
    const n = lv.vals.length;
    let idx = -1;
    const order = [];
    for (let i = 0; i < n; i++) order.push(dir < 0 ? n - 1 - i : i);
    if (mode === 0 || mode === 2) idx = order.find((i) => eqMatch(lv.vals[i], x, mode === 2)) ?? -1;
    else {
      let best = -1;
      for (const i of order) {
        const v = lv.vals[i];
        if (v === null || typeof v !== typeof x) continue;
        const c = E.compare(v, x);
        if (c === 0) { best = i; break; }
        if (mode === -1 && c < 0 && (best < 0 || E.compare(v, lv.vals[best]) > 0)) best = i;
        if (mode === 1 && c > 0 && (best < 0 || E.compare(v, lv.vals[best]) < 0)) best = i;
      }
      idx = best;
    }
    if (idx < 0) {
      if (!isMissing(a[3])) return a[3];
      throw ERR.NA('"' + E.toStr(x) + '" bulunamadı. 4. bağımsız değişkenle "bulunamadı" mesajı verebilirsiniz.');
    }
    if (lv.horiz) return ret.length === 1 ? ret[0][idx] ?? null : ret.map((r) => [r[idx]]);
    return ret[0].length === 1 ? ret[idx][0] : [ret[idx]];
  });
  def('MATCH', 'KAÇINCI', 'Arama', 'aranan; dizi; [eşleşme_türü]', 'Değerin dizideki sırasını verir (0 = tam eşleşme).', (a) => {
    const x = val(a[0]);
    if (isErr(x)) throw x;
    const vals = vector(a[1]).vals, t = opt(a[2], 1);
    let i;
    if (t === 0) i = vals.findIndex((v) => eqMatch(v, x, true));
    else i = lookupApprox(vals, x, t < 0);
    if (i < 0) throw ERR.NA('"' + E.toStr(x) + '" dizide bulunamadı.');
    return i + 1;
  });
  def('XMATCH', 'ÇAPRAZEŞLEŞTİR', 'Arama', 'aranan; dizi; [eşleşme]; [yön]', 'Değerin dizideki sırasını verir (varsayılan tam eşleşme).', (a) => {
    const x = val(a[0]);
    const vals = vector(a[1]).vals, mode = opt(a[2], 0), dir = opt(a[3], 1);
    const n = vals.length;
    for (let k = 0; k < n; k++) {
      const i = dir < 0 ? n - 1 - k : k;
      if (mode === 0 || mode === 2 ? eqMatch(vals[i], x, mode === 2) : false) return i + 1;
    }
    if (mode === -1 || mode === 1) {
      const i = lookupApprox(vals.map((v) => v), x, mode === 1);
      if (i >= 0) return i + 1;
    }
    throw ERR.NA('Bulunamadı.');
  });
  def('INDEX', 'İNDİS', 'Arama', 'dizi; satır_no; [sütun_no]', 'Dizideki belirtilen satır ve sütundaki değeri verir.', (a) => {
    const x = a[0];
    const [rows, cols] = dims(x);
    let r = Math.floor(opt(a[1], 0)), c = Math.floor(opt(a[2], 0));
    if (rows === 1 && isMissing(a[2]) && cols > 1) { c = r; r = 1; }
    if (cols === 1 && c === 0) c = 1;
    if (r < 0 || c < 0 || r > rows || c > cols) throw ERR.REF('Satır/sütun numarası dizi dışında.');
    if (x instanceof RangeVal) {
      if (r === 0) return new RangeVal(x.sheet, x.r1, x.c1 + c - 1, x.r2, x.c1 + c - 1);
      if (c === 0) return new RangeVal(x.sheet, x.r1 + r - 1, x.c1, x.r1 + r - 1, x.c2);
      return new RangeVal(x.sheet, x.r1 + r - 1, x.c1 + c - 1, x.r1 + r - 1, x.c1 + c - 1);
    }
    const m = matrix(x);
    if (r === 0) return m.map((row) => [row[c - 1]]);
    if (c === 0) return [m[r - 1]];
    return m[r - 1][c - 1];
  });
  def('LOOKUP', 'ARA', 'Arama', 'aranan; arama_vektörü; [sonuç_vektörü]', 'Sıralı bir vektörde yaklaşık arama yapar.', (a) => {
    const x = val(a[0]);
    const lv = vector(a[1]).vals;
    const rv = isMissing(a[2]) ? lv : vector(a[2]).vals;
    const i = lookupApprox(lv, x);
    if (i < 0) throw ERR.NA();
    return rv[i];
  });
  def('ROW', 'SATIR', 'Arama', '[başvuru]', 'Satır numarasını verir.', (a, ctx) => (a[0] instanceof RangeVal ? a[0].r1 + 1 : ctx.r + 1));
  def('COLUMN', 'SÜTUN', 'Arama', '[başvuru]', 'Sütun numarasını verir.', (a, ctx) => (a[0] instanceof RangeVal ? a[0].c1 + 1 : ctx.c + 1));
  def('ROWS', 'SATIRSAY', 'Arama', 'dizi', 'Dizideki satır sayısını verir.', (a) => dims(a[0])[0]);
  def('COLUMNS', 'SÜTUNSAY', 'Arama', 'dizi', 'Dizideki sütun sayısını verir.', (a) => dims(a[0])[1]);
  def('ADDRESS', 'ADRES', 'Arama', 'satır; sütun; [mutlak]', 'Satır ve sütundan hücre adresi metni oluşturur.', (a) => {
    const r = num(a[0]) - 1, c = num(a[1]) - 1, t = opt(a[2], 1);
    return U.addr(r, c, t === 1 || t === 2, t === 1 || t === 3);
  });
  def('INDIRECT', 'DOLAYLI', 'Arama', 'başvuru_metni', 'Metin olarak yazılmış adresi başvuruya çevirir.', (a, ctx) => {
    const s = str(a[0]);
    const tk = PX.F.tokenize(s).filter((t) => t.t !== 'ws');
    if (tk.length !== 1 || tk[0].t !== 'ref') throw ERR.REF('"' + s + '" geçerli bir adres değil.');
    return E.refVal(tk[0].ref, ctx);
  }, { volatile: true });
  def('OFFSET', 'KAYDIR', 'Arama', 'başvuru; satır; sütun; [yükseklik]; [genişlik]', 'Bir başvurudan belirtilen kadar kaydırılmış aralığı verir.', (a) => {
    const x = a[0];
    if (!(x instanceof RangeVal)) throw ERR.VALUE('İlk değer bir hücre başvurusu olmalı.');
    const r1 = x.r1 + Math.floor(num(a[1])), c1 = x.c1 + Math.floor(num(a[2]));
    const h = Math.floor(opt(a[3], x.rows)), w = Math.floor(opt(a[4], x.cols));
    if (r1 < 0 || c1 < 0 || h < 1 || w < 1) throw ERR.REF();
    return new RangeVal(x.sheet, r1, c1, r1 + h - 1, c1 + w - 1);
  }, { volatile: true });
  def('TRANSPOSE', 'DEVRİK_DÖNÜŞÜM', 'Dizi', 'dizi', 'Satırları sütun, sütunları satır yapar.', (a) => {
    const m = matrix(a[0]);
    return m[0].map((_, j) => m.map((r) => (r[j] === null ? 0 : r[j])));
  });

  // ---- Dinamik diziler
  def('UNIQUE', 'BENZERSİZ', 'Dizi', 'dizi; [sütuna_göre]; [yalnızca_bir_kez]', 'Tekrarsız değerlerin listesini verir.', (a) => {
    let m = matrix(a[0]);
    const byCol = opt(a[1], false, bool), once = opt(a[2], false, bool);
    if (byCol) m = m[0].map((_, j) => m.map((r) => r[j]));
    m = m.filter((r) => r.some((v) => v !== null && v !== ''));
    const keyOf = (r) => r.map((v) => (typeof v === 'string' ? 's:' + lc(v) : typeof v + ':' + v)).join('\u0001');
    const cnt = new Map(), first = new Map();
    m.forEach((r, i) => { const k = keyOf(r); cnt.set(k, (cnt.get(k) || 0) + 1); if (!first.has(k)) first.set(k, i); });
    let out = [...first.entries()].filter(([k]) => !once || cnt.get(k) === 1).map(([, i]) => m[i]);
    if (!out.length) throw ERR.CALC('Sonuç boş.');
    if (byCol) out = out[0].map((_, j) => out.map((r) => r[j]));
    return out;
  });
  def('SORT', 'SIRALA', 'Dizi', 'dizi; [sıralama_dizini]; [sıra]; [sütuna_göre]', 'Diziyi sıralar (sıra: 1 artan, -1 azalan).', (a) => {
    const m = matrix(a[0]).filter((r) => r.some((v) => v !== null));
    const idx = Math.floor(opt(a[1], 1)) - 1, ord = opt(a[2], 1) < 0 ? -1 : 1;
    if (opt(a[3], false, bool)) {
      const t = m[0].map((_, j) => m.map((r) => r[j]));
      const o = sortRows(t, [[(i) => t[i][idx], ord]]);
      const s = o.map((i) => t[i]);
      return s[0].map((_, j) => s.map((r) => r[j]));
    }
    return sortRows(m, [[(i) => m[i][idx], ord]]).map((i) => m[i]);
  });
  def('SORTBY', 'SIRALAÖLÇÜT', 'Dizi', 'dizi; ölçüt_dizisi1; [sıra1]; ...', 'Diziyi başka bir diziye göre sıralar.', (a) => {
    const m = matrix(a[0]);
    const keys = [];
    for (let i = 1; i < a.length; i += 2) {
      const v = vector(a[i]).vals;
      keys.push([(k) => v[k], opt(a[i + 1], 1) < 0 ? -1 : 1]);
    }
    return sortRows(m, keys).map((i) => m[i]);
  });
  def('FILTER', 'FİLTRE', 'Dizi', 'dizi; koşul; [boşsa]', 'Koşula uyan satırları listeler. Ör: FİLTRE(A2:C100;B2:B100>50)', (a) => {
    const m = matrix(a[0]);
    const inc = matrix(a[1]);
    let out;
    if (inc.length === m.length && inc[0].length === 1) out = m.filter((r, i) => { const v = inc[i][0]; if (isErr(v)) throw v; return bool(v); });
    else if (inc.length === 1 && inc[0].length === m[0].length) {
      const keep = inc[0].map((v) => bool(v));
      out = m.map((r) => r.filter((_, j) => keep[j]));
      if (!out[0].length) out = [];
    } else throw ERR.VALUE('Koşul dizisi, filtrelenen diziyle aynı yükseklikte olmalı.');
    if (!out.length) {
      if (!isMissing(a[2])) return a[2];
      throw ERR.CALC('Koşula uyan kayıt yok. 3. değer olarak "Sonuç yok" gibi bir metin verebilirsiniz.');
    }
    return out.map((r) => r.map((v) => (v === null ? 0 : v)));
  });
  def('SEQUENCE', 'SIRALI', 'Dizi', 'satır; [sütun]; [başlangıç]; [adım]', 'Ardışık sayı dizisi üretir.', (a) => {
    const r = Math.floor(num(a[0])), c = Math.floor(opt(a[1], 1)), s = opt(a[2], 1), st = opt(a[3], 1);
    if (r < 1 || c < 1 || r * c > 1000000) throw ERR.VALUE();
    const out = [];
    for (let i = 0; i < r; i++) { const row = []; for (let j = 0; j < c; j++) row.push(s + (i * c + j) * st); out.push(row); }
    return out;
  });
  def('RANDARRAY', 'RASTGELEDİZİ', 'Dizi', '[satır]; [sütun]; [min]; [max]; [tam_sayı]', 'Rastgele sayılardan dizi üretir.', (a) => {
    const r = opt(a[0], 1), c = opt(a[1], 1), lo = opt(a[2], 0), hi = opt(a[3], 1), int = opt(a[4], false, bool);
    const out = [];
    for (let i = 0; i < r; i++) { const row = []; for (let j = 0; j < c; j++) row.push(int ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo)); out.push(row); }
    return out;
  }, { volatile: true });

  // ---- Finans
  def('PMT', 'DEVRESEL_ÖDEME', 'Finans', 'oran; dönem_sayısı; bugünkü_değer; [gelecek_değer]; [tür]', 'Kredi/taksit ödemesini hesaplar. Ör: DEVRESEL_ÖDEME(%3/12;36;-100000)', (a) => {
    const r = num(a[0]), n = num(a[1]), pv = num(a[2]), fv = opt(a[3], 0), t = opt(a[4], 0);
    if (n === 0) throw ERR.NUM();
    if (r === 0) return -(pv + fv) / n;
    const f = Math.pow(1 + r, n);
    return -(r * (fv + pv * f)) / ((1 + r * t) * (f - 1));
  }, { alias: 'TAKSİT' });
  def('FV', 'GD', 'Finans', 'oran; dönem_sayısı; ödeme; [bugünkü_değer]; [tür]', 'Yatırımın gelecekteki değeri.', (a) => {
    const r = num(a[0]), n = num(a[1]), p = num(a[2]), pv = opt(a[3], 0), t = opt(a[4], 0);
    return -finance(r, n, p, pv, 0, t);
  });
  def('PV', 'BD', 'Finans', 'oran; dönem_sayısı; ödeme; [gelecek_değer]; [tür]', 'Yatırımın bugünkü değeri.', (a) => {
    const r = num(a[0]), n = num(a[1]), p = num(a[2]), fv = opt(a[3], 0), t = opt(a[4], 0);
    if (r === 0) return -(fv + p * n);
    const f = Math.pow(1 + r, n);
    return -(fv + (p * (1 + r * t) * (f - 1)) / r) / f;
  });
  def('NPV', 'NBD', 'Finans', 'oran; değer1; [değer2]; ...', 'Nakit akışlarının net bugünkü değeri.', (a) => {
    const r = num(a[0]);
    return nums(a.slice(1)).reduce((s, v, i) => s + v / Math.pow(1 + r, i + 1), 0);
  });
  def('IRR', 'İÇ_VERİM_ORANI', 'Finans', 'değerler; [tahmin]', 'Nakit akışlarının iç verim oranı.', (a) => {
    const v = nums([a[0]]);
    let r = opt(a[1], 0.1);
    for (let k = 0; k < 100; k++) {
      let f = 0, d = 0;
      v.forEach((x, i) => { f += x / Math.pow(1 + r, i); d -= (i * x) / Math.pow(1 + r, i + 1); });
      if (Math.abs(d) < 1e-12) break;
      const nr = r - f / d;
      if (Math.abs(nr - r) < 1e-10) return nr;
      r = nr;
    }
    throw ERR.NUM('Sonuç bulunamadı, farklı bir tahmin deneyin.');
  });
  def('NPER', 'TAKSİT_SAYISI', 'Finans', 'oran; ödeme; bugünkü_değer; [gelecek_değer]; [tür]', 'Gereken dönem (taksit) sayısı.', (a) => {
    const r = num(a[0]), p = num(a[1]), pv = num(a[2]), fv = opt(a[3], 0), t = opt(a[4], 0);
    if (r === 0) return -(pv + fv) / p;
    const z = p * (1 + r * t) / r;
    return Math.log((z - fv) / (pv + z)) / Math.log(1 + r);
  });
  def('RATE', 'FAİZ_ORANI', 'Finans', 'dönem_sayısı; ödeme; bugünkü_değer; [gelecek_değer]; [tür]; [tahmin]', 'Dönem başına faiz oranı.', (a) => {
    const n = num(a[0]), p = num(a[1]), pv = num(a[2]), fv = opt(a[3], 0), t = opt(a[4], 0);
    let r = opt(a[5], 0.1);
    for (let k = 0; k < 200; k++) {
      const f = finance(r, n, p, pv, fv, t);
      const h = 1e-6;
      const d = (finance(r + h, n, p, pv, fv, t) - f) / h;
      if (!d) break;
      const nr = r - f / d;
      if (Math.abs(nr - r) < 1e-10) return nr;
      r = nr;
    }
    throw ERR.NUM();
  });

  E.register(D);
  E.helpers = { val, num, str, bool, matrix, criteria, wildcardRe };
  E.meta = D.map((d) => ({ name: d.name, tr: d.tr, cat: d.cat, args: d.args, desc: d.desc, alias: d.alias }));
})();
