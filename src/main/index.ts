import { app, BrowserWindow, ipcMain, shell } from 'electron';
import path from 'node:path';
import type { ProviderId } from '../adapters/types';
import type { Snapshot, UiCommand, UiResponse } from '../core/messages';
import { providers, setTestMode } from '../core/providers';
import { refreshAll, setQuitting, showEngine, startLimitWatch } from './engines';
import { installUpdate, startUpdateChecks } from './updater';
import { cancelCountdown, retry, sendMessage, stop, switchNow } from './orchestrator';
import {
  changes, deleteConversation, flushStore, getConversation, getLive, getSettings, getStatuses,
  listConversations, loadStore, patchLive, saveSettings,
} from './store';

// RELAY_TEST=1 adds the fake providers used by the automated tests;
// RELAY_USER_DATA points the app at a throwaway data folder.
setTestMode(process.env.RELAY_TEST === '1');
if (process.env.RELAY_USER_DATA) app.setPath('userData', process.env.RELAY_USER_DATA);
// BATON_DEBUG_PORT lets a developer inspect the provider pages (to fix selectors) from this computer only.
if (process.env.BATON_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.BATON_DEBUG_PORT);
  app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1');
}

let relayWindow: BrowserWindow | undefined;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (relayWindow) {
      if (relayWindow.isMinimized()) relayWindow.restore();
      relayWindow.focus();
    }
  });
  app.whenReady().then(() => {
    loadStore();
    createRelayWindow();
    // Check every provider at start, so the panel never shows a status saved by an older version.
    // (Skipped in tests, which set up their fake providers first.)
    if (process.env.RELAY_TEST !== '1') {
      void refreshAll();
      startLimitWatch();
    }
    startUpdateChecks();
  });
}

function createRelayWindow() {
  relayWindow = new BrowserWindow({
    width: 1040,
    height: 840,
    minWidth: 640,
    minHeight: 480,
    title: 'Baton',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/relay.js'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // Links in answers open in your normal browser, never inside Baton.
  relayWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  relayWindow.webContents.on('will-navigate', (e, url) => {
    e.preventDefault();
    if (/^https?:/.test(url)) void shell.openExternal(url);
  });
  // Closing the Relay window quits the app (provider windows are only hidden).
  relayWindow.on('closed', () => {
    relayWindow = undefined;
    app.quit();
  });
  if (process.env.ELECTRON_RENDERER_URL) void relayWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void relayWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
}

app.on('before-quit', () => {
  setQuitting();
  flushStore();
});

// Tell the Relay window when anything changes (at most ~20 times a second).
let pending = false;
changes.on('change', () => {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    relayWindow?.webContents.send('relay:changed');
  }, 50);
});

const fromRelay = (e: Electron.IpcMainInvokeEvent) => !!relayWindow && e.sender === relayWindow.webContents;

ipcMain.handle('relay:snapshot', async (e, convId?: string): Promise<Snapshot | undefined> => {
  if (!fromRelay(e)) return undefined;
  const [settings, statuses, index, live, conv] = await Promise.all([
    getSettings(), getStatuses(), listConversations(), getLive(), convId ? getConversation(convId) : undefined,
  ]);
  return { providers: providers(), settings, statuses, index, live, conv };
});

ipcMain.handle('relay:command', async (e, cmd: UiCommand): Promise<UiResponse> => {
  if (!fromRelay(e)) return { ok: false, error: 'Not allowed.' };
  try {
    return await handle(cmd);
  } catch (err) {
    return { ok: false, error: String((err as Error).message ?? err) };
  }
});

async function handle(cmd: UiCommand): Promise<UiResponse> {
  switch (cmd.type) {
    case 'send':
      return { ok: true, convId: await sendMessage(cmd.convId, cmd.text) };
    case 'retry':
      await retry(cmd.convId);
      return { ok: true };
    case 'stop':
      stop();
      return { ok: true };
    case 'cancel-countdown':
      cancelCountdown();
      return { ok: true };
    case 'switch-now':
      await switchNow(cmd.convId);
      return { ok: true };
    case 'dismiss-notice':
      await patchLive({ notice: undefined });
      return { ok: true };
    case 'open-provider':
      await showEngine(cmd.provider as ProviderId);
      return { ok: true };
    case 'check-providers':
      await refreshAll();
      return { ok: true };
    case 'save-settings':
      await saveSettings(cmd.settings);
      return { ok: true };
    case 'delete-conversation':
      await deleteConversation(cmd.convId);
      return { ok: true };
    case 'install-update':
      installUpdate();
      return { ok: true };
  }
}
