const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('eqDesktop', {
  version: process.argv.find(arg => arg.startsWith('--eql-version='))?.split('=')[1],
  installAppImage: process.argv.includes('--eql-appimage') ? () => ipcRenderer.invoke('appimage:install') : undefined,
  latestRelease: () => ipcRenderer.invoke('updates:latest'),
  copyQuestReply: phrase => ipcRenderer.invoke('quest:copy', phrase),
  copyWaypoint: command => ipcRenderer.invoke('waypoint:copy', command),
  wikiImage: url => ipcRenderer.invoke('wiki:image', url),
  maps: {
    install: () => ipcRenderer.invoke('maps:install'),
    installStatus: callback => ipcRenderer.on('maps:installStatus', (_event, text) => callback(text)),
    generate: keepModels => ipcRenderer.invoke('maps:generate', keepModels === true),
    hasBundled: () => ipcRenderer.invoke('maps:hasBundled'),
    cancel: () => ipcRenderer.invoke('maps:cancel'),
    list: () => ipcRenderer.invoke('maps:list'),
    png: zone => ipcRenderer.invoke('maps:png', zone),
    resetConverter: () => ipcRenderer.invoke('maps:resetConverter'),
    progress: callback => ipcRenderer.on('maps:progress', (_event, value) => callback(value)),
  },
  direct: {
    status: () => ipcRenderer.invoke('direct:status'),
    start: address => ipcRenderer.invoke('direct:start', address),
    stop: () => ipcRenderer.invoke('direct:stop'),
    rotate: () => ipcRenderer.invoke('direct:rotate'),
    revoke: id => ipcRenderer.invoke('direct:revoke', id),
    listen: callback => {
      ipcRenderer.on('direct:request', async (_event, { id, action, args }) => {
        let value;
        try { value = await callback(action, args); }
        catch { value = { error: 'The desktop could not complete the request.' }; }
        await ipcRenderer.invoke('direct:reply', { id, value }).catch(() => {});
      });
    },
  },
});
