/* Paxcel — sayı biçimleri ve giriş ayrıştırma */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;

  const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const DAYS_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const settings = { locale: 'tr' };
  const sep = () => (settings.locale === 'tr' ? { dec: ',', thou: '.' } : { dec: '.', thou: ',' });

  // Hazır biçimler (arayüzde listelenir)
  const PRESETS = [
    { id: 'General', label: 'Genel', code: 'General' },
    { id: 'number', label: 'Sayı', code: '#,##0.00' },
    { id: 'integer', label: 'Tam sayı', code: '#,##0' },
    { id: 'currency', label: 'Para (₺)', code: '#,##0.00 "₺"' },
    { id: 'usd', label: 'Dolar ($)', code: '"$"#,##0.00' },
    { id: 'eur', label: 'Euro (€)', code: '#,##0.00 "€"' },
    { id: 'percent', label: 'Yüzde', code: '0%' },
    { id: 'percent2', label: 'Yüzde (0,00)', code: '0.00%' },
    { id: 'date', label: 'Kısa tarih', code: 'dd.mm.yyyy' },
    { id: 'longdate', label: 'Uzun tarih', code: 'd mmmm yyyy dddd' },
    { id: 'datetime', label: 'Tarih + saat', code: 'dd.mm.yyyy hh:mm' },
    { id: 'time', label: 'Saat', code: 'hh:mm' },
    { id: 'sci', label: 'Bilimsel', code: '0.00E+00' },
    { id: 'text', label: 'Metin', code: '@' },
  ];

  const sectionCache = new Map();

  function splitSections(code) {
    const out = [];
    let cur = '', q = false, br = false;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if (ch === '"') q = !q;
      else if (!q && ch === '[') br = true;
      else if (!q && ch === ']') br = false;
      if (ch === ';' && !q && !br) { out.push(cur); cur = ''; continue; }
      if (ch === '\\' && !q) { cur += ch + (code[i + 1] || ''); i++; continue; }
      cur += ch;
    }
    out.push(cur);
    return out;
  }

  // Bir bölümü belirteçlere ayır
  function compileSection(sec) {
    const toks = [];
    let color = null;
    let isDate = false;
    let i = 0;
    while (i < sec.length) {
      const ch = sec[i];
      if (ch === '"') {
        let j = i + 1, s = '';
        while (j < sec.length && sec[j] !== '"') s += sec[j++];
        toks.push({ t: 'lit', v: s });
        i = j + 1;
        continue;
      }
      if (ch === '\\') { toks.push({ t: 'lit', v: sec[i + 1] || '' }); i += 2; continue; }
      if (ch === '_') { toks.push({ t: 'lit', v: ' ' }); i += 2; continue; }
      if (ch === '*') { i += 2; continue; }
      if (ch === '[') {
        const j = sec.indexOf(']', i);
        const inner = sec.slice(i + 1, j < 0 ? sec.length : j);
        if (/^\$/.test(inner)) toks.push({ t: 'lit', v: inner.slice(1).split('-')[0] });
        else if (/^(h+|m+|s+)$/i.test(inner)) { toks.push({ t: 'elapsed', v: inner.toLowerCase() }); isDate = true; }
        else if (/^(red|kırmızı)$/i.test(inner)) color = '#d93025';
        else if (/^(blue|mavi)$/i.test(inner)) color = '#1a73e8';
        else if (/^(green|yeşil)$/i.test(inner)) color = '#188038';
        i = j < 0 ? sec.length : j + 1;
        continue;
      }
      const lower = ch.toLowerCase();
      if ('ymdhs'.includes(lower) && !/^General/i.test(sec.slice(i))) {
        let j = i;
        while (j < sec.length && sec[j].toLowerCase() === lower) j++;
        toks.push({ t: 'date', v: sec.slice(i, j).toLowerCase() });
        isDate = true;
        i = j;
        continue;
      }
      if (/^(AM\/PM|A\/P)/i.test(sec.slice(i))) {
        const m = /^(AM\/PM|A\/P)/i.exec(sec.slice(i))[0];
        toks.push({ t: 'ampm', v: m });
        isDate = true;
        i += m.length;
        continue;
      }
      if (/^General/i.test(sec.slice(i))) { toks.push({ t: 'general' }); i += 7; continue; }
      if ('0#?.,%'.includes(ch)) { toks.push({ t: 'ph', v: ch }); i++; continue; }
      if ((ch === 'E' || ch === 'e') && (sec[i + 1] === '+' || sec[i + 1] === '-')) {
        toks.push({ t: 'exp', v: sec[i + 1] });
        i += 2;
        continue;
      }
      if (ch === '@') { toks.push({ t: 'text' }); i++; continue; }
      toks.push({ t: 'lit', v: ch });
      i++;
    }
    if (isDate) {
      // "m" dakikaya mı aya mı ait?
      for (let k = 0; k < toks.length; k++) {
        const tk = toks[k];
        if (tk.t !== 'date' || tk.v[0] !== 'm' || tk.v.length > 2) continue;
        let prev = null, next = null;
        for (let a = k - 1; a >= 0; a--) if (toks[a].t === 'date' || toks[a].t === 'elapsed') { prev = toks[a]; break; }
        for (let a = k + 1; a < toks.length; a++) if (toks[a].t === 'date' || toks[a].t === 'elapsed') { next = toks[a]; break; }
        if ((prev && prev.v[0] === 'h') || (next && next.v[0] === 's')) tk.min = true;
      }
      return { kind: 'date', toks, color };
    }
    // sayı deseni
    const phIdx = toks.map((t, ix) => (t.t === 'ph' && t.v !== '%' ? ix : -1)).filter((x) => x >= 0);
    const hasText = toks.some((t) => t.t === 'text');
    if (!phIdx.length) return { kind: hasText ? 'text' : 'lit', toks, color, pct: toks.some((t) => t.t === 'ph' && t.v === '%') };
    const first = phIdx[0], last = Math.max(phIdx[phIdx.length - 1], toks.findIndex((t) => t.t === 'exp') >= 0 ? toks.length - 1 : -1);
    let lastPh = phIdx[phIdx.length - 1];
    let expIdx = toks.findIndex((t) => t.t === 'exp');
    if (expIdx >= 0) {
      // exp sonrasındaki rakamları da desene dahil et
      lastPh = expIdx;
      for (let a = expIdx + 1; a < toks.length && toks[a].t === 'ph'; a++) lastPh = a;
    }
    const pattern = toks.slice(first, lastPh + 1);
    const prefix = toks.slice(0, first);
    const suffix = toks.slice(lastPh + 1);
    let intPart = '', decPart = '', expPart = '', inDec = false, inExp = false;
    for (const t of pattern) {
      if (t.t === 'exp') { inExp = true; continue; }
      if (t.t !== 'ph') continue;
      if (inExp) { expPart += t.v; continue; }
      if (t.v === '.') { inDec = true; continue; }
      if (inDec) decPart += t.v; else intPart += t.v;
    }
    let scale = 1;
    while (intPart.endsWith(',')) { intPart = intPart.slice(0, -1); scale /= 1000; }
    const pct = toks.filter((t) => t.t === 'ph' && t.v === '%').length;
    void last;
    return {
      kind: 'num',
      prefix, suffix, color, scale,
      thousands: intPart.includes(','),
      minInt: (intPart.match(/0/g) || []).length,
      maxDec: (decPart.match(/[0#?]/g) || []).length,
      minDec: (decPart.match(/0/g) || []).length,
      exp: expIdx >= 0 ? { digits: (expPart.match(/0/g) || []).length || 1, sign: toks[expIdx].v } : null,
      pct,
    };
  }

  function compile(code) {
    let c = sectionCache.get(code);
    if (!c) {
      c = splitSections(code).map(compileSection);
      sectionCache.set(code, c);
    }
    return c;
  }

  function litText(toks) {
    return toks.map((t) => (t.t === 'lit' ? t.v : t.t === 'ph' && t.v === '%' ? '%' : '')).join('');
  }

  function groupInt(s, thou) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += thou;
      out += s[i];
    }
    return out;
  }

  function fmtNumber(v, sec) {
    const { dec, thou } = sep();
    let x = Math.abs(v) * Math.pow(100, sec.pct) * sec.scale;
    let body;
    if (sec.exp) {
      let e = x === 0 ? 0 : Math.floor(Math.log10(x));
      let mant = x === 0 ? 0 : x / Math.pow(10, e);
      mant = Number(mant.toFixed(sec.maxDec));
      if (mant >= 10) { mant /= 10; e += 1; }
      let ms = mant.toFixed(sec.maxDec);
      if (dec !== '.') ms = ms.replace('.', dec);
      const es = String(Math.abs(e)).padStart(sec.exp.digits, '0');
      body = ms + 'E' + (e < 0 ? '-' : sec.exp.sign === '+' ? '+' : '') + es;
    } else {
      let s = x.toFixed(sec.maxDec);
      let [ip, fp = ''] = s.split('.');
      while (fp.length > sec.minDec && fp.endsWith('0')) fp = fp.slice(0, -1);
      if (ip === '0' && sec.minInt === 0) ip = '';
      if (ip.length < sec.minInt) ip = ip.padStart(sec.minInt, '0');
      if (sec.thousands) ip = groupInt(ip, thou);
      body = ip + (fp ? dec + fp : sec.maxDec > 0 && sec.minDec > 0 ? dec : '');
    }
    return litText(sec.prefix) + body + litText(sec.suffix);
  }

  function fmtDate(v, sec) {
    const L = settings.locale === 'tr';
    const p = U.serialParts(v);
    const hasAmPm = sec.toks.some((t) => t.t === 'ampm');
    let out = '';
    for (const t of sec.toks) {
      if (t.t === 'lit') out += t.v;
      else if (t.t === 'ph') out += t.v === '.' ? '.' : t.v;
      else if (t.t === 'ampm') out += p.hh < 12 ? 'AM' : 'PM';
      else if (t.t === 'elapsed') {
        if (t.v[0] === 'h') out += Math.floor(v * 24);
        else if (t.v[0] === 'm') out += Math.floor(v * 1440);
        else out += Math.floor(v * 86400);
      } else if (t.t === 'date') {
        const s = t.v;
        if (s[0] === 'y') out += s.length <= 2 ? String(p.y).slice(-2) : p.y;
        else if (s[0] === 'm' && t.min) out += s.length === 1 ? p.mm : String(p.mm).padStart(2, '0');
        else if (s[0] === 'm') {
          const names = L ? MONTHS_TR : MONTHS_EN;
          if (s.length === 1) out += p.m;
          else if (s.length === 2) out += String(p.m).padStart(2, '0');
          else if (s.length === 3) out += names[p.m - 1].slice(0, 3);
          else if (s.length === 5) out += names[p.m - 1][0];
          else out += names[p.m - 1];
        } else if (s[0] === 'd') {
          const names = L ? DAYS_TR : DAYS_EN;
          if (s.length === 1) out += p.d;
          else if (s.length === 2) out += String(p.d).padStart(2, '0');
          else if (s.length === 3) out += names[p.dow].slice(0, 3);
          else out += names[p.dow];
        } else if (s[0] === 'h') {
          let h = p.hh;
          if (hasAmPm) h = h % 12 || 12;
          out += s.length === 1 ? h : String(h).padStart(2, '0');
        } else if (s[0] === 's') out += s.length === 1 ? p.ss : String(p.ss).padStart(2, '0');
      }
    }
    return out;
  }

  function generalNumber(v) {
    const { dec } = sep();
    if (!isFinite(v)) return '#NUM!';
    let s;
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e11 || a < 1e-9)) {
      s = v.toExponential(5).replace(/\.?0+e/, 'e').replace('e', 'E');
    } else {
      s = String(Number(v.toPrecision(11)));
      if (/e/.test(s)) s = v.toExponential(5).replace(/\.?0+e/, 'e').replace('e', 'E');
    }
    return dec === '.' ? s : s.replace('.', dec);
  }

  /** Değeri biçime göre metne çevirir. { text, color } döndürür */
  function format(v, code) {
    if (v === null || v === undefined || v === '') return { text: '' };
    if (typeof v === 'object' && v.e) return { text: v.e, err: true };
    if (typeof v === 'boolean') return { text: settings.locale === 'tr' ? (v ? 'DOĞRU' : 'YANLIŞ') : v ? 'TRUE' : 'FALSE' };
    if (!code || code === 'General') {
      if (typeof v === 'number') return { text: generalNumber(v) };
      return { text: String(v) };
    }
    const secs = compile(code);
    if (typeof v === 'string') {
      const ts = secs[3] || secs.find((s) => s.kind === 'text');
      if (ts && ts.kind === 'text') return { text: ts.toks.map((t) => (t.t === 'text' ? v : t.t === 'lit' ? t.v : '')).join(''), color: ts.color };
      return { text: v };
    }
    let sec = secs[0];
    let n = v;
    if (secs.length >= 2 && v < 0) { sec = secs[1]; n = -v; }
    if (secs.length >= 3 && v === 0) sec = secs[2];
    let text;
    if (sec.kind === 'num') {
      text = fmtNumber(n, sec);
      if (n < 0 && secs.length < 2 && /[1-9]/.test(text)) text = '-' + text;
    } else if (sec.kind === 'date') {
      if (n < 0) return { text: '########' };
      text = fmtDate(n, sec);
    } else if (sec.kind === 'text') text = generalNumber(v);
    else if (sec.kind === 'lit') text = litText(sec.toks);
    else text = generalNumber(n);
    return { text, color: sec.color };
  }

  function isDateFormat(code) {
    if (!code || code === 'General') return false;
    const s = compile(code)[0];
    return s.kind === 'date';
  }

  /* -------- Kullanıcı girdisini ayrıştırma -------- */

  function parseNumber(s) {
    s = s.trim();
    const tr = settings.locale === 'tr';
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    let m;
    let grouped = false, val = null;
    if (tr) {
      if ((m = /^([-+]?)(\d{1,3}(?:\.\d{3})+)(,\d+)?$/.exec(s))) { val = Number(m[1] + m[2].replace(/\./g, '') + (m[3] ? '.' + m[3].slice(1) : '')); grouped = true; }
      else if ((m = /^([-+]?\d+),(\d+)$/.exec(s))) val = Number(m[1] + '.' + m[2]);
      else if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) val = Number(s);
      else if ((m = /^([-+]?\d+),(\d+)[eE]([-+]?\d+)$/.exec(s))) val = Number(m[1] + '.' + m[2] + 'e' + m[3]);
    } else {
      if ((m = /^([-+]?)(\d{1,3}(?:,\d{3})+)(\.\d+)?$/.exec(s))) { val = Number(m[1] + m[2].replace(/,/g, '') + (m[3] || '')); grouped = true; }
      else if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) val = Number(s);
    }
    if (val === null || isNaN(val)) return null;
    return { v: neg ? -val : val, grouped, decimals: (s.split(tr ? ',' : '.')[1] || '').replace(/\D.*$/, '').length };
  }

  function monthFromName(name) {
    const n = U.foldKey(name);
    for (let i = 0; i < 12; i++) {
      if (U.foldKey(MONTHS_TR[i]).startsWith(n) && n.length >= 3) return i + 1;
      if (U.foldKey(MONTHS_EN[i]).startsWith(n) && n.length >= 3) return i + 1;
    }
    return 0;
  }

  function parseDate(s) {
    s = s.trim();
    const tr = settings.locale === 'tr';
    let m, y, mo, d, hh = 0, mi = 0, ss = 0, hasTime = false, hasDate = true;
    const timeRe = /(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
    const tm = timeRe.exec(s);
    let dpart = s;
    if (tm && tm[1] !== undefined) {
      hh = +tm[1]; mi = +tm[2]; ss = +(tm[3] || 0); hasTime = true;
      dpart = s.slice(0, tm.index).trim();
    }
    if (!dpart && hasTime) hasDate = false;
    if (hasDate) {
      if ((m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(dpart))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
      else if ((m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(dpart))) {
        if (tr || m[0].includes('.')) { d = +m[1]; mo = +m[2]; } else { mo = +m[1]; d = +m[2]; }
        y = +m[3];
        if (y < 100) y += y < 30 ? 2000 : 1900;
      } else if ((m = /^(\d{1,2})\s+([A-Za-zçğıöşüÇĞİÖŞÜ]+)\.?\s+(\d{4})$/.exec(dpart))) {
        d = +m[1]; mo = monthFromName(m[2]); y = +m[3];
        if (!mo) return null;
      } else return null;
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCMonth() !== mo - 1) return null;
    }
    if (hh > 23 || mi > 59 || ss > 59) return null;
    if (!hasDate) return { v: (hh * 3600 + mi * 60 + ss) / 86400, nf: ss ? 'hh:mm:ss' : 'hh:mm' };
    const v = U.dateToSerial(y, mo, d, hh, mi, ss);
    return { v, nf: hasTime ? 'dd.mm.yyyy hh:mm' : 'dd.mm.yyyy' };
  }

  /**
   * Hücreye yazılan metni değere çevirir.
   * Dönüş: { v, nf? } — nf varsa ve hücrenin biçimi "Genel" ise otomatik uygulanır.
   */
  function parseInput(text, currentNf) {
    if (text === null || text === undefined) return { v: null };
    const raw = String(text);
    if (raw === '') return { v: null };
    if (currentNf === '@') return { v: raw };
    if (raw[0] === "'") return { v: raw.slice(1), forceText: true };
    const s = raw.trim();
    if (!s) return { v: raw };
    const up = U.foldKey(s);
    if (up === 'TRUE' || up === 'DOGRU') return { v: true };
    if (up === 'FALSE' || up === 'YANLIS') return { v: false };
    let m;
    // yüzde
    if ((m = /^%\s*(.+)$/.exec(s)) || (m = /^(.+?)\s*%$/.exec(s))) {
      const n = parseNumber(m[1]);
      if (n) return { v: n.v / 100, nf: n.decimals ? '0.' + '0'.repeat(Math.min(n.decimals, 4)) + '%' : '0%' };
    }
    // para birimi
    if ((m = /^(₺|TL|\$|€)\s*(.+)$/i.exec(s)) || (m = /^(.+?)\s*(₺|TL|\$|€)$/i.exec(s))) {
      const sym = /^(₺|TL|\$|€)$/i.test(m[1]) ? m[1] : m[2];
      const num = /^(₺|TL|\$|€)$/i.test(m[1]) ? m[2] : m[1];
      const n = parseNumber(num);
      if (n) {
        const code = sym === '$' ? '"$"#,##0.00' : sym === '€' ? '#,##0.00 "€"' : '#,##0.00 "₺"';
        return { v: n.v, nf: code };
      }
    }
    const n = parseNumber(s);
    if (n) return { v: n.v, nf: n.grouped ? (n.decimals ? '#,##0.00' : '#,##0') : undefined };
    const d = parseDate(s);
    if (d) return d;
    return { v: raw };
  }

  /** Bir değeri düzenleme kutusunda gösterilecek metne çevirir */
  function editText(v, code) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return format(v).text;
    if (typeof v === 'number') {
      if (code && isDateFormat(code)) {
        const p = U.serialParts(v);
        const dd = String(p.d).padStart(2, '0'), mm = String(p.m).padStart(2, '0');
        let s = settings.locale === 'tr' ? `${dd}.${mm}.${p.y}` : `${mm}/${dd}/${p.y}`;
        if (v < 1) s = '';
        if (v % 1 !== 0) s = (s ? s + ' ' : '') + String(p.hh).padStart(2, '0') + ':' + String(p.mm).padStart(2, '0') + (p.ss ? ':' + String(p.ss).padStart(2, '0') : '');
        return s;
      }
      if (code && /%/.test(code) && !/"[^"]*%[^"]*"/.test(code)) {
        return generalNumber(Number((v * 100).toPrecision(12))) + '%';
      }
      return generalNumber(v);
    }
    return String(v);
  }

  PX.Fmt = { settings, PRESETS, format, parseInput, parseNumber, parseDate, editText, isDateFormat, generalNumber, MONTHS_TR, DAYS_TR, MONTHS_EN, DAYS_EN };
})();
