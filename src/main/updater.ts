import { app } from 'electron';
// electron-updater is CommonJS and the main process is an ES module, so take the default export.
import updaterPkg from 'electron-updater';

const { autoUpdater } = updaterPkg;
import { setQuitting } from './engines';
import { flushStore, patchLive } from './store';

// Baton updates itself from its GitHub Releases. This is the only place it talks to
// anything other than the AI sites: it asks github.com for the latest version and,
// when there is one, downloads it in the background. Nothing about you or your chats is sent.

const SIX_HOURS = 6 * 60 * 60 * 1000;

export function startUpdateChecks(): void {
  // Only the installed app updates itself; not "npm start", and never in the automated tests.
  if (!app.isPackaged || process.env.RELAY_TEST === '1' || process.env.BATON_NO_UPDATES === '1') return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', (info) => {
    void patchLive({ updateReady: info.version });
  });
  // Being offline or GitHub being slow is not worth bothering you about: try again later.
  autoUpdater.on('error', (err) => console.warn('Update check failed:', err?.message ?? err));
  const check = () => void autoUpdater.checkForUpdates().catch(() => undefined);
  setTimeout(check, 15_000);
  setInterval(check, SIX_HOURS);
}

export function installUpdate(): void {
  setQuitting();
  flushStore();
  autoUpdater.quitAndInstall();
}
