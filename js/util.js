/* Paxcel — ortak yardımcılar */
(function () {
  'use strict';
  const PX = (window.PX = window.PX || {});

  const MAX_ROWS = 1048576;
  const MAX_COLS = 16384;

  function colName(c) {
    let s = '';
    c = c + 1;
    while (c > 0) {
      const m = (c - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      c = Math.floor((c - 1) / 26);
    }
    return s;
  }

  function colIndex(name) {
    let n = 0;
    name = name.toUpperCase();
    for (let i = 0; i < name.length; i++) n = n * 26 + (name.charCodeAt(i) - 64);
    return n - 1;
  }

  const key = (r, c) => r * MAX_COLS + c;
  const keyR = (k) => Math.floor(k / MAX_COLS);
  const keyC = (k) => k % MAX_COLS;

  function addr(r, c, absR, absC) {
    return (absC ? '$' : '') + colName(c) + (absR ? '$' : '') + (r + 1);
  }

  function rangeAddr(rg) {
    if (rg.r1 === rg.r2 && rg.c1 === rg.c2) return addr(rg.r1, rg.c1);
    return addr(rg.r1, rg.c1) + ':' + addr(rg.r2, rg.c2);
  }

  function parseAddr(s) {
    const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(s.trim());
    if (!m) return null;
    return { r: parseInt(m[2], 10) - 1, c: colIndex(m[1]) };
  }

  function parseRange(s) {
    s = s.trim();
    const parts = s.split(':');
    const a = parseAddr(parts[0]);
    if (!a) return null;
    const b = parts[1] ? parseAddr(parts[1]) : a;
    if (!b) return null;
    return normRange({ r1: a.r, c1: a.c, r2: b.r, c2: b.c });
  }

  function normRange(rg) {
    return {
      r1: Math.min(rg.r1, rg.r2),
      c1: Math.min(rg.c1, rg.c2),
      r2: Math.max(rg.r1, rg.r2),
      c2: Math.max(rg.c1, rg.c2),
    };
  }

  const inRange = (rg, r, c) => r >= rg.r1 && r <= rg.r2 && c >= rg.c1 && c <= rg.c2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  // Excel seri tarihleri (1900 sistemi)
  const EPOCH = Date.UTC(1899, 11, 30);
  function dateToSerial(y, m, d, hh = 0, mm = 0, ss = 0) {
    return (Date.UTC(y, m - 1, d, hh, mm, ss) - EPOCH) / 86400000;
  }
  function serialToDate(serial) {
    const ms = Math.round(serial * 86400000) + EPOCH;
    return new Date(ms);
  }
  function serialParts(serial) {
    const d = serialToDate(serial);
    return {
      y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
      hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(),
      dow: d.getUTCDay(),
    };
  }
  function todaySerial() {
    const n = new Date();
    return dateToSerial(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }
  function nowSerial() {
    const n = new Date();
    return dateToSerial(n.getFullYear(), n.getMonth() + 1, n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds());
  }

  // Türkçe büyük harf + ASCII katlama (eğer -> EGER), fonksiyon adı eşleştirmede kullanılır
  function foldKey(s) {
    return s
      .toUpperCase()
      .replace(/İ/g, 'I').replace(/Ğ/g, 'G').replace(/Ü/g, 'U')
      .replace(/Ş/g, 'S').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  }

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function debounce(fn, ms) {
    let t;
    return function (...a) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, a), ms);
    };
  }

  function deepClone(o) {
    return o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  }

  PX.U = {
    MAX_ROWS, MAX_COLS, colName, colIndex, key, keyR, keyC, addr, rangeAddr, parseAddr, parseRange,
    normRange, inRange, clamp, escapeHtml, dateToSerial, serialToDate, serialParts, todaySerial,
    nowSerial, foldKey, uid, debounce, deepClone,
  };
})();
