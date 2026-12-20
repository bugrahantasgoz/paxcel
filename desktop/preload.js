/* Paxcel masaüstü köprüsü: sayfaya yalnızca gereken dosya işlemlerini açar */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('paxDesktop', {
  platform: process.platform,
  /** Çift tıklamayla açılan dosya (varsa): { path, name, data } */
  launchFile: () => ipcRenderer.invoke('pax:launch-file'),
  openDialog: () => ipcRenderer.invoke('pax:open-dialog'),
  saveDialog: (suggestedName, types) => ipcRenderer.invoke('pax:save-dialog', { suggestedName, types }),
  writeFile: (filePath, data) => ipcRenderer.invoke('pax:write-file', { filePath, data }),
  setDirty: (dirty) => ipcRenderer.send('pax:set-dirty', dirty),
  setTheme: (bg, fg) => ipcRenderer.send('pax:set-theme', { bg, fg }),
  newWindow: () => ipcRenderer.send('pax:new-window'),
  closeNow: () => ipcRenderer.send('pax:close-now'),
  /** Pencere kapatılırken: 'save' ya da 'discard' */
  onCloseRequest: (cb) => ipcRenderer.on('pax:close-request', (_e, mode) => cb(mode)),
});
