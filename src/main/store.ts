import { app } from 'electron';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type { ProviderId } from '../adapters/types';
import type { Conversation, ConversationMeta, LiveState, ProviderStatus, Settings } from '../core/model';
import { isTestMode, providers } from '../core/providers';

/**
 * Everything Baton keeps, in one JSON file in the app's data folder
 * (%APPDATA%\Baton on Windows). Nothing leaves your computer.
 */
interface Data {
  settings?: Settings;
  statuses: Partial<Record<ProviderId, ProviderStatus>>;
  convIndex: ConversationMeta[];
  convs: Record<string, Conversation>;
}

let data: Data = { statuses: {}, convIndex: [], convs: {} };
let live: LiveState = { busy: false };
let saveTimer: NodeJS.Timeout | undefined;

/** Fires whenever anything the Relay window shows has changed. */
export const changes = new EventEmitter();

const file = () => path.join(app.getPath('userData'), 'relay-data.json');

export function loadStore() {
  try {
    data = { ...data, ...JSON.parse(fs.readFileSync(file(), 'utf8')) };
  } catch {
    /* first run, or unreadable file: start empty */
  }
}

/** Write now (used on quit). */
export function flushStore() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = undefined;
  const tmp = file() + '.tmp';
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file());
}

function changed(persist = true) {
  if (persist && !saveTimer) saveTimer = setTimeout(flushStore, 300);
  changes.emit('change');
}

const clone = <T>(v: T): T => structuredClone(v);

export function defaultSettings(): Settings {
  const list = providers();
  return {
    order: list.map((p) => p.id),
    enabled: Object.fromEntries(list.map((p) => [p.id, isTestMode() ? p.id.startsWith('fake') : p.implemented])),
    carryTurns: 8,
    handoffBudget: 16000,
    replyTimeoutMs: 180_000,
    autoSendDelayMs: isTestMode() ? 400 : 5000,
    defaultCooldownMs: 60 * 60 * 1000,
    theme: 'system',
    textSize: 16,
    closeToTray: false,
    // Tests never take a system-wide shortcut or show notifications.
    hotkey: isTestMode() ? '' : 'CommandOrControl+Alt+B',
    notifyDone: !isTestMode(),
    startWithWindows: false,
    // Tests start with fake providers and no setup screen.
    setupDone: isTestMode(),
  };
}

export async function getSettings(): Promise<Settings> {
  const s = { ...defaultSettings(), ...clone(data.settings ?? {}) } as Settings;
  const ids = providers().map((p) => p.id);
  // Providers added in a newer version go to the end of your order.
  for (const id of ids) if (!s.order.includes(id)) s.order.push(id);
  s.order = s.order.filter((id) => ids.includes(id));
  // A provider that gained an adapter since you last saved settings starts switched on.
  if (!isTestMode()) {
    const known = new Set(s.knownProviders ?? []);
    for (const p of providers()) if (p.implemented && !known.has(p.id)) s.enabled[p.id] = true;
    s.knownProviders = providers().filter((p) => p.implemented).map((p) => p.id);
  }
  return s;
}
export async function saveSettings(s: Settings) {
  data.settings = clone(s);
  changed();
}

export async function getStatuses() {
  return clone(data.statuses);
}
export async function setStatus(id: ProviderId, st: Omit<ProviderStatus, 'checkedAt'>) {
  data.statuses[id] = { ...st, checkedAt: Date.now() };
  changed();
}

export async function listConversations() {
  return clone(data.convIndex);
}
export async function getConversation(id: string): Promise<Conversation | undefined> {
  const c = data.convs[id];
  return c && clone(c);
}
export async function saveConversation(c: Conversation) {
  c.updatedAt = Date.now();
  data.convs[c.id] = clone(c);
  data.convIndex = [meta(c), ...data.convIndex.filter((m) => m.id !== c.id)];
  changed();
}
const meta = (c: Conversation): ConversationMeta => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, ...(c.pinned ? { pinned: true } : {}) });

/** Rename or pin a chat without moving it in the list. */
export async function updateConversation(id: string, patch: { title?: string; pinned?: boolean }) {
  const c = data.convs[id];
  if (!c) throw new Error('That chat no longer exists.');
  if (patch.title !== undefined) c.title = patch.title.trim().slice(0, 120) || c.title;
  if (patch.pinned !== undefined) c.pinned = patch.pinned || undefined;
  data.convIndex = data.convIndex.map((m) => (m.id === id ? meta(c) : m));
  changed();
}

export async function allConversations(): Promise<Conversation[]> {
  return data.convIndex.map((m) => data.convs[m.id]).filter(Boolean).map(clone);
}
export async function deleteConversation(id: string) {
  delete data.convs[id];
  data.convIndex = data.convIndex.filter((m) => m.id !== id);
  changed();
}

/** Short-lived state (reply in progress, notices). Kept in memory only. */
export async function getLive(): Promise<LiveState> {
  return clone(live);
}
export async function patchLive(patch: Partial<LiveState>) {
  live = { ...live, ...patch };
  changed(false);
}
