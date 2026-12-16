import { BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { configFor } from '../adapters';
import type { ProviderId } from '../adapters/types';
import type { EngineReport } from '../core/messages';
import type { ProviderStatus } from '../core/model';
import { providerInfo, providerName } from '../core/providers';
import { getLive, getSettings, getStatuses, patchLive, setStatus } from './store';

/**
 * "Engines" are the provider websites Baton drives: one hidden window per
 * provider, each with its own saved login (session partition). You sign in by
 * opening one from the Providers panel.
 */
const READY_TIMEOUT_MS = 40_000;
const ENGINE_PRELOAD = path.join(__dirname, '../preload/engine.js');

const windows = new Map<ProviderId, BrowserWindow>();
const lastReports = new Map<ProviderId, { report: EngineReport; at: number }>();
const waiters = new Set<{ id: ProviderId; since: number; initial: boolean; resolve: (r: EngineReport) => void }>();
let quitting = false;
export const setQuitting = () => {
  quitting = true;
};

/** Which provider a message came from, by its sending page. Ignores anything else. */
function providerOf(sender: Electron.WebContents): ProviderId | undefined {
  for (const [id, win] of windows) if (!win.isDestroyed() && win.webContents === sender) return id;
  return undefined;
}

ipcMain.on('engine-report', (e, report: EngineReport) => {
  const id = providerOf(e.sender);
  if (id) void onEngineReport({ ...report, provider: id });
});

async function onEngineReport(report: EngineReport) {
  lastReports.set(report.provider, { report, at: Date.now() });
  for (const w of waiters) {
    if (w.id === report.provider && (!w.initial || report.initial)) {
      waiters.delete(w);
      w.resolve(report);
    }
  }
  await applyReport(report);
}

/** Turn what a provider page says into its status. */
export async function applyReport(r: EngineReport): Promise<ProviderStatus['state']> {
  const settings = await getSettings();
  const prev = (await getStatuses())[r.provider];
  // Signed out first: a sign-in page has no prompt box, which is not a broken selector.
  if (!r.health.ok && r.limit.kind !== 'not-signed-in') {
    await setStatus(r.provider, {
      state: 'broken',
      detail: `Selector "${r.health.missing.join('", "')}" matched nothing. Fix it in ${configFor(r.provider)?.configFile}.`,
    });
    return 'broken';
  }
  switch (r.limit.kind) {
    case 'not-signed-in':
      await setStatus(r.provider, { state: 'not-signed-in', detail: `Sign in to ${providerName(r.provider)}: click Open.` });
      return 'not-signed-in';
    case 'hard-limit':
      await markLimited(r.provider, r.limit.message, r.limit.resetsAt ?? Date.now() + settings.defaultCooldownMs);
      return 'limited';
    case 'downgraded':
      await setStatus(r.provider, { state: 'downgraded', detail: r.limit.message });
      return 'downgraded';
    default:
      // A page that just loads without a banner doesn't prove a limit has reset.
      if (prev?.state === 'limited' && (prev.limitedUntil ?? 0) > Date.now()) return 'limited';
      await setStatus(r.provider, { state: 'ready' });
      return 'ready';
  }
}

export async function markLimited(id: ProviderId, detail: string, until: number) {
  await setStatus(id, { state: 'limited', detail, limitedUntil: until });
}

function waitReport(id: ProviderId, since: number, initial: boolean): Promise<EngineReport> {
  const last = lastReports.get(id);
  if (last && last.at >= since && (!initial || last.report.initial)) return Promise.resolve(last.report);
  return new Promise((resolve, reject) => {
    const w = { id, since, initial, resolve };
    waiters.add(w);
    setTimeout(() => {
      if (waiters.delete(w)) reject(new Error(`${providerName(id)} did not finish loading in time.`));
    }, READY_TIMEOUT_MS);
  });
}

export function engineWindow(id: ProviderId): BrowserWindow {
  const existing = windows.get(id);
  if (existing && !existing.isDestroyed()) return existing;
  const partition = `persist:${id}`;
  const win = new BrowserWindow({
    show: false,
    width: 1100,
    height: 820,
    title: `${providerName(id)} · Baton`,
    autoHideMenuBar: true,
    webPreferences: {
      partition,
      preload: ENGINE_PRELOAD,
      contextIsolation: true,
      sandbox: true,
      // Keep the page running at full speed while hidden, so replies stream in.
      backgroundThrottling: false,
    },
  });
  // Closing a provider window only hides it; its page keeps your login and chat.
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('page-title-updated', (e) => e.preventDefault());
  watchForCrashes(id, win);
  // Sign-in pop-ups (e.g. "Continue with Google") open in the same saved session.
  win.webContents.setWindowOpenHandler(() => ({
    action: 'allow',
    overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { partition, sandbox: true } },
  }));
  windows.set(id, win);
  return win;
}

/**
 * A hidden page that crashes or freezes would otherwise look like Baton itself is broken.
 * Reload it once; if it fails again within a few minutes, mark the provider broken and say why.
 */
const RECOVERY_WINDOW_MS = 5 * 60_000;
const HANG_GRACE_MS = 15_000;
const recoveries = new Map<ProviderId, number>();

function watchForCrashes(id: ProviderId, win: BrowserWindow) {
  const recover = async (what: string) => {
    if (quitting || win.isDestroyed()) return;
    const last = recoveries.get(id) ?? 0;
    if (Date.now() - last < RECOVERY_WINDOW_MS) {
      await setStatus(id, {
        state: 'broken',
        detail: `${providerName(id)}'s page ${what} twice in a few minutes. Click ↻ to try again, or Open to look.`,
      });
      return;
    }
    recoveries.set(id, Date.now());
    const url = win.webContents.getURL();
    const cfg = configFor(id);
    win.loadURL(url && cfg?.urlPattern.test(url) ? url : providerInfo(id).homeUrl).catch(() => undefined);
  };
  win.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit') return;
    void recover(details.reason === 'oom' ? 'ran out of memory' : 'crashed');
  });
  let hangTimer: NodeJS.Timeout | undefined;
  win.on('unresponsive', () => {
    clearTimeout(hangTimer);
    hangTimer = setTimeout(() => {
      if (win.isDestroyed()) return;
      // Still frozen: end the page's process; 'render-process-gone' then reloads it.
      win.webContents.forcefullyCrashRenderer();
    }, HANG_GRACE_MS);
  });
  win.on('responsive', () => clearTimeout(hangTimer));
}

let reqCounter = 0;
/** Ask a loaded provider page for its current state. */
function queryStatus(id: ProviderId, win: BrowserWindow): Promise<EngineReport | undefined> {
  const reqId = ++reqCounter;
  return new Promise((resolve) => {
    const onReply = (e: Electron.IpcMainEvent, msg: { reqId: number; report: EngineReport }) => {
      if (e.sender !== win.webContents || msg.reqId !== reqId) return;
      done({ ...msg.report, provider: id });
    };
    const done = (r: EngineReport | undefined) => {
      clearTimeout(timer);
      ipcMain.removeListener('engine-status-reply', onReply);
      resolve(r);
    };
    const timer = setTimeout(() => done(undefined), 3000);
    ipcMain.on('engine-status-reply', onReply);
    win.webContents.send('engine-status', reqId);
  });
}

export interface Engine {
  id: ProviderId;
  url: string;
  report: EngineReport;
}

/** Make sure the provider's page is loaded, and get its current state. */
export async function ensureEngine(id: ProviderId): Promise<Engine> {
  const cfg = configFor(id);
  if (!cfg) throw new Error(`${providerName(id)} has no adapter yet.`);
  const win = engineWindow(id);
  const url = win.webContents.getURL();
  if (url && cfg.urlPattern.test(url) && !win.webContents.isLoading()) {
    const report = await queryStatus(id, win);
    if (report) {
      await applyReport(report);
      return { id, url, report };
    }
  }
  return navigate(id, url && cfg.urlPattern.test(url) ? url : providerInfo(id).homeUrl);
}

export async function navigate(id: ProviderId, url: string): Promise<Engine> {
  const win = engineWindow(id);
  const since = Date.now();
  // loadURL rejects when a site redirects mid-load; the report below is what counts.
  win.loadURL(url).catch(() => undefined);
  const report = await waitReport(id, since, true);
  return { id, url: win.webContents.getURL() || report.url, report };
}

/** Open a fresh chat in the provider's page. */
export async function newChat(id: ProviderId, engine: Engine): Promise<Engine> {
  const cfg = configFor(id)!;
  if (sameUrl(engine.url, cfg.newChatUrl)) return engine;
  return navigate(id, cfg.newChatUrl);
}

export function sameUrl(a: string, b: string): boolean {
  const norm = (u: string) => u.replace(/[?#].*$/, '').replace(/\/+$/, '');
  return norm(a) === norm(b);
}

/** Show a provider's window, so you can sign in or watch it. */
export async function showEngine(id: ProviderId) {
  const win = engineWindow(id);
  if (!win.webContents.getURL()) win.loadURL(providerInfo(id).homeUrl).catch(() => undefined);
  win.show();
  win.focus();
}

/** Load every enabled provider that has an adapter, and record its current state. */
export async function refreshAll() {
  const settings = await getSettings();
  const ids = settings.order.filter((id) => settings.enabled[id] && configFor(id));
  await Promise.all(
    ids.map(async (id) => {
      try {
        await ensureEngine(id);
      } catch (err) {
        await setStatus(id, { state: 'broken', detail: err instanceof Error ? err.message : String(err) });
      }
    }),
  );
}

/**
 * When a provider's limit should have reset, look at its page again. If it really is free,
 * the panel turns green and (when nothing else is on screen) Baton says so.
 */
export function startLimitWatch(everyMs = 60_000) {
  setInterval(async () => {
    const [statuses, live] = await Promise.all([getStatuses(), getLive()]);
    if (live.busy) return;
    for (const [id, st] of Object.entries(statuses) as [ProviderId, ProviderStatus | undefined][]) {
      if (st?.state !== 'limited' || !st.limitedUntil || st.limitedUntil > Date.now()) continue;
      try {
        const { report } = await ensureEngine(id);
        const state = await applyReport(report);
        const now = await getLive();
        if (state === 'ready' && !now.busy && !now.notice) {
          await patchLive({ notice: { kind: 'info', text: `${providerName(id)} is available again.` } });
        }
      } catch {
        /* the next round tries again */
      }
    }
  }, everyMs);
}

export function engineContents(id: ProviderId) {
  return engineWindow(id).webContents;
}
