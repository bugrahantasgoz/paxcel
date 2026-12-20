/* Paxcel — hazır şablonlar */
(function () {
  'use strict';
  const PX = window.PX;
  const U = PX.U;

  const HEAD = { b: true, bg: '#1a73e8', fc: '#ffffff', va: 'middle' };
  const TL = '#,##0.00 "₺"';

  function put(wb, sh, rows, r0 = 0, c0 = 0) {
    rows.forEach((row, i) => row.forEach((v, j) => {
      if (v === null || v === undefined) return;
      if (typeof v === 'number') wb.setCell(sh, r0 + i, c0 + j, { v });
      else wb.input(sh, r0 + i, c0 + j, v);
    }));
  }
  function style(wb, sh, a1, st) { wb.patchStyle(sh, U.parseRange(a1), st); }
  function widths(sh, arr) { arr.forEach((w, i) => (sh.colW[i] = w)); sh.invalidate(); }
  function cf(sh, a1, type, extra) { sh.condFormats.push(Object.assign({ id: U.uid(), range: U.parseRange(a1), type }, extra)); }

  const list = [
    { id: 'budget', icon: 'wallet', title: 'Aylık bütçe', desc: 'Gelir ve giderleri planla, gerçekleşenle karşılaştır, farkı renklerle gör.' },
    { id: 'stock', icon: 'package', title: 'Stok takibi', desc: 'Ürünler, kritik stok uyarısı, stok değeri ve kategori açılır listesi.' },
    { id: 'grades', icon: 'graduation-cap', title: 'Not çizelgesi', desc: 'Vize/final ağırlıklı ortalama, harf notu ve geçti/kaldı durumu.' },
    { id: 'sales', icon: 'chart-no-axes-combined', title: 'Satış verisi', desc: 'Özet tablo, filtre ve grafik denemek için hazır örnek satış kayıtları.' },
  ];

  function build(id) {
    const wb = new PX.Workbook();
    const sh = wb.sheet;
    if (id === 'budget') {
      sh.name = 'Bütçe';
      wb.props.title = 'Aylık bütçe';
      put(wb, sh, [
        ['Aylık Bütçe'],
        [],
        ['Kalem', 'Tür', 'Planlanan', 'Gerçekleşen', 'Fark', 'Pay'],
        ['Maaş', 'Gelir', 45000, 45000],
        ['Ek gelir', 'Gelir', 5000, 6200],
        ['Kira', 'Gider', 15000, 15000],
        ['Market', 'Gider', 8000, 9150],
        ['Faturalar', 'Gider', 3500, 3240],
        ['Ulaşım', 'Gider', 2500, 2780],
        ['Eğlence', 'Gider', 3000, 1900],
        ['Birikim', 'Gider', 10000, 10000],
      ]);
      for (let r = 3; r <= 10; r++) {
        wb.input(sh, r, 4, `=EĞER(B${r + 1}="Gelir";D${r + 1}-C${r + 1};C${r + 1}-D${r + 1})`);
        wb.input(sh, r, 5, `=D${r + 1}/ETOPLA($B$4:$B$11;B${r + 1};$D$4:$D$11)`);
      }
      put(wb, sh, [['Toplam gelir'], ['Toplam gider'], ['Kalan']], 12, 0);
      wb.input(sh, 12, 3, '=ETOPLA(B4:B11;"Gelir";D4:D11)');
      wb.input(sh, 13, 3, '=ETOPLA(B4:B11;"Gider";D4:D11)');
      wb.input(sh, 14, 3, '=D13-D14');
      style(wb, sh, 'A1', { b: true, fs: 18, fc: '#1a73e8' });
      style(wb, sh, 'A3:F3', HEAD);
      style(wb, sh, 'C4:E11', { nf: TL });
      style(wb, sh, 'F4:F11', { nf: '0.0%' });
      style(wb, sh, 'D13:D15', { nf: TL, b: true });
      style(wb, sh, 'A13:A15', { b: true });
      style(wb, sh, 'A15:D15', { bd: { t: 'medium|#1a73e8' }, b: true });
      cf(sh, 'E4:E11', 'lt', { v1: '0', style: { bg: '#fce8e6', fc: '#c5221f' } });
      cf(sh, 'E4:E11', 'gt', { v1: '0', style: { bg: '#e6f4ea', fc: '#137333' } });
      cf(sh, 'F4:F11', 'bar');
      sh.validations.push({ range: U.parseRange('B4:B40'), type: 'list', list: ['Gelir', 'Gider'], msg: 'Gelir ya da Gider seçin' });
      widths(sh, [150, 80, 120, 120, 110, 90]);
      sh.rowH[0] = 36;
      sh.freeze = { r: 3, c: 0 };
      sh.charts.push({ id: U.uid(), type: 'column', range: U.parseRange('A3:A11'), sheet: null, title: 'Planlanan ve gerçekleşen', x: 700, y: 24, w: 460, h: 300 });
      sh.charts[0].range = { r1: 2, c1: 0, r2: 10, c2: 3 };
    } else if (id === 'stock') {
      sh.name = 'Stok';
      wb.props.title = 'Stok takibi';
      put(wb, sh, [
        ['Kod', 'Ürün', 'Kategori', 'Stok', 'Kritik seviye', 'Birim fiyat', 'Stok değeri', 'Durum'],
        ['P-001', 'Kablosuz mouse', 'Elektronik', 42, 15, 349.9],
        ['P-002', 'Mekanik klavye', 'Elektronik', 8, 10, 1299],
        ['P-003', 'A4 kağıt (500)', 'Kırtasiye', 120, 40, 189.5],
        ['P-004', 'Tükenmez kalem', 'Kırtasiye', 25, 50, 12.75],
        ['P-005', 'Masa lambası', 'Ev', 14, 5, 459],
        ['P-006', 'USB-C kablo', 'Elektronik', 3, 20, 99.9],
        ['P-007', 'Not defteri', 'Kırtasiye', 65, 30, 45],
        ['P-008', 'Kupa', 'Ev', 30, 10, 120],
      ]);
      for (let r = 1; r <= 8; r++) {
        wb.input(sh, r, 6, `=D${r + 1}*F${r + 1}`);
        wb.input(sh, r, 7, `=EĞER(D${r + 1}<E${r + 1};"Sipariş ver";"Yeterli")`);
      }
      put(wb, sh, [['Toplam stok değeri']], 10, 5);
      wb.input(sh, 10, 6, '=TOPLA(G2:G9)');
      style(wb, sh, 'A1:H1', HEAD);
      style(wb, sh, 'F2:G9', { nf: TL });
      style(wb, sh, 'F11:G11', { b: true });
      style(wb, sh, 'G11', { nf: TL, bd: { t: 'medium|#1a73e8' } });
      cf(sh, 'H2:H9', 'contains', { v1: 'Sipariş', style: { bg: '#fce8e6', fc: '#c5221f', b: true } });
      cf(sh, 'D2:D9', 'bar');
      sh.validations.push({ range: U.parseRange('C2:C200'), type: 'list', list: ['Elektronik', 'Kırtasiye', 'Ev', 'Diğer'] });
      sh.validations.push({ range: U.parseRange('D2:D200'), type: 'integer', min: '0', msg: 'Stok 0 veya daha büyük bir tam sayı olmalı' });
      sh.filter = { range: U.parseRange('A1:H9'), criteria: {} };
      widths(sh, [70, 160, 110, 70, 100, 110, 120, 110]);
      sh.freeze = { r: 1, c: 0 };
    } else if (id === 'grades') {
      sh.name = 'Notlar';
      wb.props.title = 'Not çizelgesi';
      const names = ['Ayşe Yılmaz', 'Mehmet Kaya', 'Zeynep Demir', 'Can Öztürk', 'Elif Şahin', 'Burak Çelik', 'Selin Arslan', 'Emre Koç', 'Deniz Aydın', 'Ece Yıldız'];
      const vize = [78, 45, 92, 60, 85, 38, 70, 55, 88, 64];
      const fin = [82, 50, 95, 48, 90, 42, 75, 62, 79, 71];
      put(wb, sh, [['Öğrenci', 'Vize (%40)', 'Final (%60)', 'Ortalama', 'Harf', 'Durum']]);
      names.forEach((n, i) => {
        const r = i + 2;
        put(wb, sh, [[n, vize[i], fin[i]]], i + 1, 0);
        wb.input(sh, i + 1, 3, `=YUVARLA(B${r}*0,4+C${r}*0,6;1)`);
        wb.input(sh, i + 1, 4, `=ÇOKEĞER(D${r}>=85;"AA";D${r}>=75;"BA";D${r}>=65;"BB";D${r}>=55;"CB";D${r}>=50;"CC";DOĞRU;"FF")`);
        wb.input(sh, i + 1, 5, `=EĞER(D${r}>=50;"Geçti";"Kaldı")`);
      });
      put(wb, sh, [['Sınıf ortalaması'], ['En yüksek'], ['Geçen öğrenci']], 12, 0);
      wb.input(sh, 12, 3, '=ORTALAMA(D2:D11)');
      wb.input(sh, 13, 3, '=MAK(D2:D11)');
      wb.input(sh, 14, 3, '=EĞERSAY(F2:F11;"Geçti")');
      style(wb, sh, 'A1:F1', HEAD);
      style(wb, sh, 'D2:D11', { nf: '0.0', b: true });
      style(wb, sh, 'D13', { nf: '0.0' });
      style(wb, sh, 'E2:F11', { ha: 'center' });
      style(wb, sh, 'A13:A15', { b: true });
      cf(sh, 'D2:D11', 'scale');
      cf(sh, 'F2:F11', 'eq', { v1: 'Kaldı', style: { fc: '#c5221f', b: true } });
      sh.validations.push({ range: U.parseRange('B2:C100'), type: 'number', min: '0', max: '100', msg: 'Not 0 ile 100 arasında olmalı' });
      widths(sh, [150, 90, 90, 90, 60, 80]);
      sh.freeze = { r: 1, c: 1 };
    } else if (id === 'sales') {
      sh.name = 'Satışlar';
      wb.props.title = 'Satış verisi';
      const regions = ['Marmara', 'Ege', 'İç Anadolu', 'Akdeniz', 'Karadeniz'];
      const reps = ['Ali', 'Buse', 'Cem', 'Derya', 'Efe', 'Fatma'];
      const prods = [['Laptop', 24999], ['Tablet', 11499], ['Telefon', 18999], ['Kulaklık', 1899], ['Monitör', 6499]];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      put(wb, sh, [['Tarih', 'Bölge', 'Temsilci', 'Ürün', 'Adet', 'Birim fiyat', 'Tutar']]);
      const base = U.dateToSerial(2026, 1, 5);
      for (let i = 0; i < 60; i++) {
        const p = prods[Math.floor(rnd() * prods.length)];
        const r = i + 1;
        wb.setCell(sh, r, 0, { v: base + Math.floor(i * 5.8), st: { nf: 'dd.mm.yyyy' } });
        put(wb, sh, [[regions[Math.floor(rnd() * regions.length)], reps[Math.floor(rnd() * reps.length)], p[0], 1 + Math.floor(rnd() * 12), p[1]]], r, 1);
        wb.input(sh, r, 6, `=E${r + 1}*F${r + 1}`);
      }
      style(wb, sh, 'A1:G1', HEAD);
      style(wb, sh, 'F2:G61', { nf: TL });
      sh.filter = { range: U.parseRange('A1:G61'), criteria: {} };
      widths(sh, [100, 110, 100, 100, 70, 120, 130]);
      sh.freeze = { r: 1, c: 0 };
      const s2 = new PX.Sheet('Bölge özeti');
      wb.sheets.push(s2);
      put(wb, s2, [['Bölge', 'Toplam satış', 'Satış adedi', 'Ortalama sepet']]);
      regions.forEach((rg, i) => {
        const r = i + 2;
        put(wb, s2, [[rg]], i + 1, 0);
        wb.input(s2, i + 1, 1, `=ETOPLA(Satışlar!B:B;A${r};Satışlar!G:G)`);
        wb.input(s2, i + 1, 2, `=EĞERSAY(Satışlar!B:B;A${r})`);
        wb.input(s2, i + 1, 3, `=EĞERHATA(B${r}/C${r};0)`);
      });
      style(wb, s2, 'A1:D1', HEAD);
      style(wb, s2, 'B2:B6', { nf: TL });
      style(wb, s2, 'D2:D6', { nf: TL });
      widths(s2, [120, 140, 100, 140]);
      s2.charts.push({ id: U.uid(), type: 'bar', range: { r1: 0, c1: 0, r2: 5, c2: 1 }, sheet: null, title: 'Bölgelere göre satış', x: 540, y: 0, w: 440, h: 280 });
    }
    PX.E.wb = wb;
    PX.E.recalc();
    wb.dirty = false;
    return wb;
  }

  PX.Templates = { list, build };
})();
