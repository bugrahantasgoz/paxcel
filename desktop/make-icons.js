/* SVG simgelerden Windows .ico dosyaları üretir: npm run icons
 *   icons/icon.svg        -> build/icon.ico, icons/icon.ico (uygulama)
 *   icons/paxcel-file.svg -> build/paxcel-file.ico (.paxcel dosya simgesi) */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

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

async function render(win, svgPath) {
  const svg = fs.readFileSync(svgPath, 'utf8');
  const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const out = [];
  for (const size of SIZES) {
    const dataUrl = await win.webContents.executeJavaScript(`new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = ${size};
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, ${size}, ${size});
        res(c.toDataURL('image/png'));
      };
      img.onerror = () => rej(new Error('SVG yüklenemedi'));
      img.src = ${JSON.stringify(url)};
    })`);
    out.push({ size, buf: Buffer.from(dataUrl.split(',')[1], 'base64') });
  }
  return out;
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<meta charset=utf-8><body></body>');
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
  const appIcon = ico(await render(win, path.join(ROOT, 'icons', 'icon.svg')));
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.ico'), appIcon);
  fs.writeFileSync(path.join(ROOT, 'icons', 'icon.ico'), appIcon);
  fs.writeFileSync(path.join(ROOT, 'build', 'paxcel-file.ico'), ico(await render(win, path.join(ROOT, 'icons', 'paxcel-file.svg'))));
  console.log('Simgeler yazıldı: build/icon.ico, icons/icon.ico, build/paxcel-file.ico');
  app.exit(0);
});
