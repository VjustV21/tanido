// Ventana de Tañido para el escritorio. El juego es el mismo index.html de la versión web.
const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, session } = require('electron');
const { mkdirSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

/** Portátil: las partidas viven junto al ejecutable. Si ahí no se puede escribir, donde diga el sistema. */
function home() {
  const dir = path.join(path.dirname(process.execPath), 'Partidas');
  try {
    mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.prueba');
    writeFileSync(probe, '');
    rmSync(probe);
    return dir;
  } catch {
    return path.join(app.getPath('appData'), 'Tanido');
  }
}
app.setPath('userData', home());
app.setAppUserModelId('tanido.juego');
// Nada sale del equipo: ni el juego ni Chromium resuelven ningún nombre.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('disable-background-networking');
// Con dos tarjetas gráficas, la buena. Y sonido desde el primer botón, también con mando.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win = null;
const page = path.join(__dirname, 'index.html');

function open() {
  const own = pathToFileURL(page).href;
  const { defaultSession: ses } = session;
  ses.webRequest.onBeforeRequest(({ url }, done) => done({ cancel: !(url.startsWith(own) || /^(data|blob):/.test(url)) }));
  const allowed = new Set(['pointerLock', 'fullscreen']);
  ses.setPermissionRequestHandler((_, what, done) => done(allowed.has(what)));
  ses.setPermissionCheckHandler((_, what) => allowed.has(what));
  Menu.setApplicationMenu(null);

  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360, fullscreen: true, show: false, title: 'Tañido', backgroundColor: '#0b0a1a',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), spellcheck: false },
  });
  const { webContents: web } = win;
  web.setWindowOpenHandler(() => ({ action: 'deny' }));
  web.on('will-navigate', (e) => e.preventDefault());
  web.on('before-input-event', (e, key) => {
    if (key.type !== 'keyDown' || key.key !== 'F11') return;
    e.preventDefault();
    if (!key.isAutoRepeat) win.setFullScreen(!win.isFullScreen());
  });
  win.once('ready-to-show', () => win.show());
  // Lo guardado llega al disco antes de cerrar, no unos segundos después.
  win.on('close', () => ses.flushStorageData());
  // Jugando con mando, el sistema cree que no hay nadie y apagaría la pantalla.
  powerSaveBlocker.start('prevent-display-sleep');
  win.loadFile(page);
}

// Dos ventanas a la vez se pisarían las partidas.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  ipcMain.on('salir', () => win?.close());
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(open);
}
