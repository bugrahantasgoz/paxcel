/* SVG simgelerden Windows simgelerini ve Microsoft Store görsellerini üretir: npm run icons
 *   icons/icon.svg        -> build/icon.ico, icons/icon.ico (uygulama)
 *   icons/paxcel-file.svg -> build/paxcel-file.ico (.paxcel dosya simgesi)
 *   icons/icon.svg        -> build/appx/*.png (Store paketi karoları ve logoları) */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

/* Store paketi görselleri. fill: simgenin kısa kenara oranı (geri kalanı saydam boşluk). */
const APPX = [];
for (const scale of [100, 125, 150, 200, 400]) {
  const k = scale / 100;
  APPX.push({ name: `StoreLogo.scale-${scale}.png`, w: 50 * k, h: 50 * k, fill: 1 });
  APPX.push({ name: `Square44x44Logo.scale-${scale}.png`, w: 44 * k, h: 44 * k, fill: 1 });
  APPX.push({ name: `Square150x150Logo.scale-${scale}.png`, w: 150 * k, h: 150 * k, fill: 0.6 });
  APPX.push({ name: `Wide310x150Logo.scale-${scale}.png`, w: 310 * k, h: 150 * k, fill: 0.6 });
  APPX.push({ name: `SmallTile.scale-${scale}.png`, w: 71 * k, h: 71 * k, fill: 0.6 });
  APPX.push({ name: `LargeTile.scale-${scale}.png`, w: 310 * k, h: 310 * k, fill: 0.5 });
}
/* Görev çubuğu ve Başlat listesi için hedef boyutlar (arka plaksız olanlar dahil). */
for (const t of [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256]) {
  APPX.push({ name: `Square44x44Logo.targetsize-${t}.png`, w: t, h: t, fill: 1 });
  APPX.push({ name: `Square44x44Logo.targetsize-${t}_altform-unplated.png`, w: t, h: t, fill: 1 });
  APPX.push({ name: `Square44x44Logo.targetsize-${t}_altform-lightunplated.png`, w: t, h: t, fill: 1 });
}

function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(size >= 256 ? 0 : size, o);
    head.writeUInt8(size >= 256 ? 0 : size, o + 1);
    head.writeUInt8(0, o + 2);
    head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(buf.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.buf)]);
}

/* SVG'yi w×h tuvalin ortasına, kısa kenarın fill oranında çizer ve PNG döndürür. */
async function png(win, svgPath, w, h, fill = 1) {
  const svg = fs.readFileSync(svgPath, 'utf8');
  const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  w = Math.round(w); h = Math.round(h);
  const s = Math.round(Math.min(w, h) * fill);
  const dataUrl = await win.webContents.executeJavaScript(`new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = ${w}; c.height = ${h};
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, ${Math.floor((w - s) / 2)}, ${Math.floor((h - s) / 2)}, ${s}, ${s});
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => rej(new Error('SVG yüklenemedi'));
    img.src = ${JSON.stringify(url)};
  })`);
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function icoFrom(win, svgPath) {
  const out = [];
  for (const size of ICO_SIZES) out.push({ size, buf: await png(win, svgPath, size, size) });
  return ico(out);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<meta charset=utf-8><body></body>');
  const appSvg = path.join(ROOT, 'icons', 'icon.svg');
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
  const appIcon = await icoFrom(win, appSvg);
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.ico'), appIcon);
  fs.writeFileSync(path.join(ROOT, 'icons', 'icon.ico'), appIcon);
  fs.writeFileSync(path.join(ROOT, 'build', 'paxcel-file.ico'), await icoFrom(win, path.join(ROOT, 'icons', 'paxcel-file.svg')));

  const appxDir = path.join(ROOT, 'build', 'appx');
  fs.rmSync(appxDir, { recursive: true, force: true });
  fs.mkdirSync(appxDir, { recursive: true });
  for (const a of APPX) fs.writeFileSync(path.join(appxDir, a.name), await png(win, appSvg, a.w, a.h, a.fill));

  console.log(`Simgeler yazıldı: build/icon.ico, icons/icon.ico, build/paxcel-file.ico ve build/appx/ altında ${APPX.length} Store görseli`);
  app.exit(0);
});
