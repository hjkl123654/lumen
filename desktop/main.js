import { app, BrowserWindow, globalShortcut, Menu, nativeImage, Tray } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLumenServer } from '../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TRAY_ICON_PATH = path.resolve(__dirname, '..', 'extension', 'icons', 'icon-48.png');
const WINDOW_ICON_PATH = path.resolve(__dirname, '..', 'extension', 'icons', 'icon-128.png');

let mainWindow = null;
let tray = null;
let lumen = null;
let isQuitting = false;

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  let img = nativeImage.createFromPath(TRAY_ICON_PATH);
  if (img.isEmpty()) {
    img = nativeImage.createFromPath(WINDOW_ICON_PATH);
  }
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Lumen — Local-first AI second brain');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show Lumen',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('click', toggleWindow);
}

async function createMainWindow() {
  lumen = await startLumenServer({
    port: 0,
    openBrowser: false,
    autoIndex: true,
    watch: true,
  });

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 760,
    minHeight: 520,
    title: 'Lumen',
    icon: WINDOW_ICON_PATH,
    backgroundColor: '#0B0B1A',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  await mainWindow.loadURL(lumen.url);

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  globalShortcut.register('CommandOrControl+Shift+Space', toggleWindow);
  createTray();
}

app.whenReady().then(createMainWindow).catch((err) => {
  console.error('Failed to start Lumen desktop:', err);
  app.quit();
});

app.on('before-quit', async (event) => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  if (lumen) {
    event.preventDefault();
    const instance = lumen;
    lumen = null;
    await instance.close();
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});
