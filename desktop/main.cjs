const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, session, shell } = require('electron');
const { cpSync, existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { createDirectConnect } = require('./direct-connect.cjs');
const { installMapGeneration } = require('./map-generation.cjs');
const { appImagePaths, readInstallProfile, claimAppImagePrompt, installAppImage } = require('./appimage-integration.cjs');
protocol.registerSchemesAsPrivileged(['eql-map-render','eql-atlas'].map(scheme=>({scheme,privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}})));

const appImage = process.platform === 'linux' && app.isPackaged && process.env.APPIMAGE && path.isAbsolute(process.env.APPIMAGE)
  ? process.env.APPIMAGE : null;
const flatpak = process.platform === 'linux' && app.isPackaged && existsSync('/.flatpak-info');
const mac = process.platform === 'darwin';
const macBundle = mac && app.isPackaged;
const portableRoot = appImage ? path.dirname(appImage) : app.isPackaged ? path.dirname(app.getPath('exe')) : app.getAppPath();
// Keep the portable profile path stable across the rebrand.
const profileRoot = macBundle ? path.join(app.getPath('appData'), 'EQL Map Tools') : flatpak ? app.getPath('appData') : portableRoot;
const integration = appImage ? appImagePaths(app.getPath('home'), process.env.XDG_DATA_HOME) : null;
if (integration) app.commandLine.appendSwitch('class', integration.id);
const data = (integration && appImage === integration.image && readInstallProfile(integration)) || path.join(profileRoot, 'EQLogTools-data');
const appPage = path.join(app.getAppPath(), 'EQLogTools.html');
const atlasUrl='eql-atlas://local/norrath-atlas.html?embedded=1';

function isWaypointCommand(command) {
  return /^\/waypoint -?\d{1,11}(?:\.\d{1,4})?(?:, -?\d{1,11}(?:\.\d{1,4})?){1,2}$/.test(command) && !/[\r\n]/.test(command);
}

function installAtlasProtocol() {
  protocol.handle('eql-atlas',request=>{
    const url=new URL(request.url);
    const asset=url.pathname.slice(1);
    const allowed=/^(?:norrath-atlas\.html|norrath-atlas-labels\.json|norrath-atlas-32k\.dzi|zone-exits\.json|norrath-atlas-32k_files\/\d{1,2}\/\d+_\d+\.jpeg|vendor\/openseadragon\/(?:openseadragon\.min\.js|images\/[\w-]+\.png))$/;
    if (request.method!=='GET' || url.host!=='local' || !allowed.test(asset)) return new Response(null,{status:404});
    return net.fetch(pathToFileURL(path.join(app.getAppPath(),'web',asset)).href);
  });
}
const latestRelease = 'https://github.com/andrewfblack/EQL-Map-Tools/releases/latest';

function installDirectConnect(win) {
  const requests = new Map();
  const valid = event => !win.isDestroyed() && event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === pathToFileURL(appPage).href;
  const cancelRequests = () => { for (const done of requests.values()) done({ error: 'Direct Connect stopped.' }); };
  const lan = createDirectConnect({
    store: path.join(data, 'direct-connect-pairs.json'),
    approve: async ({ label, address, signal }) => {
      const result = await dialog.showMessageBox(win, { type: 'question', title: 'Pair mobile device?',
        message: `Allow ${label} to connect?`, detail: `${address} can review exports, faction changes, sessions, maps, your latest logged location, live stats and gameplay alerts, and edit your journal, routes, spell plans, loot wishlist and camp timers.`,
        buttons: ['Deny', 'Allow'], defaultId: 0, cancelId: 0, signal });
      return result.response === 1;
    },
    request: (action, args) => new Promise(resolve => {
      if (win.isDestroyed() || requests.size >= 16) return resolve({ error: 'Desktop is busy. Try again.' });
      const id = randomUUID();
      const done = value => { clearTimeout(timer); requests.delete(id); resolve(value); };
      const timer = setTimeout(() => done({ error: 'Desktop took too long. Try again.' }), 25_000);
      requests.set(id, done);
      try { win.webContents.send('direct:request', { id, action, args }); }
      catch { done({ error: 'Desktop is unavailable.' }); }
    }),
  });
  const handlers = {
    status: () => lan.status(), start: address => lan.start(address), rotate: () => lan.rotate(),
    revoke: id => lan.revoke(id), stop: () => { lan.stop(); cancelRequests(); return lan.status(); },
    reply: ({ id, value }) => { requests.get(id)?.(value); },
  };
  for (const [name, handler] of Object.entries(handlers)) ipcMain.handle(`direct:${name}`, (event, value) => {
    if (!valid(event)) throw Error('Invalid Direct Connect request.');
    return handler(value);
  });
  win.webContents.on('render-process-gone', () => { lan.stop(); cancelRequests(); });
  win.on('closed', () => {
    lan.stop(); cancelRequests();
    for (const name of Object.keys(handlers)) ipcMain.removeHandler(`direct:${name}`);
  });
}

function installWikiImageReader() {
  ipcMain.handle('wiki:image', async (event, value) => {
    if (event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(appPage).href || typeof value !== 'string' || !wikiUrl(value)) throw new Error('Invalid request');
    const url = new URL(value);
    if (!/^\/(?:images\/|resources\/assets\/).+\.(?:png|webp|gif|jpe?g)$/i.test(url.pathname) || url.search || url.hash) throw new Error('Invalid image path');
    const limit = 8 * 1024 * 1024;
    const response = await net.fetch(url.href, { redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const type = (response.headers.get('content-type') || '').split(';', 1)[0].toLowerCase();
    if (!response.ok || !response.body || !/^image\/(?:png|jpeg|gif|webp)$/.test(type) || Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel();throw new Error('Image unavailable');
    }
    const parts = [];let size = 0;
    for await (const part of response.body) {
      size += part.length;
      if (size > limit) throw new Error('Image too large');
      parts.push(part);
    }
    return { type, bytes: Buffer.concat(parts, size) };
  });
}

function wikiUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'eqlwiki.com' && !url.username && !url.password && !url.port;
  } catch { return false; }
}

function createWindow() {
  const win = new BrowserWindow({
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : '../web/icons/icon-512.png'),
    title: app.getName(), width: 1280, height: 850,
    minWidth: 400, minHeight: 330, backgroundColor: '#10161b',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [`--eql-version=${app.getVersion()}`, ...(integration ? ['--eql-appimage'] : [])],
      backgroundThrottling: false,
    },
  });
  if (!mac) win.removeMenu();
  win.webContents.on('will-frame-navigate', event => {
    if (event.isMainFrame || event.url!==atlasUrl) event.preventDefault();
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (wikiUrl(url) || url === latestRelease) void shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  installDirectConnect(win);
  installMapGeneration({win,ipcMain,dialog,BrowserWindow,protocol,data,resources:app.isPackaged?process.resourcesPath:null,valid:event=>!win.isDestroyed() && event.sender===win.webContents &&
    event.senderFrame===win.webContents.mainFrame && event.senderFrame.url===pathToFileURL(appPage).href});
  win.loadFile(appPage).catch(() => {
    dialog.showErrorBox(app.getName(), 'Could not open the bundled page. Try downloading a fresh copy.');
    app.quit();
  });
  return win;
}

try {
  mkdirSync(data, { recursive: true });
  app.setPath('userData', data);
  app.setPath('sessionData', data);
} catch {
  dialog.showErrorBox(app.getName(), `The data folder could not be opened:\n${data}\n\n${macBundle || flatpak ? 'Check that your app profile is writable.' : 'Run the app from a writable folder.'}`);
  app.exit(1);
}

if (appImage || flatpak || macBundle) {
  const themes = path.join(data, 'themes');
  const resources = macBundle ? process.resourcesPath : path.dirname(app.getPath('exe'));
  try {if (!existsSync(themes)) cpSync(path.join(resources, 'themes'), themes, { recursive: true, force: false });}
  catch (error) {console.warn('Could not copy the example themes:', error.message);}
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(() => {
    if (mac) Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
    installAtlasProtocol();
    let installingAppImage = false;
    async function offerAppImageInstall(win, firstLaunch = false) {
      if (installingAppImage) return null;
      installingAppImage = true;
      try {
        const replace = appImage !== integration.image && !!readInstallProfile(integration);
        const current = appImage === integration.image;
        const action = firstLaunch ? (replace ? 'Move and replace' : 'Move and add to menu') : current ? 'Add launcher' : replace ? 'Replace installed copy' : 'Install AppImage';
        const choice = await dialog.showMessageBox(win, {
          type: 'question', title: 'Add EQL Map Tools to the app menu?', message: `${action}?`,
          detail: `App: ${integration.image}\nAn app-menu icon will be added for this user. Your existing profile stays in place.${firstLaunch?' The downloaded AppImage is removed only after installation succeeds.':' The original download stays in place.'}`,
          buttons: [firstLaunch?'Keep portable':'Cancel', action], defaultId: 0, cancelId: 0,
        });
        if (choice.response !== 1) return null;
        const result = await installAppImage({ source: appImage, paths: integration, profile: data, replace, move: firstLaunch,
          version: app.getVersion(), icon: path.join(__dirname, '../web/icons/icon-512.png') });
        return { message: `Added EQL Map Tools to the app menu.${firstLaunch && !result.moved?' The original download was left in place.':''} Close this window before opening it from the menu.` };
      } catch (error) {
        return { message: `Could not add EQL Map Tools to the app menu: ${error.message}` };
      } finally { installingAppImage = false; }
    }
    ipcMain.handle('appimage:install', async event => {
      if (!integration || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(appPage).href) throw Error('AppImage installation is unavailable.');
      return offerAppImageInstall(BrowserWindow.fromWebContents(event.sender));
    });
    ipcMain.handle('updates:latest', async event => {
      if (event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(appPage).href) throw Error('Invalid update request');
      const response = await fetch('https://api.github.com/repos/andrewfblack/EQL-Map-Tools/releases/latest', {
        headers: {'User-Agent':'EQL-Map-Tools'}, signal:AbortSignal.timeout(12000),
      });
      if (!response.ok) throw Error('Release check failed');
      const release = await response.json();
      if (release.draft || release.prerelease || !/^v?\d+\.\d+\.\d+$/.test(release.tag_name)) throw Error('Invalid release');
      return {version:release.tag_name.replace(/^v/,''),url:latestRelease};
    });
    ipcMain.handle('quest:copy', (event, phrase) => {
      if (event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(appPage).href ||
          typeof phrase !== 'string' || !/^[\p{L}\d][\p{L}\d '’.,!?-]{0,119}$/u.test(phrase)) throw Error('Invalid quest reply');
      clipboard.writeText(phrase);
    });
    ipcMain.handle('waypoint:copy', (event, command) => {
      if (event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(appPage).href ||
          typeof command !== 'string' || !isWaypointCommand(command)) throw Error('Invalid waypoint command');
      clipboard.writeText(command);
    });
    installWikiImageReader();
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (request, done) => {
      done({ cancel: !wikiUrl(request.url) });
    });
    const win = createWindow();
    if (integration) void claimAppImagePrompt({source:appImage, paths:integration, version:app.getVersion()}).then(async show => {
      if (!show || win.isDestroyed()) return;
      const result = await offerAppImageInstall(win, true);
      if (result && !win.isDestroyed()) await dialog.showMessageBox(win, {message:result.message, buttons:['OK']});
    }).catch(error => console.warn('Could not offer AppImage installation:', error.message));
  });
  app.on('window-all-closed', () => app.quit());
}
