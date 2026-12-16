import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import { appIcon, applyDesktopSettings, initDesktop, isQuitting, markQuitting } from './desktop';
import path from 'node:path';
import type { ProviderId } from '../adapters/types';
import type { Snapshot, UiCommand, UiResponse } from '../core/messages';
import { providers, setTestMode } from '../core/providers';
import { refreshAll, setQuitting, showEngine, startLimitWatch } from './engines';
import { installUpdate, startUpdateChecks } from './updater';
import { cancelCountdown, editLast, retry, sendMessage, stop, switchNow } from './orchestrator';
import {
  allConversations, changes, deleteConversation, flushStore, getConversation, getLive, getSettings, getStatuses,
  listConversations, loadStore, patchLive, saveSettings, updateConversation,
} from './store';
import { chatToMarkdown, exportFileName, searchChats } from '../core/chats';
import fs from 'node:fs';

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
/** Mirrors the closeToTray setting (read synchronously when the window closes). */
let trayOn = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showRelay());
  app.whenReady().then(() => {
    loadStore();
    // Started by Windows at sign-in with "Start with Windows" on: stay in the notification area.
    const hidden = process.argv.includes('--hidden');
    createRelayWindow(!hidden);
    initDesktop({ window: () => relayWindow, show: showRelay });
    void getSettings().then((s) => {
      trayOn = s.closeToTray || hidden;
      applyDesktopSettings({ ...s, closeToTray: trayOn });
    });
    // Check every provider at start, so the panel never shows a status saved by an older version.
    // (Skipped in tests, which set up their fake providers first.)
    if (process.env.RELAY_TEST !== '1') {
      void refreshAll();
      startLimitWatch();
    }
    startUpdateChecks();
  });
}

/** Bring the Baton window to the front, making it again if it was closed to the tray. */
function showRelay() {
  if (!relayWindow) createRelayWindow(true);
  else {
    if (relayWindow.isMinimized()) relayWindow.restore();
    relayWindow.show();
    relayWindow.focus();
  }
}

function createRelayWindow(visible = true) {
  relayWindow = new BrowserWindow({
    show: visible,
    icon: appIcon(),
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
  // Closing the window quits Baton, unless "keep running in the notification area" is on.
  relayWindow.on('close', (e) => {
    if (trayOn && !isQuitting()) {
      e.preventDefault();
      relayWindow?.hide();
    }
  });
  relayWindow.on('closed', () => {
    relayWindow = undefined;
    if (!trayOn || isQuitting()) app.quit();
  });
  if (process.env.ELECTRON_RENDERER_URL) void relayWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void relayWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
}

app.on('before-quit', () => {
  markQuitting();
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
      return { ok: true, convId: await sendMessage(cmd.convId, cmd.text, cmd.provider) };
    case 'edit-last':
      await editLast(cmd.convId, cmd.text, cmd.provider);
      return { ok: true };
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
      trayOn = cmd.settings.closeToTray;
      applyDesktopSettings(cmd.settings);
      return { ok: true };
    case 'delete-conversation':
      await deleteConversation(cmd.convId);
      return { ok: true };
    case 'install-update':
      installUpdate();
      return { ok: true };
    case 'copy-text':
      clipboard.writeText(cmd.text);
      return { ok: true };
    case 'rename-conversation':
      await updateConversation(cmd.convId, { title: cmd.title });
      return { ok: true };
    case 'pin-conversation':
      await updateConversation(cmd.convId, { pinned: cmd.pinned });
      return { ok: true };
    case 'search':
      return { ok: true, ids: searchChats(await allConversations(), cmd.query) };
    case 'export-conversation': {
      const conv = await getConversation(cmd.convId);
      if (!conv) return { ok: false, error: 'That chat no longer exists.' };
      // You choose where it goes; Baton never writes chats anywhere on its own.
      const res = await dialog.showSaveDialog((BrowserWindow.getFocusedWindow() ?? relayWindow)!, {
        title: 'Export chat',
        defaultPath: path.join(app.getPath('documents'), exportFileName(conv, cmd.format)),
        filters: cmd.format === 'md' ? [{ name: 'Markdown', extensions: ['md'] }] : [{ name: 'JSON', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) return { ok: true };
      const { sync: _sync, ...rest } = conv;
      fs.writeFileSync(res.filePath, cmd.format === 'md' ? chatToMarkdown(conv) : JSON.stringify(rest, null, 2));
      return { ok: true, saved: res.filePath };
    }
  }
}
