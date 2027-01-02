import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import './server-env';
import { startServer, stopServer } from '../../server/index.ts';

const isMac = process.platform === 'darwin';

if (process.platform === 'linux') app.commandLine.appendSwitch('class', 'novus');

if (
  process.platform === 'linux' &&
  (process.env.XDG_SESSION_TYPE === 'wayland' || process.env.WAYLAND_DISPLAY)
) {
  app.commandLine.appendSwitch('disable-features', 'Vulkan');
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let serverStatus = 'Stopped';
let serverStopped = false;
const shouldStartServer = !process.argv.includes('--no-server');

function updateServerStatus(status: string) {
  serverStatus = status;
  mainWindow?.webContents.send('server:status', serverStatus);
}

// Each web theme's canvas and text colors (index.css), and the native light or
// dark mode for menus and dialogs.
const TITLEBAR_THEMES = {
  novus: { color: '#0b1414', symbolColor: '#f4efe3', source: 'dark' },
  light: { color: '#f6f6f3', symbolColor: '#102221', source: 'light' },
  dark: { color: '#09090b', symbolColor: '#fafafa', source: 'dark' },
} as const;
type ThemeId = keyof typeof TITLEBAR_THEMES;

// The theme chosen in Settings, once the web app has reported it.
let activeTheme: ThemeId | null = null;

// Windows/Linux draw their window buttons over the hidden title bar. Paint
// them in the web app's colors so they blend into the top bar, which is 44px
// tall (h-11). macOS keeps its traffic lights.
function titleBarOverlay() {
  const theme = activeTheme ?? (nativeTheme.shouldUseDarkColors ? 'novus' : 'light');
  const { color, symbolColor } = TITLEBAR_THEMES[theme];
  return { color, symbolColor, height: 44 };
}

function updateTitleBarOverlay() {
  if (isMac || !mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setTitleBarOverlay(titleBarOverlay());
}

const createWindow = () => {
  const icon = app.isPackaged
    ? path.join(process.resourcesPath, 'novus.png')
    : path.join(app.getAppPath(), 'assets', 'novus.png');

  if (isMac && !app.isPackaged) app.dock?.setIcon(icon);

  mainWindow = new BrowserWindow({
    icon,
    width: 1500,
    height: 1000,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(isMac ? {} : { titleBarOverlay: titleBarOverlay() }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // Links in chat replies open in the system browser, never in a new app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // and load the index.html of the app.
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }
};

ipcMain.handle('dialog.openFolder', () => {
  return dialog.showOpenDialog({ properties: ['openDirectory'] });
});

ipcMain.handle('server:getStatus', () => serverStatus);

ipcMain.handle('theme:set', (_event, theme: unknown) => {
  if (typeof theme !== 'string' || !Object.hasOwn(TITLEBAR_THEMES, theme)) return;
  activeTheme = theme as ThemeId;
  nativeTheme.themeSource = TITLEBAR_THEMES[activeTheme].source;
  // Novus and Dark share a source, so 'updated' alone would miss that switch.
  updateTitleBarOverlay();
});

app.whenReady().then(async () => {
  createWindow();

  // Until the web app reports its theme, follow the system light/dark switch.
  if (!isMac) nativeTheme.on('updated', updateTitleBarOverlay);

  if (!shouldStartServer) {
    updateServerStatus('Disabled');
    return;
  }

  try {
    await startServer();
    updateServerStatus('Ready');
  } catch (err) {
    console.error('Unable to start server: ', err);
    updateServerStatus('Stopped (error)');
  }
});

app.on('before-quit', (event) => {
  if (serverStopped || !shouldStartServer) return;

  event.preventDefault();
  void stopServer()
    .catch((error: unknown) => {
      console.error('Unable to stop server cleanly: ', error);
    })
    .finally(() => {
      serverStopped = true;
      app.quit();
    });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
