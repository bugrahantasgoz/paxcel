/* Paxcel masaüstü uygulaması (Electron ana süreç)
 * - Uygulama dosyalarını paxcel://app/ adresinden sunar (IndexedDB ve localStorage kalıcı olsun diye)
 * - Çift tıklanan dosyayı açar; uygulama açıkken başka dosyaya tıklanırsa yeni pencerede açar
 * - Yerel aç/kaydet pencereleri, kapatırken "kaydedilsin mi?" sorusu */
const { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const OPENABLE = /\.(paxcel|xlsx|xlsm|xls|ods|csv|tsv|txt)$/i;
const SELFTEST = process.env.PAXCEL_SELFTEST === '1';

protocol.registerSchemesAsPrivileged([
  { scheme: 'paxcel', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

if (!SELFTEST && !app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

/** Komut satırında verilen dosyaları bulur (çift tıklama ile açılış) */
function filesFromArgv(argv) {
  return argv.slice(1).filter((a) => !a.startsWith('-') && OPENABLE.test(a)).map((a) => path.resolve(a));
}

async function readForRenderer(p) {
  const data = await fs.readFile(p);
  return { path: p, name: path.basename(p), data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

const state = new Map(); // webContents.id -> { pendingFile, dirty, forceClose }

function createWindow(filePath) {
  const dark = nativeTheme.shouldUseDarkColors;
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 720,
    minHeight: 480,
    show: !SELFTEST, // hemen göster: gizli pencerede grafikler yanlış boyutlanır
    title: 'Paxcel',
    icon: path.join(ROOT, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon-512.png'),
    backgroundColor: dark ? '#1b1d21' : '#ffffff',
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : { color: dark ? '#1b1d21' : '#ffffff', symbolColor: dark ? '#e6e8eb' : '#1f2328', height: 44 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  state.set(win.webContents.id, { pendingFile: filePath || null, dirty: false, forceClose: false });

  // pencerenin dışına açılan bağlantılar varsayılan tarayıcıda açılır
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('paxcel://app/')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  const id = win.webContents.id;
  win.on('close', (e) => {
    const st = state.get(id);
    if (!st || st.forceClose || !st.dirty) return;
    e.preventDefault();
    const name = win.getTitle().replace(/^•\s*/, '').replace(/\s+—\s+Paxcel$/, '');
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: 'Paxcel',
      message: `"${name}" dosyasındaki değişiklikler kaydedilsin mi?`,
      detail: 'Kaydetmezseniz değişiklikleriniz kaybolur.',
      buttons: ['Kaydet', 'Kaydetme', 'İptal'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (r === 0) win.webContents.send('pax:close-request', 'save');
    else if (r === 1) win.webContents.send('pax:close-request', 'discard');
  });
  win.on('closed', () => state.delete(id));

  win.loadURL('paxcel://app/index.html');
  return win;
}

function senderWindow(e) { return BrowserWindow.fromWebContents(e.sender); }
function toFilters(types) {
  return (types || []).map((t) => ({ name: t.description, extensions: Object.values(t.accept).flat().map((x) => x.replace(/^\./, '')) }));
}

/* ---------- renderer ile iletişim ---------- */
ipcMain.handle('pax:launch-file', async (e) => {
  const st = state.get(e.sender.id);
  if (!st || !st.pendingFile) return null;
  const p = st.pendingFile;
  st.pendingFile = null;
  try { return await readForRenderer(p); } catch (err) { return { error: err.message, path: p }; }
});

ipcMain.handle('pax:open-dialog', async (e) => {
  const r = await dialog.showOpenDialog(senderWindow(e), {
    title: 'Dosya aç',
    properties: ['openFile'],
    filters: [
      { name: 'Tablolar', extensions: ['paxcel', 'xlsx', 'xlsm', 'xls', 'ods', 'csv', 'tsv', 'txt'] },
      { name: 'Paxcel çalışma kitabı', extensions: ['paxcel'] },
      { name: 'Excel', extensions: ['xlsx', 'xlsm', 'xls'] },
      { name: 'Tüm dosyalar', extensions: ['*'] },
    ],
  });
  if (r.canceled || !r.filePaths.length) return null;
  app.addRecentDocument(r.filePaths[0]);
  return readForRenderer(r.filePaths[0]);
});

ipcMain.handle('pax:save-dialog', async (e, { suggestedName, types }) => {
  const r = await dialog.showSaveDialog(senderWindow(e), {
    title: 'Farklı kaydet',
    defaultPath: path.join(app.getPath('documents'), suggestedName || 'Adsız.paxcel'),
    filters: toFilters(types),
  });
  return r.canceled || !r.filePath ? null : r.filePath;
});

ipcMain.handle('pax:write-file', async (e, { filePath, data }) => {
  await fs.writeFile(filePath, Buffer.from(data));
  if (/\.paxcel$/i.test(filePath)) app.addRecentDocument(filePath);
  return { path: filePath, name: path.basename(filePath) };
});

ipcMain.on('pax:set-dirty', (e, dirty) => {
  const st = state.get(e.sender.id);
  if (st) st.dirty = !!dirty;
});

ipcMain.on('pax:close-now', (e) => {
  const st = state.get(e.sender.id);
  if (st) st.forceClose = true;
  const win = senderWindow(e);
  if (win) win.close();
});

ipcMain.on('pax:set-theme', (e, { bg, fg }) => {
  const win = senderWindow(e);
  if (win && process.platform !== 'darwin' && win.setTitleBarOverlay) win.setTitleBarOverlay({ color: bg, symbolColor: fg });
  if (win) win.setBackgroundColor(bg);
});

ipcMain.on('pax:new-window', () => createWindow(null));

/* ---------- uygulama yaşam döngüsü ---------- */
app.on('second-instance', (_e, argv) => {
  const files = filesFromArgv(argv);
  if (files.length) files.forEach((f) => createWindow(f));
  else {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); } else createWindow(null);
  }
});

// macOS: Finder'dan dosya açma
const macPending = [];
app.on('open-file', (e, p) => {
  e.preventDefault();
  if (app.isReady()) createWindow(p); else macPending.push(p);
});

app.whenReady().then(async () => {
  protocol.handle('paxcel', (req) => {
    const { pathname } = new URL(req.url);
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
    const full = path.normalize(path.join(ROOT, rel));
    if (!full.startsWith(ROOT)) return new Response('Yasak', { status: 403 });
    return net.fetch(pathToFileURL(full).toString());
  });
  // Store (MSIX) sürümünde kimliği paket belirler; elle değiştirmek görev çubuğu gruplamasını bozar.
  if (!process.windowsStore) app.setAppUserModelId('com.paxcel.app');

  if (SELFTEST) return require('./selftest')(createWindow, filesFromArgv(process.argv)[0]);

  const files = [...filesFromArgv(process.argv), ...macPending];
  if (files.length) files.forEach((f) => createWindow(f));
  else createWindow(null);

  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(null); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
