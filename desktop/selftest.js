/* Geliştirici kontrolü: PAXCEL_SELFTEST=1 ile çalıştırılır.
 * Pencereyi gizli açar, verilen dosyayı yükler, kaydet/aç döngüsünü dener,
 * ekran görüntüsünü selftest.png olarak yazar ve sonucu konsola basar. */
const { app } = require('electron');
const fs = require('fs/promises');
const path = require('path');

module.exports = async function selftest(createWindow, file) {
  const out = process.env.PAXCEL_SELFTEST_OUT || path.join(app.getPath('temp'), 'paxcel-selftest');
  await fs.mkdir(out, { recursive: true });
  const win = createWindow(file || null);
  const wc = win.webContents;
  const errors = [];
  wc.on('console-message', (e) => { const lvl = e.level ?? e; if (lvl === 'error' || lvl === 3) errors.push(e.message); });
  await new Promise((r) => wc.once('did-finish-load', r));
  win.setSize(1400, 900);
  win.showInactive();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(2500);
  const result = await wc.executeJavaScript(`(async () => {
    const app = PX.app, sh = app.wb.sheet;
    const r = { desktop: document.documentElement.classList.contains('desktop'), bridge: !!window.paxDesktop,
      title: document.title, fileName: app.fileName, sheets: app.wb.sheets.map(s => s.name),
      a1: sh.displayValue(0, 0), libs: { xlsx: !!window.XLSX, chart: !!window.Chart, lucide: !!window.lucide } };
    if (!app.fileName) {
      // dosyasız açılış: örnek şablonu kaydetme köprüsüyle diske yaz (ikinci çalıştırmada açılır)
      document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
      app.setWorkbook(PX.Templates.build('budget'));
      const h = await PX.IO.saveBlob(await PX.IO.toPaxcel(app.wb), 'x.paxcel', PX.IO.TYPES.paxcel, { desktopPath: ${JSON.stringify(path.join(out, 'Ornek butce.paxcel'))} });
      r.wrote = h && h.desktopPath;
    }
    return r;
  })()`);
  win.setSize(1400, 900);
  win.showInactive();
  await wait(800);
  const img = await wc.capturePage();
  await fs.writeFile(path.join(out, 'selftest.png'), img.toPNG());
  win.hide();
  console.log('PAXCEL_SELFTEST ' + JSON.stringify({ ...result, errors }));
  app.exit(0);
};
