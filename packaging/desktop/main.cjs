// Envoltorio de escritorio (Windows, Linux y macOS).
//
// El juego es la misma pagina que en el navegador: aqui solo se abre una
// ventana sin barra de menus, se sirven los archivos desde el disco y se cierra
// todo lo que una pagina local no necesita.
//
// La sala online sigue funcionando porque sale a la red como cualquier pagina;
// lo que se bloquea es que la ventana navegue fuera del juego o abra otras.

const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');

const INDEX = path.join(__dirname, 'app', 'index.html');
let win = null;

// Un solo ejemplar: dos ventanas del mismo juego solo confunden.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
}

function create() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 420,
    backgroundColor: '#121A2E',
    title: 'Cartas Locas 3D',
    icon: path.join(__dirname, 'iconos', 'icon-512.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // La pagina no necesita Node ni acceso al sistema: solo dibuja.
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,   // una partida sigue aunque pierda el foco
    },
  });

  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => win.show());
  win.loadFile(INDEX);

  // Nada de ventanas nuevas: si el juego ofrece un enlace, lo abre el navegador.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Y nada de salir del juego dentro de la ventana.
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); }
  });

  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  create();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) create(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
