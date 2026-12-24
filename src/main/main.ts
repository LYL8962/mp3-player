import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, protocol, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { loadSettings, saveSettings, clampPercent } from './settings';
import { scanFolder } from './scanner';
import { FolderEntry, Settings, Track } from '../shared/types';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

// Serve local media through a custom scheme: file:// media is blocked by the
// page's CSP and Chromium restricts file access from non-file pages.
protocol.registerSchemesAsPrivileged([
  { scheme: 'media-file', privileges: { supportFetchAPI: true, stream: true, bypassCSP: true } }
]);

app.whenReady().then(() => {
  // Remove the default File/Edit/View/Window/Help menu bar.
  Menu.setApplicationMenu(null);

  protocol.handle('media-file', (request) => {
    let filePath: string;
    try {
      filePath = decodeURIComponent(new URL(request.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
    } catch {
      return new Response('Bad request', { status: 400 });
    }
    let data: Buffer;
    try {
      data = fs.readFileSync(filePath);
    } catch {
      return new Response('Not found', { status: 404 });
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.mp3' ? 'audio/mpeg'
      : ext === '.m4a' ? 'audio/mp4'
      : ext === '.wav' ? 'audio/wav'
      : ext === '.ogg' ? 'audio/ogg'
      : 'application/octet-stream';
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': mime,
        'Content-Length': String(data.length),
        'Accept-Ranges': 'none'
      }
    });
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- Global media keys ---
// Track keys are intercepted globally so they control this player even when
// another app is in focus.
//
// Player-only volume uses Alt + media keys (Alt+MediaNextTrack = volume up,
// Alt+MediaPreviousTrack = volume down). These are separate accelerators from
// the bare media keys, so they can coexist.
//
// System VolumeUp/Down/Mute are intentionally NOT registered: they drive the OS
// default audio endpoint, which already covers this player.

const VOLUME_STEP = 0.05;

function sendToRenderer(channel: string, payload?: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

app.whenReady().then(() => {
  const bindings: Array<[string, () => void]> = [
    ['MediaNextTrack', () => sendToRenderer('media:next')],
    ['MediaPreviousTrack', () => sendToRenderer('media:prev')],
    ['MediaPlayPause', () => sendToRenderer('media:playpause')],
    ['MediaStop', () => sendToRenderer('media:stop')],
    // Player-only volume: Alt + media keys.
    ['Alt+MediaNextTrack', () => sendToRenderer('volume:adjust', 'up')],
    ['Alt+MediaPreviousTrack', () => sendToRenderer('volume:adjust', 'down')]
  ];
  for (const [accel, handler] of bindings) {
    if (!globalShortcut.register(accel, handler)) {
      console.warn(`Global shortcut unavailable (already taken?): ${accel}`);
    }
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

// --- IPC handlers ---

ipcMain.handle('settings:get', (): Settings => loadSettings());

ipcMain.handle('settings:save', (_e, partial: Partial<Settings>): Settings => {
  const merged: Settings = { ...loadSettings(), ...partial };
  merged.thresholdPercent = clampPercent(merged.thresholdPercent);
  merged.volume = Math.min(1, Math.max(0, merged.volume));
  return saveSettings(merged);
});

ipcMain.handle('folders:pick', async (): Promise<FolderEntry | null> => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'promptToCreate']
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const folderPath = result.filePaths[0];
  const settings = loadSettings();
  const existing = settings.folders.find(f => f.path === folderPath);
  if (existing) return existing;
  const entry: FolderEntry = {
    path: folderPath,
    label: path.basename(folderPath) || folderPath
  };
  settings.folders.push(entry);
  if (!settings.activeFolder) settings.activeFolder = folderPath;
  saveSettings(settings);
  return entry;
});

ipcMain.handle('folders:remove', (_e, folderPath: string): Settings => {
  const settings = loadSettings();
  settings.folders = settings.folders.filter(f => f.path !== folderPath);
  if (settings.activeFolder === folderPath) {
    settings.activeFolder = settings.folders.length > 0 ? settings.folders[0].path : null;
  }
  return saveSettings(settings);
});

ipcMain.handle('folders:setActive', (_e, folderPath: string): Settings => {
  const settings = loadSettings();
  if (settings.folders.some(f => f.path === folderPath)) {
    settings.activeFolder = folderPath;
  }
  return saveSettings(settings);
});

ipcMain.handle('folders:open', (_e, folderPath: string): void => {
  shell.openPath(folderPath);
});

ipcMain.handle('tracks:scan', (_e, folderPath: string): Track[] => scanFolder(folderPath));