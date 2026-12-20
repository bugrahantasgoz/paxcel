/* Paxcel — formülleri ve hataları sade Türkçeyle açıklar */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;
  const F = PX.F;
  const E = PX.E;

  const ERRORS = {
    '#DIV/0!': { title: 'Sıfıra bölme', why: 'Bir sayı 0\'a ya da boş bir hücreye bölünüyor.', fix: ['Bölen hücrenin boş veya 0 olmadığını kontrol edin.', 'Boşken sonuç göstermemek için: =EĞERHATA(A1/B1; "")', 'Ya da: =EĞER(B1=0; ""; A1/B1)'] },
    '#N/A': { title: 'Değer bulunamadı', why: 'Arama fonksiyonu (DÜŞEYARA, ÇAPRAZARA, KAÇINCI...) aradığı değeri bulamadı.', fix: ['Aranan değerin yazımını kontrol edin; baştaki/sondaki boşluklar eşleşmeyi bozar (Veri › Boşlukları temizle).', 'Sayı olarak saklanması gereken değer metin olabilir (Veri › Metni sayıya çevir).', 'DÜŞEYARA\'da son değeri YANLIŞ yaparak tam eşleşme isteyin.', 'Bulunamadığında mesaj göstermek için: =ÇAPRAZARA(A2; D:D; E:E; "Yok")'] },
    '#NAME?': { title: 'Tanınmayan ad', why: 'Formülde tanınmayan bir fonksiyon adı ya da tırnak içine alınmamış bir metin var.', fix: ['Fonksiyon adının yazımını kontrol edin (Türkçe ya da İngilizce yazabilirsiniz: EĞER veya IF).', 'Metinleri tırnak içine alın: ="Merhaba"', 'Formül yazarken çıkan öneri listesinden seçin (Tab).'] },
    '#VALUE!': { title: 'Yanlış türde değer', why: 'Sayı beklenen bir yerde metin (ya da tersi) kullanılmış.', fix: ['Hesaba katılan hücrelerde sayı gibi görünen metin olabilir; Veri › Metni sayıya çevir ile düzeltin.', 'Boşluk karakteri içeren "boş görünen" hücreler olabilir.', 'Metinleri birleştirmek için + yerine & kullanın: =A1 & " " & B1'] },
    '#REF!': { title: 'Geçersiz başvuru', why: 'Formülün başvurduğu hücre silinmiş ya da tablo dışına çıkılmış.', fix: ['Silinen satır/sütun yüzünden olduysa Ctrl+Z ile geri alın.', 'Formüldeki #REF! kısmını doğru hücre adresiyle değiştirin.', 'DÜŞEYARA\'daki sütun numarası tablonun sütun sayısını aşıyor olabilir.'] },
    '#NUM!': { title: 'Geçersiz sayı', why: 'Hesaplama geçersiz bir sayı üretti (ör. negatif sayının karekökü) ya da sonuç bulunamadı.', fix: ['Fonksiyona verilen sayıların geçerli aralıkta olduğunu kontrol edin.'] },
    '#SPILL!': { title: 'Sonuç yayılamıyor', why: 'Formül birden çok hücreye sonuç yazmak istiyor ama hedef hücrelerden biri dolu.', fix: ['Formülün altındaki/sağındaki hücreleri boşaltın.'] },
    '#CIRC!': { title: 'Döngüsel başvuru', why: 'Formül, sonucunu kendi hücresinden (doğrudan ya da başka formüller üzerinden) alıyor.', fix: ['Formülün kendi hücresine başvurmadığından emin olun (ör. A10 içinde =TOPLA(A1:A10) olmamalı, A1:A9 olmalı).'] },
    '#CALC!': { title: 'Hesaplanamadı', why: 'Sonuç boş bir dizi ya da hesaplanamayan bir değer.', fix: ['FİLTRE için koşula uyan kayıt olmayabilir; 3. bağımsız değişkenle "Sonuç yok" yazdırın.'] },
    '#NULL!': { title: 'Kesişim yok', why: 'İki aralık arasında boşluk kullanılmış ama aralıklar kesişmiyor.', fix: ['Aralıklar arasında ; veya , kullanın.'] },
  };

  function errorShort(err) {
    const e = ERRORS[err.e];
    return (err.msg || (e ? e.why : '')).trim();
  }

  function errorHelp(err) {
    const e = ERRORS[err.e] || { title: 'Hata', why: '', fix: [] };
    return { code: err.e, title: e.title, why: err.msg || e.why, fix: e.fix };
  }

  /* ---------- AST'den metin ---------- */
  function unparse(n) {
    switch (n.t) {
      case 'n': return PX.Fmt.generalNumber(n.v);
      case 's': return '"' + n.v.replace(/"/g, '""') + '"';
      case 'b': return n.v ? 'DOĞRU' : 'YANLIŞ';
      case 'e': return n.v;
      case 'missing': return '';
      case 'ref': return F.refToText(n.ref);
      case 'name': return n.v;
      case 'paren': return '(' + unparse(n.a) + ')';
      case 'u': return n.op + unparse(n.a);
      case 'pct': return unparse(n.a) + '%';
      case 'bin': return unparse(n.a) + n.op + unparse(n.b);
      case 'arr': return '{' + n.rows.map((r) => r.map(unparse).join(';')).join('|') + '}';
      case 'fn': return n.name.toUpperCase() + '(' + n.args.map(unparse).join('; ') + ')';
    }
    return '?';
  }

  /* ---------- sade açıklama ---------- */
  function headerName(sheet, ref) {
    if (!sheet || ref.kind === 'rows') return '';
    const r = ref.kind === 'cols' ? 0 : Math.min(ref.r1, ref.r2);
    const c = Math.min(ref.c1, ref.c2);
    if (ref.kind === 'cols') {
      const v = sheet.displayValue(0, c);
      return typeof v === 'string' && ref.c1 === ref.c2 ? v : '';
    }
    if (r === 0 || ref.c1 !== ref.c2 || ref.r1 === ref.r2) return '';
    const v = sheet.displayValue(r - 1, c);
    return typeof v === 'string' ? v : '';
  }

  function describe(n, ctx, depth = 0) {
    const d = (x) => describe(x, ctx, depth + 1);
    const q = (x) => '<b>' + U.escapeHtml(x) + '</b>';
    switch (n.t) {
      case 'n': return q(PX.Fmt.generalNumber(n.v));
      case 's': return q('"' + n.v + '"');
      case 'b': return q(n.v ? 'DOĞRU' : 'YANLIŞ');
      case 'missing': return '(boş)';
      case 'ref': {
        const sh = n.ref.sheet ? E.getSheetByName(n.ref.sheet) : ctx.sheet;
        const hn = headerName(sh, n.ref);
        const txt = F.refToText(n.ref);
        return '<span class="x-ref">' + U.escapeHtml(txt) + '</span>' + (hn ? ' <i>(' + U.escapeHtml(hn) + ')</i>' : '');
      }
      case 'paren': return d(n.a);
      case 'u': return n.op === '-' ? 'eksi ' + d(n.a) : d(n.a);
      case 'pct': return d(n.a) + ' yüzdesi';
      case 'bin': {
        const ops = { '+': 'artı', '-': 'eksi', '*': 'çarpı', '/': 'bölü', '^': 'üssü', '&': 've yanına', '=': 'eşittir', '<>': 'eşit değildir', '<': 'küçüktür', '>': 'büyüktür', '<=': 'küçük veya eşittir', '>=': 'büyük veya eşittir' };
        return d(n.a) + ' ' + ops[n.op] + ' ' + d(n.b);
      }
      case 'fn': {
        const def = E.funcs[U.foldKey(n.name)];
        const a = n.args.map(d);
        const has = (i) => n.args[i] && n.args[i].t !== 'missing';
        if (!def) return q(n.name) + ' (bilinmeyen fonksiyon)';
        switch (def.name) {
          case 'SUM': return a.join(', ') + ' içindeki sayıların <u>toplamı</u>';
          case 'AVERAGE': return a.join(', ') + ' içindeki sayıların <u>ortalaması</u>';
          case 'MIN': return a.join(', ') + ' içindeki <u>en küçük</u> sayı';
          case 'MAX': return a.join(', ') + ' içindeki <u>en büyük</u> sayı';
          case 'COUNT': return a.join(', ') + ' içinde <u>sayı içeren hücre adedi</u>';
          case 'COUNTA': return a.join(', ') + ' içinde <u>dolu hücre adedi</u>';
          case 'ROUND': return a[0] + ' değerini ' + (a[1] || '0') + ' basamağa <u>yuvarla</u>';
          case 'IF': return '<u>Eğer</u> ' + a[0] + ' ise → ' + (has(1) ? a[1] : 'DOĞRU') + '; <u>değilse</u> → ' + (has(2) ? a[2] : 'YANLIŞ');
          case 'IFS': { const parts = []; for (let i = 0; i + 1 < a.length; i += 2) parts.push((i ? 'değilse eğer ' : 'Eğer ') + a[i] + ' ise → ' + a[i + 1]); return parts.join('; '); }
          case 'IFERROR': return a[0] + '; <u>hata çıkarsa</u> bunun yerine ' + (has(1) ? a[1] : 'boş') + ' göster';
          case 'AND': return a.join(' <u>ve</u> ') + ' (hepsi doğruysa DOĞRU)';
          case 'OR': return a.join(' <u>veya</u> ') + ' (biri doğruysa DOĞRU)';
          case 'NOT': return a[0] + ' <u>değilse</u>';
          case 'VLOOKUP': {
            const approx = !has(3) || (n.args[3].t === 'b' && n.args[3].v) || (n.args[3].t === 'n' && n.args[3].v !== 0);
            return a[0] + ' değerini ' + a[1] + ' tablosunun <u>ilk sütununda ara</u>, bulduğun satırın ' + a[2] + '. sütunundaki değeri getir' +
              (approx ? ' <span class="x-warn">⚠ Son değer boş/DOĞRU olduğu için <b>yaklaşık</b> eşleşme yapılıyor; tablo sıralı değilse yanlış sonuç verebilir. Tam eşleşme için sona ;YANLIŞ ekleyin.</span>' : ' (tam eşleşme)');
          }
          case 'HLOOKUP': return a[0] + ' değerini ' + a[1] + ' tablosunun ilk satırında ara, ' + a[2] + '. satırdaki değeri getir';
          case 'XLOOKUP': return a[0] + ' değerini ' + a[1] + ' içinde <u>ara</u>, aynı konumdaki değeri ' + a[2] + ' içinden getir' + (has(3) ? '; bulunamazsa ' + a[3] : '');
          case 'MATCH': return a[0] + ' değerinin ' + a[1] + ' içindeki <u>sırası</u>';
          case 'INDEX': return a[0] + ' içinde ' + a[1] + '. satır' + (has(2) ? ', ' + a[2] + '. sütundaki' : 'daki') + ' değer';
          case 'SUMIF': return a[0] + ' içinde ' + a[1] + ' koşulunu sağlayan satırlar için ' + (has(2) ? a[2] : a[0]) + ' <u>toplamı</u>';
          case 'SUMIFS': { const p = []; for (let i = 1; i + 1 < a.length; i += 2) p.push(a[i] + ' = ' + a[i + 1]); return p.join(' ve ') + ' olan satırlarda ' + a[0] + ' <u>toplamı</u>'; }
          case 'COUNTIF': return a[0] + ' içinde ' + a[1] + ' koşulunu sağlayan <u>hücre sayısı</u>';
          case 'COUNTIFS': { const p = []; for (let i = 0; i + 1 < a.length; i += 2) p.push(a[i] + ' = ' + a[i + 1]); return p.join(' ve ') + ' olan <u>satır sayısı</u>'; }
          case 'AVERAGEIF': return a[0] + ' içinde ' + a[1] + ' olanların ' + (has(2) ? a[2] : '') + ' <u>ortalaması</u>';
          case 'CONCATENATE': case 'CONCAT': return a.join(' + ') + ' metinlerini <u>birleştir</u>';
          case 'TEXTJOIN': return a.slice(2).join(', ') + ' metinlerini ' + a[0] + ' ile ayırarak birleştir';
          case 'LEFT': return a[0] + ' metninin <u>ilk</u> ' + (has(1) ? a[1] : '1') + ' karakteri';
          case 'RIGHT': return a[0] + ' metninin <u>son</u> ' + (has(1) ? a[1] : '1') + ' karakteri';
          case 'MID': return a[0] + ' metninde ' + a[1] + '. karakterden başlayarak ' + a[2] + ' karakter';
          case 'LEN': return a[0] + ' metninin <u>uzunluğu</u>';
          case 'TODAY': return '<u>bugünün tarihi</u>';
          case 'NOW': return '<u>şu anki tarih ve saat</u>';
          case 'DATEDIF': return a[0] + ' ile ' + a[1] + ' arasındaki fark (' + a[2] + ' biriminde)';
          case 'FILTER': return a[1] + ' koşulunu sağlayan ' + a[0] + ' satırlarını <u>listele</u>';
          case 'UNIQUE': return a[0] + ' içindeki <u>tekrarsız</u> değerler';
          case 'SORT': return a[0] + ' aralığını <u>sırala</u>';
          case 'PMT': return a[0] + ' faizle, ' + a[1] + ' dönemde ' + a[2] + ' tutarın <u>dönemlik taksiti</u>';
          case 'SUMPRODUCT': return a.join(' × ') + ' karşılıklı çarpımlarının toplamı';
          case 'TEXT': return a[0] + ' değerini ' + a[1] + ' biçiminde metne çevir';
          case 'TRIM': return a[0] + ' metnindeki fazla boşlukları temizle';
        }
        const label = PX.Fmt.settings.locale === 'tr' && def.tr ? def.tr : def.name;
        return q(label) + '(' + a.join('; ') + ') — ' + U.escapeHtml(def.desc.replace(/\.$/, '').toLocaleLowerCase('tr'));
      }
    }
    return U.escapeHtml(unparse(n));
  }

  function explainFormula(src, ctx) {
    const p = F.parseCached(src);
    if (p.error) return { error: p.error };
    return { html: describe(p.ast, ctx) };
  }

  /** Formülü adım adım değerlendirir: en içteki fonksiyonlardan başlar */
  function steps(src, ctx) {
    const p = F.parseCached(src);
    if (p.error) return [];
    const out = [];
    const walk = (n) => {
      if (n.t === 'fn') n.args.forEach(walk);
      else if (n.t === 'bin') { walk(n.a); walk(n.b); }
      else if (n.t === 'u' || n.t === 'pct' || n.t === 'paren') walk(n.a);
      if (n.t === 'fn' || n.t === 'bin') {
        let v = E.evalNode(n, ctx);
        if (v instanceof E.RangeVal) v = v.rows === 1 && v.cols === 1 ? v.get(0, 0) : '[' + v.rows + '×' + v.cols + ' aralık]';
        else if (Array.isArray(v)) v = '[' + v.length + '×' + v[0].length + ' dizi]';
        out.push({ expr: unparse(n), value: v });
      }
    };
    walk(p.ast);
    return out.slice(-12);
  }

  /** Bu hücreye başvuran formüller (bağımlılar) */
  function dependents(sheet, r, c) {
    const out = [];
    for (const sh of PX.app.wb.sheets) {
      for (const [k, cell] of sh.cells) {
        if (cell.f === undefined) continue;
        for (const rr of F.referencedRanges(cell.f)) {
          const target = rr.ref.sheet ? E.getSheetByName(rr.ref.sheet) : sh;
          if (target !== sheet) continue;
          const ref = rr.ref;
          if (r >= Math.min(ref.r1, ref.r2) && r <= Math.max(ref.r1, ref.r2) && c >= Math.min(ref.c1, ref.c2) && c <= Math.max(ref.c1, ref.c2)) {
            out.push({ sheet: sh, r: U.keyR(k), c: U.keyC(k) });
            break;
          }
        }
        if (out.length > 50) return out;
      }
    }
    return out;
  }

  PX.Explain = { errorShort, errorHelp, explainFormula, steps, unparse, dependents, ERRORS };
})();
