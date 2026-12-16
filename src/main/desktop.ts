import { app, globalShortcut, Menu, nativeImage, nativeTheme, Notification, Tray, type BrowserWindow } from 'electron';
import iconPath from '../../build/icon.png?asset';
import type { ProviderId } from '../adapters/types';
import type { Settings } from '../core/model';
import { providerName } from '../core/providers';
import { changes } from './store';

/**
 * Baton on the Windows desktop: the notification-area icon, the show-Baton shortcut,
 * "answer finished" notifications and starting with Windows. All follow your settings.
 */
let tray: Tray | undefined;
let hotkey = '';
let current: Settings | undefined;
let getWindow: () => BrowserWindow | undefined = () => undefined;
let quitting = false;

export const appIcon = () => nativeImage.createFromPath(iconPath);
export const isQuitting = () => quitting;
export const markQuitting = () => { quitting = true; };

/** Bring the Baton window to the front (or make it again if it was closed). */
let show: () => void = () => undefined;

export function initDesktop(opts: { window: () => BrowserWindow | undefined; show: () => void }) {
  getWindow = opts.window;
  show = opts.show;
  changes.on('answered', (a: { convId: string; title: string; provider: ProviderId; text: string }) => {
    const win = getWindow();
    if (!current?.notifyDone || !Notification.isSupported() || (win?.isVisible() && win.isFocused())) return;
    const n = new Notification({
      title: `${providerName(a.provider)} answered`,
      body: `${a.title}: ${a.text.replace(/\s+/g, ' ').slice(0, 120)}`,
      icon: appIcon(),
      silent: false,
    });
    n.on('click', () => {
      show();
      getWindow()?.webContents.send('relay:open-chat', a.convId);
    });
    n.show();
  });
}

/** Apply the desktop settings now (called at start and whenever settings are saved). */
export function applyDesktopSettings(s: Settings) {
  current = s;
  nativeTheme.themeSource = s.theme ?? 'system';

  // Notification-area icon, only while "keep running when closed" is on.
  if (s.closeToTray && !tray) {
    tray = new Tray(appIcon().resize({ width: 32, height: 32 }));
    tray.setToolTip('Baton');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Show Baton', click: () => show() },
      { type: 'separator' },
      { label: 'Quit Baton', click: () => { markQuitting(); app.quit(); } },
    ]));
    tray.on('click', () => show());
  } else if (!s.closeToTray && tray) {
    tray.destroy();
    tray = undefined;
  }

  // Show-Baton shortcut. Another app may own it already; then it simply stays off.
  if (hotkey !== s.hotkey) {
    if (hotkey) globalShortcut.unregister(hotkey);
    hotkey = '';
    if (s.hotkey) {
      try {
        if (globalShortcut.register(s.hotkey, () => show())) hotkey = s.hotkey;
      } catch {
        /* not a valid shortcut */
      }
    }
  }

  // Start with Windows, in the notification area. Only for the installed app, never a dev copy.
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: s.startWithWindows, args: ['--hidden'] });
  }
}

/** Whether the shortcut in settings is working (false if another app took it). */
export const hotkeyActive = () => !!hotkey;

app.on('will-quit', () => globalShortcut.unregisterAll());
